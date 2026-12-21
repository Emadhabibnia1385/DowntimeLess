"""The BGP page: relays against foreign servers and the addresses an admin attaches to a server."""
import time

import pytest

from app.db import connect
from app.features.bgp import domains
from app.features.overview import service as overview
from conftest import make_server, report

EXIT_IP, EXTRA_IP, RELAY_IP, RELAY2_IP, STRAY_IP = "198.51.100.2", "198.51.100.77", "203.0.113.1", "203.0.113.2", "198.51.100.99"


def rule(port, to, to_port=None):
    return {"table": "relay_dnat", "proto": "tcp", "port": port, "to": to, "to_port": to_port or port}


def nft(*rules):
    return {"tables": ["ip relay_dnat"], "relay_dnat": True, "dnat_rules": len(rules), "dnat_by_table": {"relay_dnat": len(rules)},
            "dnat": list(rules), "dnat_unparsed": 0, "ip_forward": 1}


def fleet(owner, relay_rules=(), exit_tunnels=()):
    eid, ek = make_server(owner, "nl-1", "exit")
    report(owner, ek, agent_version="0.3.5", public_ip=EXIT_IP,
           checks={"tunnels": {"configs": list(exit_tunnels), "links": []}} if exit_tunnels else {})
    rid, rk = make_server(owner, "iran-1", "relay")
    assert report(owner, rk, agent_version="0.3.5", public_ip=RELAY_IP, checks={"nft": nft(*relay_rules)}).status_code == 200
    r2, r2k = make_server(owner, "iran-2", "relay")
    assert report(owner, r2k, agent_version="0.3.5", public_ip=RELAY2_IP, checks={"nft": nft()}).status_code == 200
    return eid, rid, r2


def get(owner):
    r = owner.get("/api/v1/bgp")
    assert r.status_code == 200, r.text
    return r.json()


def test_an_empty_workspace_has_an_empty_map(owner):
    got = get(owner)
    assert got["relays"] == [] and got["exits"] == [] and got["edges"] == [] and got["unassigned"] == []
    assert got["summary"] == {"relays": 0, "exits": 0, "edges": 0, "broken": 0, "unassigned": 0}


def test_a_dnat_rule_joins_a_relay_to_the_exit_that_owns_the_address(owner):
    eid, rid, r2 = fleet(owner, relay_rules=[rule(21001, EXIT_IP), rule(21002, EXIT_IP)])
    got = get(owner)
    [edge] = got["edges"]
    assert (edge["relay_id"], edge["exit_id"]) == (rid, eid)
    assert edge["via"] == ["dnat"] and edge["ports"] == [21001, 21002] and edge["ips"] == [EXIT_IP]
    assert edge["state"] == "unknown" and edge["verdict"] is None
    exit_node = got["exits"][0]
    assert exit_node["peer_ids"] == [rid] and exit_node["ips"][0]["peer_ids"] == [rid]
    assert [n["id"] for n in got["relays"]] == [rid, r2] and got["relays"][1]["peer_ids"] == []
    assert got["summary"] == {"relays": 2, "exits": 1, "edges": 1, "broken": 0, "unassigned": 0}


def test_a_foreign_server_with_two_addresses_is_one_node_and_each_address_shows_who_uses_it(owner):
    eid, rid, r2 = fleet(owner, relay_rules=[rule(21001, EXIT_IP)])
    r = owner.post("/api/v1/bgp/ips", json={"server_id": eid, "ip": EXTRA_IP, "label": "second NIC"})
    assert r.status_code == 201 and r.json()["ip"] == EXTRA_IP and r.json()["server_id"] == eid
    got = get(owner)
    [node] = got["exits"]
    assert [(i["ip"], i["kind"], i["label"]) for i in node["ips"]] == [(EXIT_IP, "main", ""), (EXTRA_IP, "extra", "second NIC")]
    assert node["ips"][0]["peer_ids"] == [rid] and node["ips"][1]["peer_ids"] == []


