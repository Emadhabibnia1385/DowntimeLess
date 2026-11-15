"""Tunnels that fail together are one network event, not N warnings (2026-11-14: a blip at 04:48 wedged several at once)."""
import calendar
import json
import time

import pytest

from app.db import connect
from checks_data import checks
from conftest import make_server, report

T0 = calendar.timegm((2026, 11, 14, 4, 48, 20))


@pytest.fixture
def clock(monkeypatch):
    now = [float(T0)]
    real = time.time
    monkeypatch.setattr(time, "time", lambda: now[0])
    yield now
    monkeypatch.setattr(time, "time", real)


def tunnel(name):
    return {"configs": [{"name": name, "type": "backpack", "mode": "client", "transport": "xdi", "ports": [], "peer": "10.77.1.1",
                         "iface": "bp-" + name, "unit": "backpack-%s.service" % name, "active": "active", "rx_bytes": 10, "tx_bytes": 10}],
            "links": []}


def logs(name, fails=8):
    return [{"unit": "backpack-%s.service" % name, "no_answer": fails, "handshake_fail": 0, "wrong_tag": 0}]


def send(owner, key, clock, name, fails=8, **extra):
    clock[0] += 1
    r = report(owner, key, agent_version="0.3.3", uptime_s=int(clock[0]) % 100000 + 100000,
               checks=checks(tunnels=tunnel(name), tunnel_logs=logs(name, fails), **extra))
    assert r.status_code == 200, r.text


def issues(owner):
    return {i["code"]: i for i in owner.get("/api/v1/issues").json() if i["code"].startswith("tunnel_")}


def fleet(owner, clock, names=("nl3arno", "de3unk", "fi1"), fails=8):
    keys = {}
    for n in names:
        _, keys[n] = make_server(owner, "srv-" + n, "exit")
    for n in names:
        send(owner, keys[n], clock, n, fails)
    return keys


def test_tunnels_failing_together_are_one_incident_with_time_and_count(owner, clock):
    fleet(owner, clock)
    got = issues(owner)
    assert set(got) == {"tunnel_network_event"}
    ev = got["tunnel_network_event"]
    assert ev["severity"] == "warning" and ev["server_id"] is None
    assert "04:48" in ev["title"] and "3" in ev["title"]
    assert ev["evidence"]["count"] == 3 and ev["evidence"]["at"] == "04:48 UTC"
    assert sorted(ev["evidence"]["tunnels"]) == ["de3unk", "fi1", "nl3arno"]
    assert sorted(ev["evidence"]["servers"]) == ["srv-de3unk", "srv-fi1", "srv-nl3arno"]
    assert ev["evidence"]["handshake_fails_10m"] == {"nl3arno": 8, "de3unk": 8, "fi1": 8}


def test_one_failing_tunnel_stays_a_plain_tunnel_issue(owner, clock):
    fleet(owner, clock, names=("nl3arno",))
    assert set(issues(owner)) == {"tunnel_unhealthy:nl3arno"}


def test_a_tunnel_that_fails_long_after_the_event_started_is_not_part_of_it(owner, clock):
    keys = fleet(owner, clock, names=("nl3arno", "de3unk"))
    db = connect()
    db.execute("INSERT INTO incidents (workspace_id, key, code, server_id, server_name, severity, title, evidence, opened_at, last_seen) "
               "VALUES (1,'tunnel_network_event','tunnel_network_event',NULL,'x','warning','t',?,?,?)",
               (json.dumps({"members": ["srv-nl3arno:nl3arno", "srv-de3unk:de3unk"]}), int(clock[0]) - 1200, int(clock[0])))
    db.close()
    _, k = make_server(owner, "srv-late", "exit")
    send(owner, k, clock, "late")
    got = issues(owner)
    assert set(got) == {"tunnel_network_event", "tunnel_unhealthy:late"}
    assert got["tunnel_network_event"]["evidence"]["count"] == 2


def test_the_switch_gives_back_the_separate_issues(owner, clock):
    fleet(owner, clock)
    owner.put("/api/v1/settings", json={"on_tunnel_network_event": 0})
    assert set(issues(owner)) == {"tunnel_unhealthy:nl3arno", "tunnel_unhealthy:de3unk", "tunnel_unhealthy:fi1"}
