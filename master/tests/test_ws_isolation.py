"""Acting in workspace A never reads, changes or deletes workspace B's rows, on every endpoint the API has."""
import time

import pytest
from fastapi.routing import APIRoute

from test_workspace_guard import NOT_SCOPED, NOT_SCOPED_EXACT
from ws_world import A_MARKS, B_MARKS, build, dump, switch

NOT_FOUND = {"server.not_found", "category.not_found", "key.not_found", "channel.not_found",
             "member.not_found", "issue.not_found", "ack.not_found", "member.invite_not_found", "credential.not_found",
             "rule.not_found", "group.not_found", "approval.not_found", "bgp.ip_not_found", "bgp.line_not_found",
             "ai.conversation_not_found", "ai.action_not_found",
             "cloudflare.log_not_found", "datapath.not_found"}


@pytest.fixture
def world(owner, tg):
    return build(owner, tg)


def requests_into_b(w):
    """Every route of the API, called from A with B's ids wherever an id goes (path, query or body).

    The value says what must come back: 'nf' = one of the not-found codes, or an expected (status, code)."""
    b = w["b"]
    bs, bx = b["servers"]["bee-relay"], b["servers"]["bee-exit"]
    a_exit = w["a"]["servers"]["alfa-exit"]
    s = "/api/v1/servers/%d" % bx
    group_body = {"credential_id": b["credential"], "zone_id": "c" * 32, "name": "bee-edge.example.com", "main_server_id": bx,
                  "backup_server_ids": [bs]}
    return {
        ("GET", "/api/v1/automation"): ("GET", "/api/v1/automation", None, "list"),
        ("GET", "/api/v1/ai/settings"): ("GET", "/api/v1/ai/settings", None, "list"),
        ("PUT", "/api/v1/ai/settings"): ("PUT", "/api/v1/ai/settings", {"credential_id": b["credential"]}, "nf"),
        ("GET", "/api/v1/ai/conversations"): ("GET", "/api/v1/ai/conversations", None, "list"),
        ("POST", "/api/v1/ai/conversations"): ("POST", "/api/v1/ai/conversations", {"message": "x"}, (409, "ai.no_credential")),
        ("GET", "/api/v1/ai/conversations/{cid}"): ("GET", "/api/v1/ai/conversations/%d" % b["conversation"], None, "nf"),
        ("POST", "/api/v1/ai/conversations/{cid}/messages"): ("POST", "/api/v1/ai/conversations/%d/messages" % b["conversation"],
                                                             {"message": "x"}, "nf"),
        ("POST", "/api/v1/ai/conversations/{cid}/stop"): ("POST", "/api/v1/ai/conversations/%d/stop" % b["conversation"], None, "nf"),
        ("GET", "/api/v1/ssh"): ("GET", "/api/v1/ssh", None, "list"),
        ("POST", "/api/v1/ssh/install"): ("POST", "/api/v1/ssh/install", {"server_ids": [bx]}, "nf"),
        ("POST", "/api/v1/ssh/servers/{server_id}/test"): ("POST", "/api/v1/ssh/servers/%d/test" % bx, None, "nf"),
        ("DELETE", "/api/v1/ssh/servers/{server_id}"): ("DELETE", "/api/v1/ssh/servers/%d" % bx, None, "nf"),
        ("DELETE", "/api/v1/ai/conversations/{cid}"): ("DELETE", "/api/v1/ai/conversations/%d" % b["conversation"], None, "nf"),
        ("POST", "/api/v1/ai/run-now"): ("POST", "/api/v1/ai/run-now", None, (409, "ai.no_credential")),
        ("GET", "/api/v1/ai/actions"): ("GET", "/api/v1/ai/actions", None, "list"),
        ("POST", "/api/v1/ai/actions/{aid}/decide"): ("POST", "/api/v1/ai/actions/%d/decide" % b["action"], {"approve": True}, "nf"),
        ("POST", "/api/v1/automation/preview"): ("POST", "/api/v1/automation/preview", {
            "credential_id": b["credential"], "domain": "edge.example.com", "zone": "c" * 32}, "nf"),
        ("PUT", "/api/v1/automation/servers/{sid}/recovery"): ("PUT", "/api/v1/automation/servers/%d/recovery" % bx, {}, "nf"),
        ("POST", "/api/v1/automation/servers/{sid}/dns"): ("POST", "/api/v1/automation/servers/%d/dns" % bx, {
            "credential_id": b["credential"], "domain": "edge.example.com", "zone": "c" * 32}, "nf"),
        ("PATCH", "/api/v1/automation/rules/{rid}"): ("PATCH", "/api/v1/automation/rules/%d" % b["rule"], {"enabled": False}, "nf"),
        ("DELETE", "/api/v1/automation/rules/{rid}"): ("DELETE", "/api/v1/automation/rules/%d" % b["rule"], None, "nf"),
        ("POST", "/api/v1/automation/rules/{rid}/restore"): ("POST", "/api/v1/automation/rules/%d/restore" % b["rule"], None, "nf"),
        ("POST", "/api/v1/automation/rules/{rid}/release"): ("POST", "/api/v1/automation/rules/%d/release" % b["rule"], None, "nf"),
        ("POST", "/api/v1/automation/rules/{rid}/ack"): ("POST", "/api/v1/automation/rules/%d/ack" % b["rule"], None, "nf"),
        ("GET", "/api/v1/automation/groups"): ("GET", "/api/v1/automation/groups", None, "list"),
        ("GET", "/api/v1/automation/datapath"): ("GET", "/api/v1/automation/datapath", None, "list"),
        ("POST", "/api/v1/automation/datapath/sources"): ("POST", "/api/v1/automation/datapath/sources",
                                                          {"label": "x", "secret": "not a link"}, (422, "datapath.invalid")),
        ("DELETE", "/api/v1/automation/datapath/sources/{sid}"): ("DELETE", "/api/v1/automation/datapath/sources/%d" % b["dp_source"],
                                                                  None, "nf"),
        ("GET", "/api/v1/automation/groups/routes"): ("GET", "/api/v1/automation/groups/routes", None, "list"),
        ("POST", "/api/v1/automation/groups/preview"): ("POST", "/api/v1/automation/groups/preview", group_body, "nf"),
        ("POST", "/api/v1/automation/groups"): ("POST", "/api/v1/automation/groups", group_body, "nf"),
        ("PUT", "/api/v1/automation/groups/{gid}"): ("PUT", "/api/v1/automation/groups/%d" % b["group"], group_body, "nf"),
        ("DELETE", "/api/v1/automation/groups/{gid}"): ("DELETE", "/api/v1/automation/groups/%d" % b["group"], None, "nf"),
        ("GET", "/api/v1/automation/log"): ("GET", "/api/v1/automation/log?server_id=%d" % bx, None, "list"),
        ("GET", "/api/v1/automation/approvals"): ("GET", "/api/v1/automation/approvals", None, "list"),
        ("POST", "/api/v1/automation/approvals/{aid}"): ("POST", "/api/v1/automation/approvals/%d" % b["approval"], {"decision": "approve"}, "nf"),
        ("GET", "/api/v1/credentials"): ("GET", "/api/v1/credentials", None, "list"),
        ("POST", "/api/v1/credentials"): ("POST", "/api/v1/credentials", {"kind": "cloudflare", "label": "a-extra", "secret": "alfa-secret-extra-1"}, (201, None)),
        ("PATCH", "/api/v1/credentials/{cid}"): ("PATCH", "/api/v1/credentials/%d" % b["credential"], {"label": "stolen", "secret": "stolen-secret-token"}, "nf"),
        ("DELETE", "/api/v1/credentials/{cid}"): ("DELETE", "/api/v1/credentials/%d" % b["credential"], None, "nf"),
        ("POST", "/api/v1/credentials/{cid}/test"): ("POST", "/api/v1/credentials/%d/test" % b["credential"], None, "nf"),
        ("GET", "/api/v1/credentials/{cid}/zones"): ("GET", "/api/v1/credentials/%d/zones" % b["credential"], None, "nf"),
        ("GET", "/api/v1/cloudflare/{cid}/zones"): ("GET", "/api/v1/cloudflare/%d/zones" % b["credential"], None, "nf"),
        ("GET", "/api/v1/cloudflare/{cid}/zones/{zone_id}/records"): (
            "GET", "/api/v1/cloudflare/%d/zones/%s/records" % (b["credential"], "c" * 32), None, "nf"),
        ("POST", "/api/v1/cloudflare/{cid}/zones/{zone_id}/records"): (
            "POST", "/api/v1/cloudflare/%d/zones/%s/records" % (b["credential"], "c" * 32), {"type": "A", "name": "x", "content": "192.0.2.1"}, "nf"),
        ("PATCH", "/api/v1/cloudflare/{cid}/zones/{zone_id}/records/{record_id}"): (
            "PATCH", "/api/v1/cloudflare/%d/zones/%s/records/%s" % (b["credential"], "c" * 32, "d" * 32), {
                "expected": {"type": "A", "name": "x.example.com", "content": "192.0.2.1"},
                "record": {"type": "A", "name": "x", "content": "192.0.2.2"}}, "nf"),
        ("DELETE", "/api/v1/cloudflare/{cid}/zones/{zone_id}/records/{record_id}"): (
            "DELETE", "/api/v1/cloudflare/%d/zones/%s/records/%s" % (b["credential"], "c" * 32, "d" * 32), {
                "expected": {"type": "A", "name": "x.example.com", "content": "192.0.2.1"}}, "nf"),
        ("GET", "/api/v1/cloudflare/log"): ("GET", "/api/v1/cloudflare/log", None, "list"),
        ("POST", "/api/v1/cloudflare/log/{log_id}/rollback"): ("POST", "/api/v1/cloudflare/log/%d/rollback" % b["cf_log"], None, "nf"),
        ("POST", "/api/v1/assistant/chat"): ("POST", "/api/v1/assistant/chat", {
            "credential_id": b["credential"], "server_id": bx, "message": "status"}, "nf"),
        ("GET", "/api/v1/bgp"): ("GET", "/api/v1/bgp", None, "list"),
        ("POST", "/api/v1/bgp/ips"): ("POST", "/api/v1/bgp/ips", {"server_id": bx, "ip": "198.51.100.99"}, "nf"),
        ("DELETE", "/api/v1/bgp/ips/{ip_id}"): ("DELETE", "/api/v1/bgp/ips/%d" % b["ip_id"], None, "nf"),
        ("PUT", "/api/v1/bgp/dns/source"): ("PUT", "/api/v1/bgp/dns/source", {"credential_id": b["credential"]}, "nf"),
        ("POST", "/api/v1/bgp/dns/sync"): ("POST", "/api/v1/bgp/dns/sync", None, (409, "bgp.no_source")),
        ("POST", "/api/v1/bgp/dns/lines"): ("POST", "/api/v1/bgp/dns/lines", {"name": "bee-edge.example.com", "ip": "203.0.113.2"}, (409, "bgp.no_source")),
        ("DELETE", "/api/v1/bgp/dns/lines/{line_id}"): ("DELETE", "/api/v1/bgp/dns/lines/%d" % b["line"], None, "nf"),
        ("GET", "/api/v1/uptime"): ("GET", "/api/v1/uptime?range=30d", None, "list"),
        ("GET", "/api/v1/servers/{server_id}/uptime"): ("GET", "/api/v1/servers/%d/uptime?range=7d" % bx, None, "nf"),
        ("GET", "/api/v1/servers"): ("GET", "/api/v1/servers", None, "list"),
        ("POST", "/api/v1/servers"): ("POST", "/api/v1/servers", {"name": "a-new", "category_id": b["category"]}, (404, "category.not_found")),
        ("POST", "/api/v1/servers/{server_id}/enroll-token"): ("POST", s + "/enroll-token", None, "nf"),
        ("GET", "/api/v1/servers/{server_id}"): ("GET", s, None, "nf"),
        ("PATCH", "/api/v1/servers/{server_id}"): ("PATCH", s, {"name": "stolen", "count_upload": False}, "nf"),
        ("DELETE", "/api/v1/servers/{server_id}"): ("DELETE", s, None, "nf"),
        ("GET", "/api/v1/servers/{server_id}/metrics"): ("GET", s + "/metrics", None, "nf"),
        ("GET", "/api/v1/servers/{server_id}/jobs"): ("GET", s + "/jobs", None, "nf"),
        ("POST", "/api/v1/servers/{server_id}/jobs"): ("POST", s + "/jobs", {"kind": "reboot"}, "nf"),
        ("GET", "/api/v1/categories"): ("GET", "/api/v1/categories", None, "list"),
        ("POST", "/api/v1/categories"): ("POST", "/api/v1/categories", {"name": "a-new-cat"}, (201, None)),
        ("PATCH", "/api/v1/categories/{category_id}"): ("PATCH", "/api/v1/categories/%d" % b["category"], {"name": "stolen"}, "nf"),
        ("DELETE", "/api/v1/categories/{category_id}"): ("DELETE", "/api/v1/categories/%d" % b["category"], None, "nf"),
        ("GET", "/api/v1/overview"): ("GET", "/api/v1/overview", None, "list"),
        ("GET", "/api/v1/overview/history"): ("GET", "/api/v1/overview/history", None, "list"),
        ("GET", "/api/v1/issues"): ("GET", "/api/v1/issues", None, "list"),
        ("GET", "/api/v1/ping-matrix"): ("GET", "/api/v1/ping-matrix", None, "list"),
        ("GET", "/api/v1/snapshot"): ("GET", "/api/v1/snapshot", None, "list"),
        ("GET", "/api/v1/issues/history"): ("GET", "/api/v1/issues/history?range=30d", None, "list"),
        ("POST", "/api/v1/issues/ack"): ("POST", "/api/v1/issues/ack", {"key": "server:%d:disk" % bx, "mode": "always"}, "nf"),
        ("DELETE", "/api/v1/issues/ack"): ("DELETE", "/api/v1/issues/ack?key=server:%d:disk" % bx, None, "nf"),
        ("GET", "/api/v1/settings"): ("GET", "/api/v1/settings", None, "list"),
        ("PUT", "/api/v1/settings"): ("PUT", "/api/v1/settings", {"cpu_warn": 12}, (200, None)),
        ("GET", "/api/v1/keys"): ("GET", "/api/v1/keys", None, "list"),
        ("POST", "/api/v1/keys"): ("POST", "/api/v1/keys", {"name": "a2", "scope": "read"}, (201, None)),
        ("DELETE", "/api/v1/keys/{key_id}"): ("DELETE", "/api/v1/keys/%d" % b["key"], None, "nf"),
        ("GET", "/api/v1/telegram/channels"): ("GET", "/api/v1/telegram/channels", None, "list"),
        ("POST", "/api/v1/telegram/channels"): ("POST", "/api/v1/telegram/channels", {"name": "x", "chat_id": "-1003333333333"}, (201, None)),
        ("DELETE", "/api/v1/telegram/channels/{channel_id}"): ("DELETE", "/api/v1/telegram/channels/%d" % b["channel"], None, "nf"),
        ("POST", "/api/v1/telegram/channels/{channel_id}/test"): ("POST", "/api/v1/telegram/channels/%d/test" % b["channel"], None, "nf"),
        ("GET", "/api/v1/telegram/channels/{channel_id}/fleet-table"): ("GET", "/api/v1/telegram/channels/%d/fleet-table" % b["channel"], None, "nf"),
        ("PUT", "/api/v1/telegram/channels/{channel_id}/fleet-table"): ("PUT", "/api/v1/telegram/channels/%d/fleet-table" % b["channel"], {"columns": ["name"]}, "nf"),
        ("GET", "/api/v1/telegram/channels/{channel_id}/fleet-table/preview"): ("GET", "/api/v1/telegram/channels/%d/fleet-table/preview" % b["channel"], None, "nf"),
        ("POST", "/api/v1/telegram/channels/{channel_id}/fleet-table/send"): ("POST", "/api/v1/telegram/channels/%d/fleet-table/send" % b["channel"], None, "nf"),
        ("GET", "/api/v1/telegram/routes"): ("GET", "/api/v1/telegram/routes", None, "list"),
        ("PUT", "/api/v1/telegram/routes"): ("PUT", "/api/v1/telegram/routes", {"ram": "channel:%d" % b["channel"]}, (422, "route.unknown_channel")),
        ("GET", "/api/v1/reports/briefing"): ("GET", "/api/v1/reports/briefing?detail=full", None, "list"),
        ("GET", "/api/v1/reports/playbooks"): ("GET", "/api/v1/reports/playbooks", None, "list"),
        ("GET", "/api/v1/reports/playbooks/{code}"): ("GET", "/api/v1/reports/playbooks/disk", None, "list"),
        ("GET", "/api/v1/reports/health"): ("GET", "/api/v1/reports/health", None, "list"),
        ("GET", "/api/v1/reports/changes"): ("GET", "/api/v1/reports/changes?server_id=%d" % bx, None, "empty_events"),
        ("POST", "/api/v1/changes"): ("POST", "/api/v1/changes", {"text": "about B", "server_id": bx}, "nf"),
        ("GET", "/api/v1/reports/daily"): ("GET", "/api/v1/reports/daily", None, "list"),
        ("GET", "/api/v1/reports/incidents"): ("GET", "/api/v1/reports/incidents?since=%d" % (int(time.time()) - 86400 * 30), None, "list"),
        ("GET", "/api/v1/reports/availability"): ("GET", "/api/v1/reports/availability", None, "list"),
        ("GET", "/api/v1/reports/capacity"): ("GET", "/api/v1/reports/capacity", None, "list"),
        ("GET", "/api/v1/reports/relays"): ("GET", "/api/v1/reports/relays", None, "list"),
        ("GET", "/api/v1/members"): ("GET", "/api/v1/members", None, "list"),
        ("GET", "/api/v1/servers/{server_id}/host-health"): ("GET", "/api/v1/servers/%d/host-health" % bs, None, "nf"),
        ("PATCH", "/api/v1/servers/{server_id}/listeners"): ("PATCH", "/api/v1/servers/%d/listeners" % bs, {"proto": "tcp", "port": 22}, "nf"),
        ("PATCH", "/api/v1/servers/{server_id}/ignores"): ("PATCH", "/api/v1/servers/%d/ignores" % bs, {"kind": "container", "name": "bee-box", "ignored": False}, "nf"),
        ("POST", "/api/v1/members"): ("POST", "/api/v1/members", {"tg_id": 909, "role": "viewer"}, (201, None)),
        ("GET", "/api/v1/members/invites"): ("GET", "/api/v1/members/invites", None, "list"),
        ("POST", "/api/v1/members/invites"): ("POST", "/api/v1/members/invites", {"tg_username": "@a_newcomer", "role": "viewer"}, (201, None)),
        ("DELETE", "/api/v1/members/invites/{invite_id}"): ("DELETE", "/api/v1/members/invites/%d" % b["invite"], None, "nf"),
        ("POST", "/api/v1/members/invites/{invite_id}/approve"): ("POST", "/api/v1/members/invites/%d/approve" % b["invite"], None, "nf"),
        ("POST", "/api/v1/members/invites/{invite_id}/reject"): ("POST", "/api/v1/members/invites/%d/reject" % b["invite"], None, "nf"),
        ("PATCH", "/api/v1/members/{user_id}"): ("PATCH", "/api/v1/members/%d" % w["carol_id"], {"role": "viewer"}, "nf"),
        ("DELETE", "/api/v1/members/{user_id}"): ("DELETE", "/api/v1/members/%d" % w["carol_id"], None, "nf"),
        # also with an id of A, to prove A's own rows still answer: the ping matrix must name A's exit, not B's twin
        ("A-check", "ping"): ("GET", "/api/v1/ping-matrix", None, ("names", a_exit)),
    }