def test_a_second_relay_to_the_extra_address_makes_a_second_edge_to_the_same_exit(owner):
    eid, ek = make_server(owner, "nl-1", "exit")
    report(owner, ek, agent_version="0.3.5", public_ip=EXIT_IP)
    assert owner.post("/api/v1/bgp/ips", json={"server_id": eid, "ip": EXTRA_IP}).status_code == 201
    ids = []
    for name, ip, to in (("iran-1", RELAY_IP, EXIT_IP), ("iran-2", RELAY2_IP, EXTRA_IP)):
        sid, k = make_server(owner, name, "relay")
        assert report(owner, k, agent_version="0.3.5", public_ip=ip, checks={"nft": nft(rule(21001, to))}).status_code == 200
        ids.append(sid)
    got = get(owner)
    assert sorted((e["relay_id"], e["exit_id"], tuple(e["ips"])) for e in got["edges"]) == [(ids[0], eid, (EXIT_IP,)), (ids[1], eid, (EXTRA_IP,))]
    assert got["exits"][0]["peer_ids"] == ids
    assert [i["peer_ids"] for i in got["exits"][0]["ips"]] == [[ids[0]], [ids[1]]]


def test_a_tunnel_client_on_the_exit_that_dials_a_relay_is_an_edge_without_any_dnat(owner):
    cfg = {"name": "de", "type": "backhaul", "mode": "client", "transport": "tcp", "ports": [21001], "peer": RELAY_IP + ":3080",
           "unit": "backhaul-de.service", "active": "active"}
    eid, rid, _ = fleet(owner, exit_tunnels=[cfg])
    [edge] = get(owner)["edges"]
    assert (edge["relay_id"], edge["exit_id"], edge["via"], edge["ips"], edge["tunnel_active"]) == (rid, eid, ["tunnel"], [RELAY_IP], True)


def test_an_inactive_tunnel_unit_makes_the_edge_broken_and_is_counted(owner):
    cfg = {"name": "de", "type": "backhaul", "mode": "client", "ports": [21001], "peer": RELAY_IP + ":3080", "unit": "backhaul-de.service",
           "active": "failed"}
    fleet(owner, exit_tunnels=[cfg])
    got = get(owner)
    assert got["edges"][0]["state"] == "broken" and got["edges"][0]["tunnel_active"] is False
    assert got["summary"]["broken"] == 1


def test_probe_results_decide_the_state_of_an_edge(owner, monkeypatch):
    monkeypatch.setattr(overview, "PING_MIN_SAMPLES", 1)
    eid, rid, _ = fleet(owner, relay_rules=[rule(21001, EXIT_IP)])
    db = connect()
    now = int(time.time())
    db.executemany("INSERT INTO pings (server_id, ts, target, loss, rtt) VALUES (?,?,?,?,?)", [(rid, now - n, EXIT_IP, 0.0, 42.0) for n in range(3)])
    db.close()
    [edge] = get(owner)["edges"]
    assert edge["state"] == "ok" and edge["verdict"] == "ok" and edge["rtt_ms"] == 42.0


def test_a_silent_server_makes_its_edges_down(owner):
    eid, rid, _ = fleet(owner, relay_rules=[rule(21001, EXIT_IP)])
    db = connect()
    db.execute("UPDATE servers SET last_seen=? WHERE id=?", (int(time.time()) - 86400, eid))
    db.close()
    [edge] = get(owner)["edges"]
    assert edge["state"] == "down" and get(owner)["summary"]["broken"] == 1


def test_a_dnat_target_that_belongs_to_no_server_is_listed_to_be_assigned(owner):
    eid, rid, _ = fleet(owner, relay_rules=[rule(21001, STRAY_IP), rule(21002, "10.0.0.5"), rule(21003, RELAY2_IP)])
    got = get(owner)
    assert [(u["ip"], u["server_ids"], u["ports"]) for u in got["unassigned"]] == [(STRAY_IP, [rid], [21001])]  # private targets are not strays
    assert got["summary"]["unassigned"] == 1
    # a relay that forwards to another relay is not a relay-to-foreign edge
    assert got["edges"] == []
    assert owner.post("/api/v1/bgp/ips", json={"server_id": eid, "ip": STRAY_IP}).status_code == 201
    got = get(owner)
    assert got["unassigned"] == [] and [(e["exit_id"], e["ips"]) for e in got["edges"]] == [(eid, [STRAY_IP])]


