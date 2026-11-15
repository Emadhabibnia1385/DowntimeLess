"""Relay x location path matrix: every relay probes the public location ports of the other relays (TLS handshake, not just
a connect), and a pair that fails is named with the tunnel behind the port. Born from the 2026-11-14 wedged BackPack servers:
units active, nodes connected, one pair at 0% and another at 30%, nothing raised."""
import time

from app.db import connect
from conftest import make_server, report

EXIT_IP = "198.51.100.2"
IPS = {"iran-sepehr": "203.0.113.1", "iran-arno": "203.0.113.2", "iran-unk": "203.0.113.3", "iran-extra": "203.0.113.9"}
PORT = 21001


def rule(port, to=EXIT_IP, to_port=None):
    return {"table": "relay_dnat", "proto": "tcp", "port": port, "to": to, "to_port": to_port or port}


def nft(*rules, numgen=()):
    out = {"tables": ["ip relay_dnat"], "relay_dnat": True, "dnat_rules": len(rules) + len(numgen), "dnat_by_table": {"relay_dnat": len(rules)},
           "dnat": list(rules), "dnat_unparsed": len(numgen), "ip_forward": 1}
    if numgen:
        out["numgen"] = [{"table": "relay_dnat", "proto": "tcp", "port": p, "dests": 2} for p in numgen]
    return out


def samples(ip, port, n=6, fails=0, error="timeout", tls=None):
    """n probe results, the first `fails` of them failed (newest last in the report, so shuffle is irrelevant)."""
    return [{"target": ip, "port": port, "ok": k >= fails, "rtt_ms": 40 if k >= fails else None,
             "error": None if k >= fails else error, "tls": tls if k >= fails else None} for k in range(n)]


def exit_server(owner, name="nl-1", checks=None):
    sid, k = make_server(owner, name, "exit")
    report(owner, k, agent_version="0.3.3", public_ip=EXIT_IP, checks=dict({"listeners": [{"proto": "tcp", "port": 443, "proc": "xray", "addr": "0.0.0.0"}]}, **(checks or {})))
    return sid, k


def relay(owner, name, rules=(), numgen=(), probe=(), checks=None, **kw):
    sid, k = make_server(owner, name, "relay")
    body = dict({"nft": nft(*rules, numgen=numgen)}, **(checks or {}))
    r = report(owner, k, agent_version="0.3.3", public_ip=IPS[name], checks=body, probes=list(probe), **kw)
    assert r.status_code == 200, r.text
    return sid, k


def prove(ip, port):
    db = connect()
    db.execute("INSERT OR REPLACE INTO probe_ports (workspace_id, target, port, last_ok) VALUES (1,?,?,?)", (ip, port, int(time.time())))
    db.close()


def found(owner, prefix="relay_path_matrix"):
    return [i for i in owner.get("/api/v1/issues").json() if i["code"].startswith(prefix)]


def fleet(owner, from_sepehr, from_unk=None, port=PORT, numgen=(), arno_checks=None, n=6):
    """arno serves the location port; sepehr and unk probe it. `from_*` are the failures out of n samples (None = no probes)."""
    prove(IPS["iran-arno"], port)
    exit_server(owner)
    relay(owner, "iran-arno", rules=[] if numgen else [rule(port)], numgen=numgen, checks=arno_checks)
    relay(owner, "iran-sepehr", probe=samples(IPS["iran-arno"], port, n, from_sepehr) if from_sepehr is not None else [])
    relay(owner, "iran-unk", probe=samples(IPS["iran-arno"], port, n, from_unk) if from_unk is not None else [])


# ---- verdicts ----------------------------------------------------------------------------------

def test_a_pair_at_zero_percent_is_critical_and_names_relay_location_and_counts(owner):
    fleet(owner, from_sepehr=6, from_unk=0)
    [issue] = found(owner)
    assert issue["severity"] == "critical" and issue["server_name"] == "iran-arno"
    ev = issue["evidence"]
    assert ev["relay"] == "iran-arno" and ev["location"] == "nl-1" and ev["ports"] == ["tcp/21001"]
    assert ev["ok"] == 6 and ev["n"] == 12
    assert {"from": "iran-sepehr", "ok": 0, "n": 6} in ev["pairs"] and {"from": "iran-unk", "ok": 6, "n": 6} in ev["pairs"]
    assert ev["failed_from"] == ["iran-sepehr"]