def _scoped_routes(app):
    out = set()
    for r in app.routes:
        if isinstance(r, APIRoute) and r.path not in NOT_SCOPED_EXACT and not r.path.startswith(NOT_SCOPED):
            out |= {(m, r.path) for m in r.methods}
    return out


def test_the_isolation_table_covers_every_route(world):
    table = requests_into_b(world)
    assert _scoped_routes(world["app"]) == {k for k in table if k[0] != "A-check"}


def test_report_history_is_scoped_and_skips_the_open_window(world):
    from app.db import connect

    db = connect()
    sid = world["a"]["servers"]["alfa-exit"]
    end = int(time.time()) // 120 * 120
    db.execute("UPDATE servers SET created_at=? WHERE id=?", (end-4000, sid))
    db.execute("DELETE FROM metrics WHERE server_id=?", (sid,))
    for ts in (end-3600, end-1, end, end-3601):
        db.execute("INSERT INTO metrics(server_id,ts) VALUES(?,?)", (sid, ts))
    db.close()
    history = world["x"].get("/api/v1/overview").json()["report_history"]
    assert set(history) == {str(i) for i in world["a"]["servers"].values()}
    assert history[str(sid)] == "1" + "0"*28 + "1"


def test_acting_in_a_never_reads_changes_or_deletes_b(world):
    x, before_b = world["x"], dump(world["B"])
    for key, (method, url, body, expect) in requests_into_b(world).items():
        r = x.request(method, url, json=body)
        text = r.text
        assert not any(m in text for m in B_MARKS), (key, [m for m in B_MARKS if m in text])
        if expect == "nf":
            assert r.status_code == 404 and r.json()["code"] in NOT_FOUND, (key, r.status_code, text[:200])
        elif expect == "list":
            assert r.status_code == 200, (key, r.status_code, text[:200])
        elif expect == "empty_events":
            assert r.status_code == 200 and r.json()["events"] == [], key
        elif expect[0] == "names":
            cells = r.json()
            assert cells and {c["to_name"] for c in cells} == {"alfa-exit"} and {c["to_id"] for c in cells} == {expect[1]}, cells
        else:
            status, code = expect
            assert r.status_code == status, (key, r.status_code, text[:200])
            if code:
                assert r.json()["code"] == code, key
    assert dump(world["B"]) == before_b  # not one row of B moved