def test_an_exit_dialing_an_address_no_server_owns_lists_it_and_a_relay_extra_address_then_makes_the_edge(owner):
    cfg = {"name": "de", "type": "backhaul", "mode": "client", "ports": [21001], "peer": "203.0.113.50:3080", "unit": "b.service", "active": "active"}
    eid, rid, _ = fleet(owner, exit_tunnels=[cfg])
    got = get(owner)
    assert got["edges"] == [] and [(u["ip"], u["server_ids"]) for u in got["unassigned"]] == [("203.0.113.50", [eid])]
    assert owner.post("/api/v1/bgp/ips", json={"server_id": rid, "ip": "203.0.113.50"}).status_code == 201
    got = get(owner)
    [edge] = got["edges"]
    assert (edge["relay_id"], edge["exit_id"], edge["ips"], edge["via"]) == (rid, eid, ["203.0.113.50"], ["tunnel"])
    assert got["unassigned"] == []
    relay = next(n for n in got["relays"] if n["id"] == rid)
    assert [(i["ip"], i["kind"], i["peer_ids"]) for i in relay["ips"]] == [(RELAY_IP, "main", []), ("203.0.113.50", "extra", [eid])]


def test_a_dnat_between_two_foreign_servers_is_a_chain_not_an_edge(owner):
    eid, rid, _ = fleet(owner)
    hid, hk = make_server(owner, "de-1", "exit")
    assert report(owner, hk, agent_version="0.3.5", public_ip="198.51.100.30", checks={"nft": nft(rule(21001, EXIT_IP))}).status_code == 200
    got = get(owner)
    assert got["edges"] == []
    assert [(c["from_id"], c["to_id"], c["ips"], c["via"], c["ports"]) for c in got["chains"]] == [(hid, eid, [EXIT_IP], ["dnat"], [21001])]
    assert got["summary"]["edges"] == 0


@pytest.mark.parametrize("bad", ["", "abc", "127.0.0.1", "0.0.0.0", "224.0.0.1", "169.254.1.1", "198.51.100.2/24", "999.1.1.1"])
def test_unusable_addresses_are_refused(owner, bad):
    eid, _, _ = fleet(owner)
    r = owner.post("/api/v1/bgp/ips", json={"server_id": eid, "ip": bad})
    assert r.status_code == 422
    if len(bad) >= 3:
        assert r.json()["code"] == "bgp.ip_invalid"


def test_an_address_is_stored_once_and_never_matches_another_server_s_main_address(owner):
    eid, rid, _ = fleet(owner)
    assert owner.post("/api/v1/bgp/ips", json={"server_id": eid, "ip": EXTRA_IP}).status_code == 201
    assert owner.post("/api/v1/bgp/ips", json={"server_id": eid, "ip": EXTRA_IP}).json()["code"] == "bgp.ip_exists"
    assert owner.post("/api/v1/bgp/ips", json={"server_id": rid, "ip": EXTRA_IP}).json()["code"] == "bgp.ip_exists"
    assert owner.post("/api/v1/bgp/ips", json={"server_id": rid, "ip": EXIT_IP}).json()["code"] == "bgp.ip_exists"
    assert owner.post("/api/v1/bgp/ips", json={"server_id": 9999, "ip": "198.51.100.5"}).json()["code"] == "server.not_found"


def test_one_server_has_a_ceiling_of_extra_addresses(owner):
    eid, _, _ = fleet(owner)
    for n in range(16):
        assert owner.post("/api/v1/bgp/ips", json={"server_id": eid, "ip": "198.51.100.%d" % (100 + n)}).status_code == 201
    assert owner.post("/api/v1/bgp/ips", json={"server_id": eid, "ip": "198.51.100.200"}).json()["code"] == "bgp.ip_limit"


def test_deleting_an_address_removes_it_and_a_missing_one_is_404(owner):
    eid, _, _ = fleet(owner)
    ip_id = owner.post("/api/v1/bgp/ips", json={"server_id": eid, "ip": EXTRA_IP}).json()["id"]
    assert owner.delete("/api/v1/bgp/ips/%d" % ip_id).status_code == 204
    assert [i["ip"] for i in get(owner)["exits"][0]["ips"]] == [EXIT_IP]
    assert owner.delete("/api/v1/bgp/ips/%d" % ip_id).json()["code"] == "bgp.ip_not_found"


def test_deleting_a_server_takes_its_addresses_with_it(owner):
    eid, _, _ = fleet(owner)
    owner.post("/api/v1/bgp/ips", json={"server_id": eid, "ip": EXTRA_IP})
    assert owner.delete("/api/v1/servers/%d" % eid).status_code in (200, 204)
    db = connect()
    assert db.execute("SELECT COUNT(*) FROM server_ips").fetchone()[0] == 0
    db.close()