def test_a_pair_below_one_hundred_percent_is_a_warning_and_a_single_lost_sample_is_not(owner):
    fleet(owner, from_sepehr=2, from_unk=0)
    [issue] = found(owner)
    assert issue["severity"] == "warning" and issue["evidence"]["ok"] == 10


def test_one_lost_sample_out_of_six_raises_nothing(owner):
    fleet(owner, from_sepehr=1, from_unk=0)
    assert not found(owner)


def test_fewer_than_six_samples_are_not_a_verdict(owner):
    fleet(owner, from_sepehr=5, from_unk=None, n=5)
    assert not found(owner)


def test_a_location_behind_numgen_needs_twenty_samples_for_a_partial_verdict(owner):
    fleet(owner, from_sepehr=3, from_unk=0, numgen=(PORT,), n=6)
    assert not found(owner)  # 3 of 6 on a two-exit pool is within the noise of six samples
    prove(IPS["iran-arno"], PORT)
    relay_probe = samples(IPS["iran-arno"], PORT, 20, 7)
    sid, k = make_server(owner, "iran-extra", "relay")
    report(owner, k, agent_version="0.3.3", public_ip=IPS["iran-extra"], checks={"nft": nft()}, probes=relay_probe)
    [issue] = found(owner)
    assert issue["severity"] == "warning" and issue["evidence"]["numgen"] is True
    assert {"from": "iran-extra", "ok": 13, "n": 20} in issue["evidence"]["pairs"]


def test_a_numgen_location_that_fails_every_sample_is_critical_with_only_six(owner):
    fleet(owner, from_sepehr=6, from_unk=0, numgen=(PORT,))
    [issue] = found(owner)
    assert issue["severity"] == "critical"


def test_a_refused_connection_to_a_closed_port_is_a_failure(owner):
    prove(IPS["iran-arno"], PORT)
    exit_server(owner)
    relay(owner, "iran-arno", rules=[rule(PORT)])
    relay(owner, "iran-sepehr", probe=samples(IPS["iran-arno"], PORT, 6, 6, error="refused"))
    [issue] = found(owner)
    assert issue["severity"] == "critical" and issue["evidence"]["errors"] == {"refused": 6}


def test_a_connect_without_a_completed_tls_handshake_fails_when_the_port_completes_tls_elsewhere(owner):
    """A wedged BackPack server still accepts the TCP connection; only the handshake tells."""
    prove(IPS["iran-arno"], PORT)
    exit_server(owner)
    relay(owner, "iran-arno", rules=[rule(PORT)])
    relay(owner, "iran-unk", probe=samples(IPS["iran-arno"], PORT, 6, 0, tls=True))
    stuck = [dict(p, tls=False) for p in samples(IPS["iran-arno"], PORT, 6, 0)]
    relay(owner, "iran-sepehr", probe=stuck)
    [issue] = found(owner)
    assert issue["severity"] == "critical" and issue["evidence"]["failed_from"] == ["iran-sepehr"]
    assert issue["evidence"]["errors"] == {"tls": 6}


def test_a_port_that_never_completes_tls_is_judged_by_the_connect_alone(owner):
    prove(IPS["iran-arno"], PORT)
    exit_server(owner)
    relay(owner, "iran-arno", rules=[rule(PORT)])
    relay(owner, "iran-sepehr", probe=[dict(p, tls=False) for p in samples(IPS["iran-arno"], PORT, 6, 0)])
    assert not found(owner)  # a plain port: TLS never worked there, so a failed handshake proves nothing


def test_an_unproven_port_a_single_relay_and_the_switch_are_all_quiet(owner):
    exit_server(owner)
    relay(owner, "iran-arno", rules=[rule(PORT)])
    relay(owner, "iran-sepehr", probe=samples(IPS["iran-arno"], PORT, 6, 6))
    assert not found(owner)  # the port never answered: not a location users reach
    prove(IPS["iran-arno"], PORT)
    assert found(owner)
    owner.put("/api/v1/settings", json={"on_relay_path_matrix": 0})
    assert not found(owner)


def test_a_relay_never_judges_itself_and_an_offline_relay_is_left_to_offline(owner):
    fleet(owner, from_sepehr=6)
    db = connect()
    db.execute("UPDATE servers SET last_seen=? WHERE name='iran-arno'", (int(time.time()) - 3600,))
    db.close()
    assert not found(owner) and [i for i in owner.get("/api/v1/issues").json() if i["code"] == "offline"]


