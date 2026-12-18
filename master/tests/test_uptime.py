import time

import pytest

from app.db import connect
from app.features.uptime import service as svc
from conftest import make_server, report

URL = "/api/v1/servers/%d/uptime"
FLEET = "/api/v1/uptime"


@pytest.fixture
def db():
    conn = connect()
    yield conn
    conn.close()


def beats(db, sid, times):
    db.execute("DELETE FROM metrics WHERE server_id=?", (sid,))
    for ts in times:
        db.execute("INSERT INTO metrics (server_id, ts, cpu) VALUES (?,?,1.0)", (sid, ts))


def steady(start, end, step=30):
    return list(range(start, end, step))


def test_a_server_that_never_reported_is_pending_not_zero(owner):
    sid, _ = make_server(owner)
    body = owner.get(URL % sid).json()
    assert body["status"] == "pending"
    hb = body["heartbeat"]
    assert hb["availability_pct"] is None and hb["observed_s"] == 0 and hb["streak_kind"] == "none"
    assert {b["state"] for b in hb["buckets"]} == {"nodata"}
    assert body["service"]["available"] is False and body["ping"]["available"] is False


def test_a_gap_in_reports_is_downtime_and_the_rest_is_not(owner, db):
    sid, key = make_server(owner)
    report(owner, key)
    now = int(time.time())
    start = now - 6 * 3600
    # reports every 30 s, silent from 4 h ago for exactly one hour, then reports again
    beats(db, sid, steady(start, now - 5 * 3600) + steady(now - 4 * 3600, now))
    db.execute("UPDATE servers SET last_seen=? WHERE id=?", (now, sid))
    hb = owner.get(URL % sid + "?range=24h").json()["heartbeat"]
    assert hb["outages"] == 1
    assert 3500 <= hb["down_s"] <= 3600 + 30  # the one silent hour, less the interval the last report still covered
    assert 3500 <= hb["longest_outage_s"] <= 3630
    assert hb["observed_s"] == pytest.approx(now - start, abs=60)
    assert hb["availability_pct"] == pytest.approx(100 - hb["down_s"] * 100 / hb["observed_s"], abs=0.02)
    assert hb["streak_kind"] == "up" and hb["streak_full"] is False and hb["streak_s"] <= 4 * 3600 + 60
    assert len(hb["recent_outages"]) == 1 and hb["recent_outages"][0]["open"] is False
    states = [b["state"] for b in hb["buckets"]]
    assert states.count("nodata") > 0 and "down" in states and states[-1] == "up"  # before the first report: no data, not down
    assert states.index("nodata") < states.index("down")


def test_a_server_that_went_quiet_is_down_now_and_says_for_how_long(owner, db):
    sid, key = make_server(owner)
    report(owner, key)
    now = int(time.time())
    beats(db, sid, steady(now - 3600, now - 1800))
    db.execute("UPDATE servers SET last_seen=? WHERE id=?", (now - 1800, sid))
    body = owner.get(URL % sid).json()
    hb = body["heartbeat"]
    assert body["status"] == "offline" and hb["streak_kind"] == "down" and hb["recent_outages"][0]["open"] is True
    assert 1700 <= hb["streak_s"] <= 1800 and hb["buckets"][-1]["state"] == "down"
    assert hb["availability_pct"] == pytest.approx(50.0, abs=1.5)


def test_an_offline_incident_counts_even_if_reports_were_stored(owner, db):
    sid, key = make_server(owner)
    report(owner, key)
    now = int(time.time())
    beats(db, sid, steady(now - 7200, now))
    db.execute("INSERT INTO incidents (workspace_id, key, code, server_id, server_name, severity, title, evidence, opened_at, last_seen, closed_at) "
               "VALUES (1,'server:%d:offline','offline',?,?,?,?,'{}',?,?,?)" % sid,
               (sid, "x", "critical", "offline", now - 3600, now - 1800, now - 1800))
    hb = owner.get(URL % sid).json()["heartbeat"]
    assert hb["outages"] == 1 and hb["down_s"] == 1800


def test_ranges_and_bar_counts(owner, db):
    sid, key = make_server(owner)
    report(owner, key)
    for name, (span, bucket) in svc.RANGES.items():
        body = owner.get(URL % sid + "?range=" + name).json()
        assert body["bucket_s"] == bucket and len(body["heartbeat"]["buckets"]) == span // bucket
        assert body["until"] - body["since"] == span
        ts = [b["ts"] for b in body["heartbeat"]["buckets"]]
        assert ts == sorted(ts) and ts[-1] + bucket == body["until"]
    assert owner.get(URL % sid + "?range=1y").status_code == 422


def test_service_availability_comes_only_from_real_connections(owner, db):
    sid, key = make_server(owner)
    report(owner, key, public_ip="1.1.1.1")
    relay, agent = make_server(owner, "relay-1", "relay")
    report(owner, agent)
    now = int(time.time())
    for i, ok in enumerate([1, 1, 1, 0]):
        db.execute("INSERT INTO probes (server_id, ts, target, port, ok, rtt, tls) VALUES (?,?,?,?,?,?,?)",
                   (relay, now - 600 + i * 30, "1.1.1.1", 443, ok, 40.0 + i if ok else None, 1 if ok else None))
    db.execute("INSERT INTO probes (server_id, ts, target, port, ok, rtt, tls) VALUES (?,?,?,?,1,50,0)", (relay, now - 100, "1.1.1.1", 443))  # TLS failed
    db.execute("INSERT INTO probes (server_id, ts, target, port, ok, rtt) VALUES (?,?,?,?,1,5)", (relay, now - 100, "9.9.9.9", 443))  # another host
    body = owner.get(URL % sid + "?range=24h").json()
    sv = body["service"]
    assert sv["available"] and sv["samples"] == 5 and sv["availability_pct"] == 60.0
    assert sv["latency"]["samples"] == 3 and sv["latency"]["min"] == 40.0 and sv["latency"]["max"] == 42.0 and sv["latency"]["p50"] == 41.0
    assert sv["covered_s"] <= 700 and sv["complete"] is False  # only ten minutes of probes exist in a day-long window
    assert sv["retention_s"] == 2 * 86400
    # a window longer than the table keeps is never reported as complete
    assert owner.get(URL % sid + "?range=30d").json()["service"]["complete"] is False
    assert owner.get(URL % sid + "?range=7d").json()["service"]["availability_pct"] == 60.0