def test_the_signed_out_visitor_gets_401_from_every_bgp_route(client):
    for method, path in (("GET", "/api/v1/bgp"), ("POST", "/api/v1/bgp/ips"), ("DELETE", "/api/v1/bgp/ips/1"), ("PUT", "/api/v1/bgp/dns/source"), ("POST", "/api/v1/bgp/dns/sync"), ("POST", "/api/v1/bgp/dns/lines"), ("DELETE", "/api/v1/bgp/dns/lines/1")):
        assert client.request(method, path, json={}).status_code == 401, (method, path)


# ---- reading Cloudflare ----------------------------------------------------------------------------

RECORDS = [{"type": "A", "name": "a.example.com", "content": EXIT_IP, "proxied": True},
           {"type": "A", "name": "b.example.com", "content": EXTRA_IP, "proxied": False},
           {"type": "CNAME", "name": "www.example.com", "content": "a.example.com", "proxied": True},
           {"type": "TXT", "name": "t.example.com", "content": "v=spf1", "proxied": False}]


class Page:
    def __init__(self, result, total_pages=1, success=True, status=200):
        self.result, self.total_pages, self.success, self.status = result, total_pages, success, status

    def raise_for_status(self):
        if self.status >= 400:
            raise domains.httpx.HTTPStatusError("x", request=None, response=type("R", (), {"status_code": self.status})())

    def json(self):
        return {"success": self.success, "result": self.result, "result_info": {"total_pages": self.total_pages}}


def test_zone_records_walks_every_page_keeps_only_address_records_and_sends_the_token_in_a_header(monkeypatch):
    seen = []

    def fake_get(url, params, headers, timeout, follow_redirects):
        seen.append((url, params["page"], headers["Authorization"], follow_redirects))
        return Page([RECORDS[params["page"] - 1]], total_pages=3)

    monkeypatch.setattr(domains.httpx, "get", fake_get)
    got = domains.zone_records("tok", "z1")
    assert [r["name"] for r in got] == ["a.example.com", "b.example.com", "www.example.com"]
    assert [s[1] for s in seen] == [1, 2, 3] and all(s[2] == "Bearer tok" and s[3] is False and "tok" not in s[0] for s in seen)


def test_an_unsuccessful_cloudflare_answer_is_an_error_not_an_empty_zone(monkeypatch):
    monkeypatch.setattr(domains.httpx, "get", lambda *a, **k: Page([], success=False))
    with pytest.raises(domains.failover.CloudError):
        domains.zone_records("tok", "z1")
    zone = {"id": "z1", "name": "example.com"}
    assert domains.read_zone("tok", zone) == (zone, None, "incomplete")
    monkeypatch.setattr(domains.httpx, "get", lambda *a, **k: Page([], status=403))
    assert domains.read_zone("tok", zone) == (zone, None, "auth")
    monkeypatch.setattr(domains.httpx, "get", lambda *a, **k: Page([], status=500))
    assert domains.read_zone("tok", zone) == (zone, None, "http")


# -- traffic share per edge (agent 0.3.6 counters) --

EXIT2_IP = "198.51.100.3"


def counted(rules, window=600, **conns):
    """An nft block whose DNAT rules grew by `conns[port]` new connections over the window."""
    out = nft(*rules)
    out["dnat_window_s"] = window
    out["dnat_new"] = [{**r, "conns": conns["p%d" % r["port"]]} for r in rules if "p%d" % r["port"] in conns]
    return out


def two_exits(owner):
    eid, ek = make_server(owner, "nl-1", "exit")
    report(owner, ek, agent_version="0.3.6", public_ip=EXIT_IP)
    e2, e2k = make_server(owner, "de-1", "exit")
    report(owner, e2k, agent_version="0.3.6", public_ip=EXIT2_IP)
    return eid, e2


