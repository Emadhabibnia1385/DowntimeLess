"""Real data-path tests: share links to outbounds, the relays' plan, their results, health, failover order and issues."""
import json
import time

import pytest

from app.features.datapath import links, service
from conftest import make_server, report
from test_failover_groups import B1, B2, MAIN, World, cf  # noqa: F401  (fixture)

VLESS = ("vless://11111111-2222-3333-4444-555555555555@grp.example.com:443?security=reality&type=tcp&flow=xtls-rprx-vision"
         "&sni=www.example.org&fp=chrome&pbk=AbCdEfGhIjKlMnOpQrStUvWxYz0123456789abcdefg&sid=ab12#DE")
WG = ("wireguard://cHJpdmF0ZWtleXByaXZhdGVrZXlwcml2YXRla2V5MTI%3D@wg.example.com:51820?publickey=cHVibGlja2V5cHVibGlja2V5cHVibGlja2V5MTIzNA%3D%3D"
      "&address=10.8.0.2%2F32&mtu=1420#WG")


def test_vless_reality_link_becomes_an_outbound():
    c = links.parse(VLESS)
    assert c["proto"] == "vless" and c["host"] == "grp.example.com" and c["port"] == 443
    ob = c["outbound"]
    user = ob["settings"]["vnext"][0]["users"][0]
    assert user["flow"] == "xtls-rprx-vision" and user["encryption"] == "none"
    r = ob["streamSettings"]["realitySettings"]
    assert r["serverName"] == "www.example.org" and r["shortId"] == "ab12" and r["publicKey"].startswith("AbCd")
    moved = links.retarget(ob, "8.8.8.8", 19444)
    assert moved["settings"]["vnext"][0]["address"] == "8.8.8.8" and moved["settings"]["vnext"][0]["port"] == 19444
    assert ob["settings"]["vnext"][0]["address"] == "grp.example.com"  # the original is left alone


def test_wireguard_link_and_subscription_blob():
    import base64
    blob = base64.b64encode(("%s\n%s\nnot a link\n" % (VLESS, WG)).encode()).decode()
    found = [links.parse(x) for x in links.split(blob)]
    assert [c["proto"] for c in found] == ["vless", "wireguard"]
    wg = found[1]["outbound"]
    assert wg["settings"]["address"] == ["10.8.0.2/32"] and wg["settings"]["mtu"] == 1420
    assert links.retarget(wg, "9.9.9.9", 51444)["settings"]["peers"][0]["endpoint"] == "9.9.9.9:51444"


def test_broken_links_are_skipped_not_guessed():
    assert links.parse("vless://@host:443?security=reality") is None  # no user
    assert links.parse("vless://u@host:443?security=reality&sni=x") is None  # reality without a public key
    assert links.parse("vless://u@host:443?type=quic") is None  # a transport the client is not given
    assert links.parse("http://example.com") is None
    assert links.parse("wireguard://short@h:1?publickey=x&address=10.0.0.2/32") is None


@pytest.fixture
def w(owner, tg, cf):  # noqa: F811
    world = World(owner, tg, cf)
    world.create()
    service._cache.clear()
    service._resolved.update(at=int(time.time()), ip="1.2.3.4")
    service._cache[(1, 99)] = {"at": int(time.time()), "configs": [links.parse(VLESS)], "error": ""}
    yield world
    service._cache.clear()
    world.db.close()


def _enable(w):
    for relay in w.relays:
        w.db.execute("UPDATE servers SET datapath_on=1, last_seen=? WHERE id=?", (int(time.time()), relay))


def test_plan_goes_only_to_enabled_relays_and_each_server_gets_two_testers(w):
    relay = w.db.execute("SELECT * FROM servers WHERE id=?", (w.relays[0],)).fetchone()
    assert service.plan_for(w.db, 1, relay, int(time.time())) == {"items": []}  # off by default
    _enable(w)
    now = int(time.time())
    plans = [service.plan_for(w.db, 1, w.db.execute("SELECT * FROM servers WHERE id=?", (r,)).fetchone(), now) for r in w.relays]
    for p in plans:
        ids = sorted(i["id"] for i in p["items"])
        assert ids == sorted(service.item_id(w.gid, w.ids[ip]) for ip in (MAIN, B1, B2))  # two relays: both test everything
        addresses = {i["outbound"]["settings"]["vnext"][0]["address"] for i in p["items"]}
        assert addresses == {MAIN, B1, B2}
        assert p["xray"]["sha256"] == service.XRAY_SHA256
    assert sorted(p["phase_s"] for p in plans) == [0, 150]  # two testers, two slots