# ---- evidence: the tunnel behind the port, the logs on both sides ------------------------------------

BP_SERVER = {"name": "nl3arno", "type": "backpack", "mode": "server", "transport": "udp", "ports": [PORT], "peer": None,
             "iface": "bp-nl3", "unit": "backpack-nl3arno.service", "active": "active"}
BP_CLIENT = {"name": "nl3arno", "type": "backpack", "mode": "client", "transport": "udp", "ports": [], "peer": IPS["iran-arno"],
             "iface": "bp-nl3", "unit": "backpack-nl3arno.service", "active": "active"}


def test_evidence_names_the_tunnel_unit_interface_and_the_log_lines_of_both_sides(owner):
    relay_logs = [{"unit": "backpack-nl3arno.service", "no_answer": 0, "handshake_fail": 0, "wrong_tag": 0, "control_channel": 3,
                   "dial_canceled": 5, "io_timeout": 0,
                   "last": ["control channel closed: read: i/o timeout", "dial 198.51.100.2:443: context canceled"]}]
    exit_logs = [{"unit": "backpack-nl3arno.service", "no_answer": 0, "handshake_fail": 0, "wrong_tag": 0, "control_channel": 0,
                  "dial_canceled": 0, "io_timeout": 2, "last": ["i/o timeout"]}]
    prove(IPS["iran-arno"], PORT)
    exit_server(owner, checks={"tunnels": {"configs": [BP_CLIENT], "links": []}, "tunnel_logs": exit_logs})
    relay(owner, "iran-arno", rules=[rule(PORT, to="127.0.0.1")],
          checks={"tunnels": {"configs": [BP_SERVER], "links": []}, "tunnel_logs": relay_logs})
    relay(owner, "iran-sepehr", probe=samples(IPS["iran-arno"], PORT, 6, 6))
    [issue] = found(owner)
    ev = issue["evidence"]
    assert ev["tunnel"] == "nl3arno" and ev["unit"] == "backpack-nl3arno.service" and ev["iface"] == "bp-nl3"
    assert ev["exit_client"] == {"server": "nl-1", "unit": "backpack-nl3arno.service"}
    assert ev["relay_log"] == ["control channel closed: read: i/o timeout", "dial 198.51.100.2:443: context canceled"]
    assert ev["exit_log"] == ["i/o timeout"]
    assert ev["relay_log_counts"] == {"control_channel": 3, "dial_canceled": 5, "io_timeout": 0}
    text = issue["suggestion"]
    assert text.index("systemctl restart backpack-nl3arno.service") < text.rindex("systemctl restart backpack-nl3arno.service")
    assert "nl-1" in text and "iran-arno" in text  # client side first (named), then the relay-side server


def test_without_tunnel_data_the_issue_still_names_the_location_port(owner):
    fleet(owner, from_sepehr=6, from_unk=0)
    [issue] = found(owner)
    assert issue["evidence"].get("unit") is None and "tcp/21001" in issue["evidence"]["ports"]


def test_the_older_all_or_nothing_forward_issue_is_not_repeated_for_a_port_the_matrix_covers(owner):
    prove(IPS["iran-arno"], PORT)
    exit_server(owner)
    relay(owner, "iran-arno", rules=[rule(PORT)])
    relay(owner, "iran-sepehr", probe=samples(IPS["iran-arno"], PORT, 6, 6))
    relay(owner, "iran-unk", probe=samples(IPS["iran-arno"], PORT, 6, 6))
    assert len(found(owner)) == 1 and not found(owner, "relay_forward_broken")
    owner.put("/api/v1/settings", json={"on_relay_path_matrix": 0})
    assert found(owner, "relay_forward_broken")


# ---- the probe plan ------------------------------------------------------------------------------------

def test_a_relay_probes_the_location_ports_of_the_others_with_a_tls_handshake(owner):
    exit_server(owner)
    relay(owner, "iran-arno", rules=[rule(PORT)], numgen=(21002,),
          checks={"tunnels": {"configs": [dict(BP_SERVER, ports=[21003])], "links": []}})
    _, k = make_server(owner, "iran-sepehr", "relay")
    resp = report(owner, k, agent_version="0.3.3", public_ip=IPS["iran-sepehr"], checks={"nft": nft()}).json()
    peers = {t["port"]: t for t in resp["probe_targets"] if t["target"] == IPS["iran-arno"]}
    assert set(peers) == {PORT, 21002, 21003} and all(t["tls"] is True for t in peers.values())