def test_service_has_no_numbers_without_probes_and_never_borrows_the_heartbeat(owner, db):
    sid, key = make_server(owner)
    report(owner, key, public_ip="1.1.1.1")
    now = int(time.time())
    beats(db, sid, steady(now - 3600, now))
    body = owner.get(URL % sid).json()
    assert body["heartbeat"]["availability_pct"] == 100.0
    assert body["service"] == {**body["service"], "available": False, "availability_pct": None, "samples": 0}
    assert {b["state"] for b in body["service"]["buckets"]} == {"nodata"} and body["service"]["points"] == []


def test_ping_latency_and_loss(owner, db):
    sid, key = make_server(owner)
    report(owner, key, public_ip="1.1.1.1")
    relay, agent = make_server(owner, "relay-1", "relay")
    report(owner, agent)
    now = int(time.time())
    for i, (loss, rtt) in enumerate([(0.0, 10.0), (0.0, 20.0), (0.0, 30.0), (0.0, 40.0), (100.0, None)]):
        db.execute("INSERT INTO pings (server_id, ts, target, loss, rtt) VALUES (?,?,?,?,?)", (relay, now - 500 + i * 30, "1.1.1.1", loss, rtt))
    p = owner.get(URL % sid).json()["ping"]
    assert p["available"] and p["loss_pct"] == 20.0 and p["retention_s"] == 7 * 86400
    assert p["latency"] == {"samples": 4, "avg": 25.0, "min": 10.0, "p50": 20.0, "p95": 40.0, "p99": 40.0, "max": 40.0}
    assert p["covered_s"] <= 600 and p["complete"] is False


def test_percentiles_are_nearest_rank():
    values = list(map(float, range(1, 101)))
    assert svc.percentile(values, 50) == 50.0 and svc.percentile(values, 95) == 95.0 and svc.percentile(values, 99) == 99.0
    assert svc.percentile([7.0], 99) == 7.0 and svc.percentile([], 50) is None
    assert svc.latency_of([])["avg"] is None


def test_incidents_are_listed_with_their_duration(owner, db):
    sid, key = make_server(owner)
    report(owner, key)
    now = int(time.time())
    db.execute("INSERT INTO incidents (workspace_id, key, code, server_id, server_name, severity, title, evidence, opened_at, last_seen, closed_at) "
               "VALUES (1,'a','disk',?,?,?,?,'{}',?,?,?)", (sid, "x", "warning", "disk", now - 5000, now - 4000, now - 4000))
    db.execute("INSERT INTO incidents (workspace_id, key, code, server_id, server_name, severity, title, evidence, opened_at, last_seen) "
               "VALUES (1,'b','cpu',?,?,?,?,'{}',?,?)", (sid, "x", "critical", "cpu", now - 300, now - 30))
    db.execute("INSERT INTO incidents (workspace_id, key, code, server_id, server_name, severity, title, evidence, opened_at, last_seen, closed_at) "
               "VALUES (1,'c','disk',?,?,?,?,'{}',?,?,?)", (sid, "x", "warning", "old", now - 40 * 86400, now - 39 * 86400, now - 39 * 86400))
    rows = owner.get(URL % sid + "?range=24h").json()["incidents"]
    assert [r["code"] for r in rows] == ["cpu", "disk"] and rows[0]["open"] is True and rows[1]["duration_s"] == 1000
    assert [r["code"] for r in owner.get(URL % sid + "?range=30d").json()["incidents"]] == ["cpu", "disk"]


def test_the_fleet_view_is_compact_and_honest(owner, db):
    a, ka = make_server(owner, "a")
    b, kb = make_server(owner, "b")
    c, _ = make_server(owner, "c")
    report(owner, ka)
    report(owner, kb)
    now = int(time.time())
    beats(db, a, steady(now - 86400, now))
    beats(db, b, steady(now - 86400, now - 43200))
    db.execute("UPDATE servers SET last_seen=? WHERE id=?", (now - 43200, b))
    body = owner.get(FLEET + "?range=24h").json()
    rows = {r["server_id"]: r for r in body["servers"]}
    assert rows[a]["availability_pct"] == 100.0 and set(rows[a]["bars"]) <= {"u"} and len(rows[a]["bars"]) == 48
    assert 49 <= rows[b]["availability_pct"] <= 51 and rows[b]["bars"].count("d") >= 20 and rows[b]["bars"][0] == "u"
    assert rows[c]["availability_pct"] is None and set(rows[c]["bars"]) == {"n"} and rows[c]["status"] == "pending"
    assert 70 <= body["fleet_availability_pct"] <= 80  # (100% + 50%) over the two servers that were observed
    assert owner.get(FLEET).status_code == 200 and owner.get(FLEET + "?range=2d").status_code == 422


def test_session_is_required(client):
    assert client.get(FLEET).status_code == 401
    assert client.get(URL % 1).status_code == 401