def test_lists_in_a_do_show_a(world):
    x = world["x"]
    assert {s["name"] for s in x.get("/api/v1/servers").json()} == {"alfa-relay", "alfa-exit"}
    text = "".join(x.get(u).text for u in ("/api/v1/servers", "/api/v1/categories", "/api/v1/keys",
                                           "/api/v1/telegram/channels", "/api/v1/issues/history?range=24h", "/api/v1/issues"))
    assert all(m in text for m in A_MARKS), [m for m in A_MARKS if m not in text]
    assert x.get("/api/v1/settings").json()["cpu_warn"] == 77
    assert x.get("/api/v1/overview").json()["servers_total"] == 2
    bgp = x.get("/api/v1/bgp").json()
    assert {n["name"] for n in bgp["relays"] + bgp["exits"]} == {"alfa-relay", "alfa-exit"}
    assert [(i["ip"], i["label"]) for i in bgp["exits"][0]["ips"]] == [("198.51.100.2", ""), ("198.51.100.20", "alfa-nic")]


def test_switching_to_b_shows_only_b_and_a_ids_vanish(world):
    x = world["x"]
    me = switch(x, world["B"])
    assert me["workspace"]["id"] == world["B"] and me["role"] == "viewer" and me["workspace"]["is_personal"] is False
    assert x.get("/api/v1/auth/me").json()["workspace"]["id"] == world["B"]
    text = "".join(x.get(u).text for u in ("/api/v1/servers", "/api/v1/categories", "/api/v1/snapshot",
                                           "/api/v1/ping-matrix", "/api/v1/reports/briefing?detail=full",
                                           "/api/v1/reports/changes", "/api/v1/issues/history?range=24h",
                                           "/api/v1/reports/relays", "/api/v1/reports/health",
                                           "/api/v1/reports/daily", "/api/v1/reports/capacity", "/api/v1/reports/availability",
                                           "/api/v1/bgp", "/api/v1/issues"))
    assert not any(m in text for m in A_MARKS), [m for m in A_MARKS if m in text]
    assert "bee-relay" in text and "bee-twin" in text
    assert x.get("/api/v1/settings").json()["cpu_warn"] == 55
    a_exit = world["a"]["servers"]["alfa-exit"]
    assert x.get("/api/v1/servers/%d" % a_exit).json()["code"] == "server.not_found"
    # a viewer in B: reads, never changes
    assert x.patch("/api/v1/servers/%d" % world["b"]["servers"]["bee-exit"], json={"name": "z"}).json()["code"] == "auth.forbidden"
    assert x.get("/api/v1/keys").status_code == 403 and x.get("/api/v1/members").status_code == 403
    switch(x, world["A"])
    assert {s["name"] for s in x.get("/api/v1/servers").json()} == {"alfa-relay", "alfa-exit"}