def test_one_relay_splits_its_new_connections_between_its_exits_and_the_fleet(owner):
    eid, e2 = two_exits(owner)
    rid, rk = make_server(owner, "iran-1", "relay")
    rules = [rule(21001, EXIT_IP), rule(21002, EXIT_IP), rule(21003, EXIT2_IP)]
    report(owner, rk, agent_version="0.3.6", public_ip=RELAY_IP, checks={"nft": counted(rules, p21001=200, p21002=100, p21003=100)})
    got = get(owner)
    by = {e["exit_id"]: e for e in got["edges"]}
    assert by[eid]["traffic_conns_per_min"] == 30.0 and by[e2]["traffic_conns_per_min"] == 10.0
    assert by[eid]["traffic_share_pct"] == 75.0 and by[e2]["traffic_share_pct"] == 25.0
    assert by[eid]["traffic_basis"] == "conns" and by[eid]["traffic_mbps"] is None
    assert by[eid]["fleet_share_pct"] == 75.0
    assert got["traffic"] == {"basis": "conns", "total_mbps": None, "total_conns_per_min": 40.0, "edges_with_data": 2, "edges": 2}
    nodes = {n["id"]: n for n in got["exits"] + got["relays"]}
    assert nodes[eid]["traffic_share_pct"] == 75.0 and nodes[rid]["traffic_share_pct"] == 100.0
    assert nodes[rid]["traffic_conns_per_min"] == 40.0


def test_an_agent_without_counters_gives_no_share_never_a_guess(owner):
    eid, rid, r2 = fleet(owner, relay_rules=[rule(21001, EXIT_IP)])
    got = get(owner)
    [edge] = got["edges"]
    assert edge["traffic_share_pct"] is None and edge["traffic_conns_per_min"] is None and edge["traffic_basis"] is None
    assert edge["fleet_share_pct"] is None
    assert got["traffic"] == {"basis": None, "total_mbps": None, "total_conns_per_min": None, "edges_with_data": 0, "edges": 1}
    assert all(n["traffic_share_pct"] is None for n in got["exits"] + got["relays"])


def test_an_edge_without_counter_growth_has_no_share_while_its_sibling_does(owner):
    eid, e2 = two_exits(owner)
    rid, rk = make_server(owner, "iran-1", "relay")
    rules = [rule(21001, EXIT_IP), rule(21003, EXIT2_IP)]
    report(owner, rk, agent_version="0.3.6", public_ip=RELAY_IP, checks={"nft": counted(rules, p21001=60)})
    by = {e["exit_id"]: e for e in get(owner)["edges"]}
    assert by[eid]["traffic_share_pct"] == 100.0 and by[e2]["traffic_share_pct"] is None and by[e2]["traffic_conns_per_min"] is None


def test_two_relays_each_have_their_own_split_and_tunnel_bytes_are_mbit_per_second(owner):
    eid, e2 = two_exits(owner)
    rid, rk = make_server(owner, "iran-1", "relay")
    report(owner, rk, agent_version="0.3.6", public_ip=RELAY_IP, checks={"nft": counted([rule(21001, EXIT_IP)], p21001=10)})
    r2, r2k = make_server(owner, "iran-2", "relay")
    gre = {"name": "gre-de", "type": "backpack", "mode": "dial", "ports": [], "peer": EXIT2_IP, "iface": "gre-de",
           "rx_bytes": 9, "tx_bytes": 9, "window_bytes": 600 * 10_000_000 // 8}  # 10 Mbit/s for 600 s
    report(owner, r2k, agent_version="0.3.6", public_ip=RELAY2_IP, checks={"tunnels": {"configs": [gre], "links": [], "window_s": 600}})
    got = get(owner)
    by = {e["relay_id"]: e for e in got["edges"]}
    assert by[rid]["traffic_share_pct"] == 100.0 and by[rid]["traffic_basis"] == "conns"
    assert by[r2]["traffic_mbps"] == 10.0 and by[r2]["traffic_share_pct"] == 100.0 and by[r2]["traffic_basis"] == "bytes"
    # the fleet basis is the measure that covers more edges (a tie goes to bytes); the other edge has no fleet share
    assert got["traffic"]["basis"] == "bytes" and by[r2]["fleet_share_pct"] == 100.0 and by[rid]["fleet_share_pct"] is None


def test_counter_values_that_are_not_numbers_are_ignored():
    from app.features.bgp import traffic
    rep = {"checks": {"nft": {"dnat_window_s": 600, "dnat_new": [{"table": "t", "proto": "tcp", "port": 1, "to": EXIT_IP, "to_port": 1,
                                                                    "conns": "x"}, {"proto": "icmp", "port": 1, "to": EXIT_IP, "to_port": 1, "conns": 5}]},
                      "tunnels": {"window_s": 0, "configs": [{"type": "a", "name": "b", "window_bytes": 5}]}}}
    assert traffic.dnat_conns_pm(rep) == {} and traffic.tunnel_mbps(rep) == {}