def test_agent_report_carries_the_plan_and_stores_results(w):
    _enable(w)
    sid, key = make_server(w.owner, "relay-x", "relay")
    w.db.execute("UPDATE servers SET datapath_on=1 WHERE id=?", (sid,))
    item = service.item_id(w.gid, w.ids[B1])
    r = report(w.owner, key, public_ip="5.5.5.5", datapath=[
        {"id": item, "ok": True, "ttfb_ms": 300, "mbps": 42.5}, {"id": "g999s1", "ok": True}, {"id": item, "ok": "yes"}])
    assert r.status_code == 200, r.text
    assert isinstance(r.json()["datapath"]["items"], list)
    rows = w.db.execute("SELECT group_id, member_id, ok, mbps FROM datapath_results").fetchall()
    assert [tuple(x) for x in rows] == [(w.gid, w.ids[B1], 1, 42.5)]  # foreign group and malformed row dropped


def _results(w, ip, oks, relays=None, mbps=None, at=None):
    at = at or int(time.time())
    for relay in relays or w.relays:
        for n, ok in enumerate(oks):
            w.db.execute("INSERT INTO datapath_results (server_id, ts, group_id, member_id, ok, mbps, error) VALUES (?,?,?,?,?,?,?)",
                         (relay, at - 300 * (len(oks) - 1 - n), w.gid, w.ids[ip], int(ok), mbps if ok else None, None if ok else "timeout"))


def test_health_needs_every_testing_relay_to_see_no_data(w):
    now = int(time.time())
    _results(w, B1, [0, 0], relays=w.relays[:1])
    assert service.health(w.db, w.gid, w.ids[B1], now)["state"] == "bad"
    _results(w, B1, [0, 1], relays=w.relays[1:])
    assert service.health(w.db, w.gid, w.ids[B1], now)["state"] == "good"  # the other relay got an answer
    _results(w, B2, [1, 1], mbps=1.5)
    h = service.health(w.db, w.gid, w.ids[B2], now)
    assert h["state"] == "weak" and h["mbps"] == 1.5
    assert service.health(w.db, w.gid, w.ids[MAIN], now)["state"] == "unknown"


def test_failover_skips_a_backup_that_carries_no_data(w):
    now = int(time.time())
    _results(w, B1, [0, 0, 0], at=now + 61)
    _results(w, B2, [1, 1, 1], mbps=80, at=now + 61)
    w.probe({MAIN: 0, B1: 1, B2: 1})
    assert w.tick(now) == "main_down"
    assert w.tick(now + 61) == "verifying"
    assert w.content() == B2  # B1 answers TCP but moves no data
    members = {m["server_id"]: m for m in w.owner.get("/api/v1/automation/groups").json()["groups"][0]["members"]}
    assert members[w.ids[B1]]["data"] == "bad" and members[w.ids[B2]]["data"] == "good"


def test_without_data_results_the_order_of_the_group_still_rules(w):
    now = int(time.time())
    w.probe({MAIN: 0, B1: 1, B2: 1})
    w.tick(now)
    assert w.tick(now + 61) == "verifying" and w.content() == B1


def test_dp_switch_lets_a_dead_data_path_count_as_down(w):
    now = int(time.time())
    w.db.execute("INSERT INTO settings (workspace_id, key, value) VALUES (1, 'dp_switch', '1')")
    _results(w, MAIN, [0, 0, 0], at=now + 61)
    w.probe({MAIN: 1, B1: 1, B2: 1})
    assert w.tick(now) == "main_down"
    assert w.tick(now + 61) == "verifying" and w.content() == B1


def test_issues_name_the_serving_server_critical_and_a_backup_warning(w):
    now = int(time.time())
    _results(w, MAIN, [0, 0])
    _results(w, B2, [0, 0], relays=w.relays[:1])
    found = {i["server_id"]: i for i in w.owner.get("/api/v1/issues").json() if i["code"] == "datapath_bad:%d" % w.gid}
    assert found[w.ids[MAIN]]["severity"] == "critical"  # it serves the record and two relays agree
    assert found[w.ids[B2]]["severity"] == "warning"  # a backup, seen by one relay
    assert w.ids[B1] not in found