def test_b_owner_sees_b_and_cannot_reach_a(world):
    y, before_a = world["y"], dump(world["A"])
    a = world["a"]
    for method, url, body in (
        ("GET", "/api/v1/servers/%d" % a["servers"]["alfa-exit"], None),
        ("DELETE", "/api/v1/servers/%d" % a["servers"]["alfa-exit"], None),
        ("POST", "/api/v1/servers/%d/jobs" % a["servers"]["alfa-exit"], {"kind": "reboot"}),
        ("DELETE", "/api/v1/categories/%d" % a["category"], None),
        ("DELETE", "/api/v1/keys/%d" % a["key"], None),
        ("DELETE", "/api/v1/telegram/channels/%d" % a["channel"], None),
        ("DELETE", "/api/v1/members/%d" % world["x_id"], None),  # X is a member of B too: that one is B's to remove
    ):
        r = y.request(method, url, json=body)
        if url.endswith("/members/%d" % world["x_id"]):
            assert r.status_code == 204
            continue
        assert r.status_code == 404 and r.json()["code"] in NOT_FOUND, (url, r.text)
    assert dump(world["A"]) == before_a


def test_a_foreign_or_unknown_workspace_cannot_be_switched_to(world, owner, tg):
    from ws_world import CAROL_TG, login

    carol = login(world["app"], tg, CAROL_TG)
    switch(carol, world["B"])
    assert carol.post("/api/v1/auth/workspace", json={"workspace_id": world["A"]}).json()["code"] == "workspace.not_found"
    assert carol.post("/api/v1/auth/workspace", json={"workspace_id": 999}).json()["code"] == "workspace.not_found"
    assert {s["name"] for s in carol.get("/api/v1/servers").json()} == {"bee-relay", "bee-exit", "bee-twin"}


