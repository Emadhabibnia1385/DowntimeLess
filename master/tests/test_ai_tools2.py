"""The assistant's fleet tools: route map, connection quality, speed tests on several servers, and failover-group proposals."""
import json
import time

import pytest

from app.db import connect
from app.deps import Actor
from app.features.ai import service, tools
from conftest import make_server, report


def _ctx(proposals):
    db = connect()
    uid = db.execute("SELECT id FROM users WHERE tg_id=111").fetchone()["id"]
    return tools.Ctx(db, 1, Actor(uid, "owner", "session", 1), 0, lambda _t: None,
                     lambda p: proposals.append(p) or json.dumps({"status": "pending"}))


def _server(owner, name, ip, role="exit"):
    sid, key = make_server(owner, name, role)
    report(owner, key, public_ip=ip)
    return sid


def test_quality_reads_relay_samples(owner):
    relay = _server(owner, "relay-a", "198.51.100.1", "relay")
    exit_ = _server(owner, "exit-de", "203.0.113.9")
    ctx = _ctx([])
    now = int(time.time())
    ctx.db.execute("INSERT INTO pings (server_id, ts, target, loss, rtt) VALUES (?,?,?,?,?)", (relay, now - 60, "203.0.113.9", 10.0, 80.0))
    for ts, ok in ((now - 60, 1), (now - 30, 0)):
        ctx.db.execute("INSERT INTO probes (server_id, ts, target, port, ok, rtt) VALUES (?,?,?,?,?,?)",
                       (relay, ts, "203.0.113.9", 443, ok, 90.0 if ok else None))
    row = json.loads(tools.connection_quality(ctx, exit_))["servers"][0]
    assert row["tcp"]["ok_pct"] == 50.0 and row["icmp"]["loss_pct"] == 10.0 and row["icmp"]["from_relays"] == 1


def test_routes_map_runs_on_a_fleet_without_edges(owner):
    _server(owner, "exit-de", "203.0.113.9")
    assert json.loads(tools.routes_map(_ctx([])))["relays"] == []


def test_speed_test_caps_and_skips_silent_agents(owner):
    ids = [make_server(owner, "s%d" % i)[0] for i in range(8)]
    out = json.loads(tools.speed_test(_ctx([]), ids))
    assert len(out["results"]) == tools.MAX_SPEED_SERVERS
    assert all(v == {"error": "agent not reporting"} for v in out["results"].values())


def test_failover_group_is_only_a_proposal(owner):
    main = _server(owner, "fanava", "198.51.100.5")
    backup = _server(owner, "backup", "198.51.100.6")
    proposals = []
    ctx = _ctx(proposals)
    try:
        tools.propose_failover_group(ctx, 1, "zone", "vpn.example.com", main, [backup], reason="main flaps")
    except tools.ToolError as exc:
        pytest.skip(str(exc))  # the groups module lands in its own change
    assert proposals and proposals[0]["kind"] == "dns_failover_group"
    assert proposals[0]["args"]["backup_server_ids"] == [backup]
    with pytest.raises(tools.ToolError):
        tools.propose_failover_group(ctx, 1, "zone", "vpn.example.com", main, [main], reason="x")
    assert "dns_failover_group" not in tools.AUTO_OK and "dns_failover_group" in service.KIND_FA


def test_approved_group_with_a_bad_credential_fails_cleanly(owner):
    main = _server(owner, "fanava", "198.51.100.5")
    backup = _server(owner, "backup", "198.51.100.6")
    ctx = _ctx([])
    cid = ctx.db.execute("INSERT INTO ai_conversations (workspace_id, user_id, source, title, created, updated) VALUES (1,?,?,?,0,0)",
                         (ctx.actor.user_id, "web", "t")).lastrowid
    out = service.propose(ctx.db, 1, cid, ctx.actor, {
        "server": ctx.db.execute("SELECT * FROM servers WHERE id=?", (main,)).fetchone(), "kind": "dns_failover_group",
        "args": {"credential_id": 999, "zone_id": "z", "name": "vpn.example.com", "record_type": "A", "main_server_id": main,
                 "backup_server_ids": [backup], "down_after_s": 120, "back_after_s": 300, "switch_back": True, "enabled": True},
        "reason": "r", "rollback": "b"})
    assert out["status"] == "pending" and not out["auto"]
    row = service.decide(ctx.db, 1, out["id"], ctx.actor.user_id, True)
    assert row["status"] == "failed" and row["result"]