def test_sources_api_keeps_the_secret_sealed(w, monkeypatch):
    monkeypatch.setattr(service, "_fetch", lambda url: VLESS + "\n" + WG)
    r = w.owner.post("/api/v1/automation/datapath/sources", json={"label": "test sub", "secret": "https://sub.example.com/sub/abcdefgh"})
    assert r.status_code == 201, r.text
    out = r.json()
    assert out["configs"] == 2 and out["hint"] == "efgh" and "secret" not in out
    blob = w.db.execute("SELECT secret FROM datapath_sources WHERE id=?", (out["id"],)).fetchone()[0]
    assert b"sub.example.com" not in bytes(blob)
    status = w.owner.get("/api/v1/automation/datapath").json()
    assert status["matched_groups"] == 1 and len(status["members"]) == 3
    bad = w.owner.post("/api/v1/automation/datapath/sources", json={"label": "x", "secret": "ftp://nothing-here"})
    assert bad.status_code == 422
    assert w.owner.delete("/api/v1/automation/datapath/sources/%d" % out["id"]).status_code == 204
    log = json.dumps([dict(r) for r in w.db.execute("SELECT title, detail FROM automation_log")])
    assert "sub.example.com" not in log


def test_failed_fetch_keeps_the_last_good_configs(monkeypatch):
    service._cache.clear()
    monkeypatch.setattr(service, "_fetch", lambda url: VLESS)
    service.refresh_source(7, 1, "https://sub.example.com/x")
    assert len(service.configs(7)) == 1

    def boom(url):
        raise ValueError("down")
    monkeypatch.setattr(service, "_fetch", boom)
    service.refresh_source(7, 1, "https://sub.example.com/x")
    assert len(service.configs(7)) == 1 and service._cache[(7, 1)]["error"] == "fetch"
    service._cache.clear()


def test_match_prefers_name_and_port_then_a_port_of_its_own():
    G = lambda i, name, port: {"id": i, "name": name, "port": port}  # noqa: E731
    groups = [G(1, "de.example.com", 19446), G(8, "de.other.example", 19447), G(9, "wg-de.example.com", 19446)]
    c = lambda proto, host, port: {"proto": proto, "host": host, "port": port}  # noqa: E731
    found = [c("vless", "de.example.com", 19447), c("vless", "de.example.com", 19446), c("wireguard", "wg-de.example.com", 51444)]
    got = {g: (x["host"], x["port"]) for g, x in service.match(groups, found).items()}
    assert got == {1: ("de.example.com", 19446), 8: ("de.example.com", 19447), 9: ("wg-de.example.com", 51444)}


def test_records_sharing_a_port_share_its_only_link():
    G = lambda i, name, port: {"id": i, "name": name, "port": port}  # noqa: E731
    c = lambda host, port: {"proto": "vless", "host": host, "port": port}  # noqa: E731
    groups = [G(1, "de.example.com", 19446), G(8, "de.reseller.example", 19447), G(16, "de.backup.example", 19447)]
    got = {g: (x["host"], x["port"]) for g, x in service.match(groups, [c("de.example.com", 19446), c("de.example.com", 19447)]).items()}
    assert got == {1: ("de.example.com", 19446), 8: ("de.example.com", 19447), 16: ("de.example.com", 19447)}
    two = service.match(groups, [c("de.example.com", 19446), c("a.example.com", 19447), c("b.example.com", 19447)])
    assert set(two) == {1}  # two different links on the shared port: neither record can tell which one is its own
    named = service.match(groups, [c("de.reseller.example", 19447), c("de.example.com", 19447)])
    assert named[8]["host"] == "de.reseller.example" and named[16]["host"] == "de.example.com"


def test_a_config_borrowed_by_another_record_speaks_that_record_s_name():
    ws_link = "vless://u@de.example.com:19447?type=ws&security=tls&sni=de.example.com&host=de.example.com&path=%2Fx&alpn=http%2F1.1#HA"
    ob = links.parse(ws_link)["outbound"]
    assert ob["streamSettings"]["wsSettings"] == {"path": "/x", "host": "de.example.com"}
    moved = links.rename(ob, "de.example.com", "de.reseller.example")
    assert moved["streamSettings"]["tlsSettings"]["serverName"] == "de.reseller.example"
    assert moved["streamSettings"]["wsSettings"]["host"] == "de.reseller.example"
    assert ob["streamSettings"]["tlsSettings"]["serverName"] == "de.example.com"  # the original is left alone
    reality = links.parse(VLESS)["outbound"]
    assert links.rename(reality, "grp.example.com", "x.example")["streamSettings"]["realitySettings"]["serverName"] == "www.example.org"