def test_names_and_chats_are_unique_per_workspace_only(world):
    x = world["x"]
    assert x.post("/api/v1/categories", json={"name": "B-cat"}).status_code == 201
    assert x.post("/api/v1/categories", json={"name": "B-cat"}).json()["code"] == "category.exists"
    # one chat belongs to one workspace; B's chat answers like a malformed id, so A learns nothing about it
    assert x.post("/api/v1/telegram/channels", json={"name": "c", "chat_id": "-1002222222222"}).json()["code"] == "channel.invalid"
    y = world["y"]
    assert [c["name"] for c in y.get("/api/v1/categories").json()] == ["B-cat"]
    assert len(y.get("/api/v1/telegram/channels").json()) == 1


def _expected_bytes(ws):
    from app.db import connect

    db = connect()
    r = db.execute("SELECT SUM(m.rx_delta) rx, SUM(m.tx_delta) tx FROM metrics m JOIN servers s ON s.id=m.server_id WHERE s.workspace_id=?",
                   (ws,)).fetchone()
    db.close()
    return r["rx"], r["tx"]


@pytest.mark.parametrize("side", ["A", "B"])
def test_fleet_totals_add_up_only_the_workspace_s_own_servers(world, side):
    c = world["x"] if side == "A" else world["y"]
    rx, tx = _expected_bytes(world[side])
    assert rx > 0
    ov = c.get("/api/v1/overview").json()
    assert (ov["rx_bytes_24h"], ov["tx_bytes_24h"]) == (rx, tx)
    assert c.get("/api/v1/overview/history?range=24h").json()["rx_total"] == rx
    servers = {s["server_id"] for s in c.get("/api/v1/reports/capacity").json()["servers"]}
    servers |= {s["server_id"] for s in c.get("/api/v1/reports/availability").json()["servers"]}
    servers |= {s["server_id"] for s in c.get("/api/v1/reports/health").json()["servers"]}
    assert servers == set(world[side.lower()]["servers"].values())


def test_both_workspaces_have_rows_in_every_check_table(world):
    from ws_world import CHECK_TABLES
    for ws in (world["A"], world["B"]):
        rows = dump(ws)
        assert all(rows[t] for t in CHECK_TABLES), {t: len(rows[t]) for t in CHECK_TABLES}
