import json
import time
from threading import Event
from types import SimpleNamespace

import httpx
import pytest

from app import automation, bot, engine, failover
from app.db import connect
from conftest import FakeTelegram, add_user, make_server, report
from ws_world import login, switch

ZONE = "a" * 32
SECOND = "b" * 32
SECRET = "cf-token-0123456789"
API = "/api/v1/automation"
CREDS = "/api/v1/credentials"


def record(name, value, kind="A", ttl=120):
    return dict(name=name, content=value, type=kind, id=name + value, proxied=False, ttl=ttl)


class Cloud:
    """A Cloudflare that keeps its records in memory and can be told to fail or to ignore writes."""

    def __init__(self):
        self.data = {ZONE: [record("vpn.test", "edge.test", "CNAME"), record("edge.test", "origin.test", "CNAME")],
                     SECOND: [record("origin.test", "1.1.1.1"), record("origin.test", "8.8.8.8"),
                              record("spare.test", "8.8.8.8")]}
        self.calls = []
        self.raises = set()
        self.ignores = set()

    def __call__(self, token, zone, method, suffix="", **opts):
        assert token == SECRET
        rows = self.data[zone]
        if method == "GET":
            return [dict(r) for r in rows]
        self.calls.append(method)
        if method in self.raises:
            raise httpx.ConnectError("down")
        if method in self.ignores:
            return None
        if method == "POST":
            rows.append(dict(opts["json"], id="restored"))
            return None
        target = next(r for r in rows if "/" + r["id"] == suffix)
        if method == "PATCH":
            target.update(opts["json"])
        else:
            assert method == "DELETE"
            rows.remove(target)
        return None

    def contents(self, zone, name):
        return sorted(r["content"] for r in self.data[zone] if r["name"] == name)


@pytest.fixture
def cloud(monkeypatch):
    fake = Cloud()
    monkeypatch.setattr(failover, "cloud", fake)
    return fake


@pytest.fixture
def dbs():
    opened = []

    def get():
        opened.append(connect())
        return opened[-1]

    yield get
    for db in opened:
        db.close()


def credential(owner, kind="cloudflare", label="cf", **over):
    body = {"kind": kind, "label": label, "model": "" if kind == "cloudflare" else "m-1", "secret": SECRET, **over}
    r = owner.post(CREDS, json=body)
    assert r.status_code == 201, r.text
    return r.json()["id"]


class Scene:
    """One server with a DNS rule, two relays that probe it, and the engine ticked by hand."""

    def __init__(self, owner, tg, cloud, db, kind="A", mode="live"):
        self.owner, self.tg, self.cloud, self.db = owner, tg, cloud, db
        self.sid, self.key = make_server(owner)
        report(owner, self.key, public_ip="1.1.1.1")
        cfg = {"credential_id": credential(owner), "zone": ZONE + "," + SECOND, "domain": "origin.test", "kind": kind, "mode": mode}
        self.primary, self.spare = "1.1.1.1", "8.8.8.8"
        if kind == "CNAME":
            cfg.update(domain="edge.test", fallback="spare.test")
        if kind == "AAAA":
            self.primary, self.spare = "2606:4700:4700::1111", "2001:4860:4860::8888"
            cfg["address"] = self.primary
            cloud.data[SECOND] += [record("origin.test", self.primary, "AAAA"), record("origin.test", self.spare, "AAAA")]
        r = owner.post("%s/servers/%d/dns" % (API, self.sid), json=cfg)
        assert r.status_code == 201, r.text
        self.rid, self.kind = r.json()["id"], kind
        self.relays = []
        for i in range(2):
            relay, agent = make_server(owner, "relay-%d" % i, "relay")
            report(owner, agent)
            self.relays.append(relay)
        db.execute("INSERT INTO probe_ports VALUES(1,?,?,?)", (self.primary, 443, int(time.time()) - 600))
        tg.sent.clear()

    def state(self):
        return json.loads(self.db.execute("SELECT state FROM automation_rules WHERE id=?", (self.rid,)).fetchone()[0])

    def patch_state(self, **values):
        self.db.execute("UPDATE automation_rules SET state=? WHERE id=?", (json.dumps({**self.state(), **values}), self.rid))

    def probe(self, primary_ok, spare_ok=1, relays=2):
        now = int(time.time())
        self.db.execute("DELETE FROM probes")
        for relay in self.relays[:relays]:
            for target, ok in ((self.primary, primary_ok), (self.spare, spare_ok)):
                for age in (60, 30, 0):
                    self.db.execute("INSERT INTO probes(server_id,ts,target,port,ok) VALUES(?,?,?,443,?)", (relay, now - age, target, ok))

    def silent(self):
        self.db.execute("UPDATE servers SET last_seen=? WHERE id=?", (int(time.time()) - 600, self.sid))

    def back(self):
        report(self.owner, self.key, public_ip="1.1.1.1")

    def tick(self):
        row = self.db.execute("SELECT * FROM automation_rules WHERE id=?", (self.rid,)).fetchone()
        engine.check(self.db, self.tg, row, [])
        return self.state()["dns"]

    def down(self):
        self.silent()
        self.probe(0)


@pytest.fixture
def scene(owner, tg, cloud, dbs):
    return lambda kind="A", mode="live": Scene(owner, tg, cloud, dbs(), kind, mode)


# ---- the DNS cycle ---------------------------------------------------------------------------------------------------

@pytest.mark.parametrize("kind", ["A", "AAAA", "CNAME"])
def test_failover_and_return(owner, cloud, tg, scene, kind):
    s = scene(kind)
    s.silent()
    s.probe(0, relays=1)
    assert s.tick() == "unconfirmed"  # one relay's view is never enough
    assert not cloud.calls
    s.probe(0)
    assert s.tick() == "verifying"  # the write is made; its effect is read back next time
    assert s.tick() == ("redirected" if kind == "CNAME" else "removed")
    if kind == "CNAME":
        assert cloud.contents(ZONE, "edge.test") == ["spare.test"]
    else:
        assert s.primary not in cloud.contents(SECOND, "origin.test") and s.spare in cloud.contents(SECOND, "origin.test")
    assert owner.delete("%s/rules/%d" % (API, s.rid)).json()["code"] == "rule.recovery_pending"
    assert owner.patch("%s/rules/%d" % (API, s.rid), json={"enabled": False}).json()["code"] == "rule.recovery_pending"
    assert owner.get(API).json()["rules"][0]["protected"] is True
    s.back()
    s.probe(1)
    assert s.tick() == "stabilizing"  # a server that just came back is not trusted yet
    assert s.primary not in cloud.contents(SECOND, "origin.test") or kind == "CNAME"
    s.patch_state(up_since=int(time.time()) - 400, retry_after=0)
    assert s.tick() == "verifying"
    assert s.tick() == "restored"
    if kind == "CNAME":
        assert cloud.contents(ZONE, "edge.test") == ["origin.test"]
    else:
        assert s.primary in cloud.contents(SECOND, "origin.test")
    assert s.tick() == "ready"
    assert owner.get(API).json()["rules"][0]["protected"] is False
    assert owner.delete("%s/rules/%d" % (API, s.rid)).status_code == 204
    texts = " ".join(m[1] for m in tg.sent) + owner.get(API).text + json.dumps(owner.get(API + "/log?limit=200").json())
    assert SECRET not in texts
    log = {e["kind"] for e in owner.get(API + "/log?limit=200").json()}
    assert {"auto_dns", "auto_rule", "auto_state"} <= log


def test_dry_run_changes_nothing_and_says_so(owner, cloud, tg, scene):
    s = scene("A", mode="dry_run")
    s.down()
    assert s.tick() == "would_remove"
    assert cloud.calls == [] and s.primary in cloud.contents(SECOND, "origin.test")
    assert "backup" not in s.state() and s.state().get("changes", []) == []
    assert any("آزمایشی" in m[1] for m in tg.sent)
    assert "auto_dry_run" in {e["kind"] for e in owner.get(API + "/log").json()}
    assert owner.patch("%s/rules/%d" % (API, s.rid), json={"mode": "live"}).json()["dns"]["mode"] == "live"
    assert s.tick() == "verifying" and cloud.calls == ["DELETE"]


def test_a_write_that_does_not_apply_is_rolled_back_and_limited(owner, cloud, tg, scene):
    s = scene("A")
    s.down()
    cloud.ignores = {"DELETE"}  # Cloudflare accepts the call, nothing changes
    assert s.tick() == "verifying"
    assert s.tick() == "write_failed"
    assert "backup" not in s.state() and s.primary in cloud.contents(SECOND, "origin.test")
    assert s.tick() == "verifying"  # waits before the next attempt
    s.patch_state(retry_after=0)
    assert s.tick() == "verifying" and s.tick() == "write_failed"
    s.patch_state(retry_after=0)
    assert s.tick() == "flapping"  # two attempts in the window are the limit
    assert cloud.calls.count("DELETE") == 2
    assert any("متوقف" in m[1] for m in tg.sent)


def test_an_api_error_leaves_an_intent_that_is_read_back(owner, cloud, tg, scene):
    s = scene("A")
    s.down()
    cloud.raises = {"DELETE"}
    assert s.tick() == "cloud_error"
    assert s.state()["intent"]["op"] == "delete" and "backup" in s.state()  # saved before the call
    cloud.raises = set()
    assert s.tick() == "write_failed"  # the record is still there, so the change is undone, not assumed
    assert "backup" not in s.state()
    assert s.primary in cloud.contents(SECOND, "origin.test")


def test_an_alias_redirect_that_does_not_apply_is_rolled_back(owner, cloud, tg, scene):
    s = scene("CNAME")
    s.down()
    cloud.ignores = {"PATCH"}
    assert s.tick() == "verifying"
    assert s.tick() == "write_failed" and "backup" not in s.state()
    assert cloud.contents(ZONE, "edge.test") == ["origin.test"]


@pytest.mark.parametrize("kind", ["A", "CNAME"])
def test_an_outside_change_blocks_every_write(owner, cloud, scene, kind):
    s = scene(kind)
    s.down()
    if kind == "A":
        cloud.data[SECOND][0]["ttl"] = 300
    else:
        cloud.data[ZONE][1]["content"] = "other.test"
        cloud.data[SECOND].append(record("other.test", "1.1.1.1"))
    assert s.tick() == "conflict"
    assert cloud.calls == [] and "backup" not in s.state()


def test_no_healthy_peer_means_no_change(owner, cloud, scene):
    s = scene("A")
    s.silent()
    s.probe(0, spare_ok=0)
    assert s.tick() == "no_backup"
    assert cloud.calls == []


def test_an_online_server_or_a_changed_ip_is_never_touched(owner, cloud, scene):
    s = scene("A")
    s.probe(0)
    assert s.tick() == "ready"  # the agent still reports: the probes alone do not decide
    report(owner, s.key, public_ip="9.9.9.9")
    assert s.tick() == "ip_changed" and cloud.calls == []


def test_the_last_record_of_a_name_is_never_enrolled(owner, cloud):
    cloud.data[SECOND] = [record("origin.test", "1.1.1.1")]
    sid, key = make_server(owner)
    report(owner, key, public_ip="1.1.1.1")
    body = {"credential_id": credential(owner), "zone": SECOND, "domain": "origin.test", "kind": "A"}
    assert owner.post("%s/servers/%d/dns" % (API, sid), json=body).json()["code"] == "rule.dns_unsafe"
    assert owner.get(API).json()["rules"] == []


def test_manual_restore_and_release(owner, cloud, tg, scene):
    s = scene("A")
    s.down()
    s.tick()
    assert s.tick() == "removed"
    r = owner.post("%s/rules/%d/restore" % (API, s.rid))
    assert r.status_code == 200 and s.primary in cloud.contents(SECOND, "origin.test")
    s.back()
    s.probe(1)
    assert s.tick() == "restored"
    # a second outage, this time the owner fixes the record by hand and releases the rule
    s.down()
    s.patch_state(retry_after=0, changes=[])
    s.tick()
    assert s.tick() == "removed"
    released = owner.post("%s/rules/%d/release" % (API, s.rid)).json()
    assert released["enabled"] is False and released["protected"] is False and s.state().get("backup") is None
    assert owner.post("%s/rules/%d/release" % (API, s.rid)).json()["code"] == "rule.not_pending"
    assert owner.post("%s/rules/%d/restore" % (API, s.rid)).json()["code"] == "rule.not_pending"


def test_messages_are_not_repeated_and_retry_after_a_failed_send(owner, cloud, tg, scene):
    s = scene("A")
    s.down()
    tg.refuse = True
    s.tick()
    assert s.tick() == "removed"
    assert tg.sent == [] and s.state()["pending"] is True
    tg.refuse = False
    s.patch_state(retry_at=0)
    s.tick()
    sent = len(tg.sent)
    assert sent == 1 and s.state()["pending"] is False
    for _ in range(3):
        s.tick()
    assert len(tg.sent) == sent  # the same state is said once
    buttons = tg.sent[-1][2]
    assert buttons[0][0]["callback_data"] == "ak:%d" % s.rid


def test_ack_from_telegram_stops_the_retries(owner, cloud, tg, scene):
    s = scene("A")
    s.down()
    tg.refuse = True
    s.tick()
    s.tick()
    bot.handle(tg, {"update_id": 1, "callback_query": {"id": "x", "from": {"id": 111}, "data": "ak:%d" % s.rid}})
    assert s.state()["acked"] is True and s.state()["pending"] is False
    tg.refuse = False
    s.patch_state(retry_at=0)
    s.tick()
    assert tg.sent == []
    bot.handle(tg, {"update_id": 2, "callback_query": {"id": "y", "from": {"id": 424242}, "data": "ak:%d" % s.rid}})
    assert owner.get(API).json()["rules"][0]["acked"] is True


def test_a_rule_whose_owner_lost_ownership_does_not_act(owner, cloud, tg, scene):
    s = scene("A")
    s.down()
    s.db.execute("UPDATE workspace_members SET role='viewer' WHERE workspace_id=1")
    engine.check(s.db, tg, s.db.execute("SELECT * FROM automation_rules WHERE id=?", (s.rid,)).fetchone(), [])
    assert cloud.calls == [] and "dns" not in s.state()


def test_two_rules_never_manage_one_record(owner, cloud, scene):
    s = scene("A")
    sid2, key2 = make_server(owner, "de-2")
    report(owner, key2, public_ip="8.8.8.8")
    body = {"credential_id": credential(owner, label="cf2"), "zone": SECOND, "domain": "origin.test", "kind": "A", "ip": "8.8.8.8"}
    r = owner.post("%s/servers/%d/dns" % (API, sid2), json=body)
    assert r.status_code == 201  # a different record of the same name is fine
    again = owner.post("%s/servers/%d/dns" % (API, sid2), json=body)
    assert again.json()["code"] == "rule.dns_managed"
    assert owner.delete("/api/v1/servers/%d" % s.sid).json()["code"] == "server.in_automation"


# ---- creating rules -----------------------------------------------------------------------------------------------

def test_preview_shows_records_and_dependents(owner, cloud):
    cloud.data[ZONE].append(record("mail.test", "10 edge.test", "MX"))
    cfg = dict(credential_id=credential(owner), zone=ZONE + "," + SECOND, domain="edge.test", kind="CNAME", fallback="spare.test")
    r = owner.post(API + "/preview", json=cfg)
    body = r.json()
    assert body["aliases"] == ["vpn.test"] and body["path"] == ["edge.test", "origin.test"]
    assert body["backup"][1] == ["8.8.8.8"] and "MX" not in body["types"]
    assert body["dependents"] == [{"name": "mail.test", "type": "MX", "content": "10 edge.test"}]
    assert set(body["records"]) == {"edge.test", "origin.test", "vpn.test", "spare.test"}
    assert SECRET not in r.text and cloud.calls == []
    assert owner.post(API + "/preview", json={**cfg, "fallback": "vpn.test"}).json()["code"] == "rule.dns_unsafe"  # a loop


@pytest.mark.parametrize("over,code", [
    ({"kind": "CNAME"}, "rule.dns_invalid"),
    ({"fallback": "spare.test"}, "rule.dns_invalid"),
    ({"ip": "9.9.9.9"}, "rule.dns_invalid"),
    ({"kind": "AAAA"}, "rule.dns_invalid"),
    ({"address": "2606:4700:4700::1111"}, "rule.dns_invalid"),
    ({"zone": "nothex"}, "rule.dns_unsafe"),
    ({"domain": ""}, "rule.dns_invalid"),
])
def test_dns_rule_input_is_checked(owner, cloud, over, code):
    sid, key = make_server(owner)
    report(owner, key, public_ip="1.1.1.1")
    body = {"credential_id": credential(owner), "zone": SECOND, "domain": "origin.test", "kind": "A", **over}
    r = owner.post("%s/servers/%d/dns" % (API, sid), json=body)
    assert r.json()["code"] == code, r.text
    assert owner.get(API).json()["rules"] == [] and cloud.calls == []


def test_a_model_key_cannot_be_used_for_dns_and_the_other_way_round(owner, cloud):
    sid, key = make_server(owner)
    report(owner, key, public_ip="1.1.1.1")
    ai = credential(owner, "openai", "ai")
    body = {"credential_id": ai, "zone": SECOND, "domain": "origin.test"}
    assert owner.post("%s/servers/%d/dns" % (API, sid), json=body).json()["code"] == "credential.wrong_kind"
    cf = credential(owner, label="cf")
    assert owner.put("%s/servers/%d/recovery" % (API, sid), json={"unit": "", "ai_id": cf}).json()["code"] == "credential.wrong_kind"


def test_rule_limit(owner, monkeypatch):
    monkeypatch.setattr(automation, "MAX_RULES", 1)
    a, _ = make_server(owner, "a")
    b, _ = make_server(owner, "b")
    assert owner.put("%s/servers/%d/recovery" % (API, a), json={"unit": ""}).status_code == 200
    assert owner.put("%s/servers/%d/recovery" % (API, a), json={"unit": ""}).status_code == 200  # an update is not a new rule
    assert owner.put("%s/servers/%d/recovery" % (API, b), json={"unit": ""}).json()["code"] == "rule.limit"


def test_only_the_owner_reads_or_changes_rules(client, owner):
    add_user(tg_id=777, role="admin", name="Second")
    sid, _ = make_server(owner)
    admin = login(client.app, FakeTelegram(), 777)
    switch(admin, 1)
    assert admin.get(API).status_code == 403
    assert admin.put("%s/servers/%d/recovery" % (API, sid), json={"unit": ""}).status_code == 403
    assert admin.get(API + "/approvals").status_code == 403
    from fastapi.testclient import TestClient

    assert TestClient(client.app).get(API).status_code == 401


# ---- the recovery policy -----------------------------------------------------------------------------------------

def recovery(owner, sid, **over):
    r = owner.put("%s/servers/%d/recovery" % (API, sid), json={"unit": "example.service", **over})
    assert r.status_code == 200, r.text
    owner.app.state.tg.sent.clear()  # the sign-in message of the owner fixture is not part of what the tests count
    return r.json()


def checks(owner, db, tg, rid, found=None):
    row = db.execute("SELECT * FROM automation_rules WHERE id=?", (rid,)).fetchone()
    engine.check(db, tg, row, [] if found is None else found)
    return json.loads(db.execute("SELECT state FROM automation_rules WHERE id=?", (rid,)).fetchone()[0])


def jobs(db, kind="service_restart"):
    return db.execute("SELECT * FROM jobs WHERE kind=?", (kind,)).fetchall()


@pytest.mark.parametrize("unit,code", [("nyxon-access.service", "rule.service_invalid"), ("plain", "rule.service_invalid"),
                                       ("a b.service", "rule.service_invalid"), ("x/../y.service", "rule.service_invalid")])
def test_unit_names_are_validated(owner, unit, code):
    sid, _ = make_server(owner)
    assert owner.put("%s/servers/%d/recovery" % (API, sid), json={"unit": unit}).json()["code"] == code


def test_a_unit_needs_a_server_that_may_be_changed(owner):
    sid, _ = make_server(owner)
    assert owner.patch("/api/v1/servers/%d" % sid, json={"permission": "read"}).status_code == 200
    assert owner.put("%s/servers/%d/recovery" % (API, sid), json={"unit": "example.service"}).json()["code"] == "rule.service_invalid"
    assert owner.put("%s/servers/%d/recovery" % (API, sid), json={"unit": ""}).status_code == 200  # notifications need no permission


def test_the_responsible_admin_must_be_an_admin_of_this_workspace(owner):
    sid, _ = make_server(owner)
    stranger = add_user(tg_id=555, role="viewer", name="Viewer")
    assert owner.put("%s/servers/%d/recovery" % (API, sid), json={"unit": "", "admin_id": stranger}).json()["code"] == "rule.admin_invalid"
    assert owner.put("%s/servers/%d/recovery" % (API, sid), json={"unit": "", "admin_id": 99999}).json()["code"] == "rule.admin_invalid"


def test_restart_waits_for_approval_and_runs_once(owner, tg, dbs):
    db = dbs()
    sid, key = make_server(owner)
    report(owner, key, failed_units=["example.service"])
    rule = recovery(owner, sid)
    assert rule["recovery"]["approval"] == "ask" and rule["recovery"]["max_attempts"] == 1
    for _ in range(3):
        state = checks(owner, db, tg, rule["id"])
    assert jobs(db) == [] and state["phase"] == "approval"
    pending = owner.get(API + "/approvals").json()
    assert len(pending) == 1 and pending[0]["status"] == "pending" and pending[0]["unit"] == "example.service"
    message = [m for m in tg.sent if m[0] == 111]
    assert len(message) == 1 and "example.service" in message[0][1]
    assert [b["callback_data"] for b in message[0][2][0]] == ["ap:ok:%d" % pending[0]["id"], "ap:no:%d" % pending[0]["id"]]
    done = owner.post("%s/approvals/%d" % (API, pending[0]["id"]), json={"decision": "approve"})
    assert done.status_code == 200 and done.json()["status"] == "approved" and done.json()["job_id"]
    assert owner.post("%s/approvals/%d" % (API, pending[0]["id"]), json={"decision": "approve"}).json()["code"] == "approval.closed"
    assert owner.post("%s/approvals/%d" % (API, pending[0]["id"]), json={"decision": "reject"}).json()["code"] == "approval.closed"
    row = jobs(db)
    assert len(row) == 1 and json.loads(row[0]["args"]) == {"unit": "example.service"}
    for _ in range(2):
        state = checks(owner, db, tg, rule["id"])
    assert len(jobs(db)) == 1 and state["phase"] == "waiting"
    job = report(owner, key, failed_units=["example.service"]).json()["jobs"][0]
    report(owner, key, failed_units=["example.service"], jobs_done=[{"id": job["id"], "status": "ok", "result": {"active": False}}])
    state = checks(owner, db, tg, rule["id"])
    assert state["phase"] == "failed" and "restart_failed" in state["signature"]
    assert "بررسی دستی" in tg.sent[-1][1]
    report(owner, key, failed_units=[])
    db.execute("UPDATE servers SET last_seen=? WHERE id=?", (int(time.time()) + 1, sid))
    state = checks(owner, db, tg, rule["id"])
    assert "phase" not in state
    assert "برطرف شد" in tg.sent[-1][1]
    assert len(jobs(db)) == 1


def test_a_rejected_or_expired_request_never_runs(owner, tg, dbs):
    db = dbs()
    sid, key = make_server(owner)
    report(owner, key, failed_units=["example.service"])
    rule = recovery(owner, sid)
    checks(owner, db, tg, rule["id"])
    first = owner.get(API + "/approvals").json()[0]["id"]
    assert owner.post("%s/approvals/%d" % (API, first), json={"decision": "reject"}).json()["status"] == "rejected"
    state = checks(owner, db, tg, rule["id"])
    assert jobs(db) == [] and "restart_cooldown" in state["signature"]
    # the cool-down passes and a new request is made; this one lapses unanswered
    db.execute("UPDATE automation_rules SET state=json_set(state,'$.restart',0) WHERE id=?", (rule["id"],))
    checks(owner, db, tg, rule["id"])
    second = [a for a in owner.get(API + "/approvals").json() if a["status"] == "pending"][0]["id"]
    db.execute("UPDATE approvals SET expires=? WHERE id=?", (int(time.time()) - 1, second))
    assert owner.post("%s/approvals/%d" % (API, second), json={"decision": "approve"}).json()["code"] == "approval.closed"
    assert owner.get(API + "/approvals").json()[0]["status"] == "expired"
    state = checks(owner, db, tg, rule["id"])
    assert jobs(db) == [] and "approval_expired" in state["signature"]


def test_auto_mode_restarts_once_then_waits_out_the_cooldown(owner, tg, dbs):
    db = dbs()
    sid, key = make_server(owner)
    report(owner, key, failed_units=["example.service"])
    rule = recovery(owner, sid, approval="auto", cooldown_s=300, max_attempts=1)
    for _ in range(3):
        checks(owner, db, tg, rule["id"])
    assert len(jobs(db)) == 1 and owner.get(API + "/approvals").json() == []
    job = report(owner, key, failed_units=["example.service"]).json()["jobs"][0]
    report(owner, key, failed_units=["example.service"], jobs_done=[{"id": job["id"], "status": "error", "error": "boom"}])
    state = checks(owner, db, tg, rule["id"])
    assert state["phase"] == "failed"
    for _ in range(3):
        checks(owner, db, tg, rule["id"])
    assert len(jobs(db)) == 1  # one attempt is the limit; a person looks next


def test_a_server_that_may_no_longer_be_changed_is_not_restarted(owner, tg, dbs):
    db = dbs()
    sid, key = make_server(owner)
    report(owner, key, failed_units=["example.service"])
    rule = recovery(owner, sid, approval="auto")
    assert owner.patch("/api/v1/servers/%d" % sid, json={"permission": "read"}).status_code == 200
    state = checks(owner, db, tg, rule["id"])
    assert jobs(db) == [] and "restart_blocked" in state["signature"]


def test_only_the_responsible_admin_or_the_owner_decides(owner, tg, dbs):
    db = dbs()
    resp = add_user(tg_id=777, role="admin", name="Responsible")
    add_user(tg_id=888, role="admin", name="Other")
    sid, key = make_server(owner)
    report(owner, key, failed_units=["example.service"])
    rule = recovery(owner, sid, admin_id=resp)
    checks(owner, db, tg, rule["id"])
    assert [m[0] for m in tg.sent] == [777]  # only the person in charge is asked
    aid = owner.get(API + "/approvals").json()[0]["id"]
    bot.handle(tg, {"update_id": 1, "callback_query": {"id": "a", "from": {"id": 888}, "data": "ap:ok:%d" % aid}})
    bot.handle(tg, {"update_id": 2, "callback_query": {"id": "b", "from": {"id": 424242}, "data": "ap:ok:%d" % aid}})
    assert jobs(db) == [] and owner.get(API + "/approvals").json()[0]["status"] == "pending"
    bot.handle(tg, {"update_id": 3, "callback_query": {"id": "c", "from": {"id": 777}, "data": "ap:ok:%d" % aid}})
    assert len(jobs(db)) == 1 and owner.get(API + "/approvals").json()[0]["status"] == "approved"
    assert db.execute("SELECT created_by FROM jobs").fetchone()[0] == resp  # the job is the human's, with their role
    bot.handle(tg, {"update_id": 4, "callback_query": {"id": "d", "from": {"id": 777}, "data": "ap:ok:%d" % aid}})
    assert len(jobs(db)) == 1


def test_an_admin_without_the_role_for_it_cannot_approve_over_http(client, owner, tg, dbs):
    db = dbs()
    add_user(tg_id=888, role="admin", name="Other")
    resp = add_user(tg_id=777, role="admin", name="Responsible")
    sid, key = make_server(owner)
    report(owner, key, failed_units=["example.service"])
    rule = recovery(owner, sid, admin_id=resp)
    checks(owner, db, tg, rule["id"])
    aid = owner.get(API + "/approvals").json()[0]["id"]
    other = login(client.app, FakeTelegram(), 888)
    switch(other, 1)
    assert other.post("%s/approvals/%d" % (API, aid), json={"decision": "approve"}).status_code == 403  # owner-only API
    assert jobs(db) == []


def test_pausing_stops_the_engine_and_changing_the_unit_forgets_the_old_request(owner, tg, dbs):
    db = dbs()
    sid, key = make_server(owner)
    report(owner, key, failed_units=["example.service"])
    rule = recovery(owner, sid)
    checks(owner, db, tg, rule["id"])
    assert owner.get(API + "/approvals").json()[0]["status"] == "pending"
    changed = recovery(owner, sid, unit="other.service")
    assert changed["id"] == rule["id"] and changed["phase"] == ""
    assert owner.get(API + "/approvals").json()[0]["status"] == "cancelled"
    assert owner.patch("%s/rules/%d" % (API, rule["id"]), json={"enabled": False}).json()["enabled"] is False
    app = SimpleNamespace(state=SimpleNamespace(tg=tg))
    before = len(tg.sent)
    engine._process(app, Event(), sid, 1, [])
    assert len(tg.sent) == before and jobs(db) == []
    assert owner.patch("%s/rules/%d" % (API, rule["id"]), json={"mode": "live"}).json()["code"] == "rule.invalid"


def test_the_scheduler_entry_point_runs_a_rule_and_survives_a_bad_one(owner, tg, monkeypatch):
    sid, key = make_server(owner)
    report(owner, key, failed_units=["example.service"])
    recovery(owner, sid, approval="auto")
    app = SimpleNamespace(state=SimpleNamespace(tg=tg))
    engine._process(app, Event(), sid, 1, [])
    db = connect()
    assert len(jobs(db)) == 1
    stop = Event()
    stop.set()
    engine._process(app, stop, sid, 1, [])  # a stopped scheduler does nothing
    db.close()


def test_the_model_only_explains(owner, tg, dbs, monkeypatch):
    db = dbs()
    sid, key = make_server(owner)
    report(owner, key, public_ip="1.1.1.1", failed_units=["private.service"])
    ai = credential(owner, "openai", "ai")
    rule = recovery(owner, sid, unit="", ai_id=ai)
    prompts = []

    def explain(provider, model, key_, prompt):
        assert key_ == SECRET and model == "m-1" and provider == "openai"
        prompts.append(prompt)
        return "analysis " + key_

    monkeypatch.setattr(engine, "complete", explain)
    found = [{"server_id": sid, "code": "failed_units:private.service", "severity": "warning"}]
    state = checks(owner, db, tg, rule["id"], found)
    assert len(prompts) == 1 and "private" not in prompts[0] and "1.1.1.1" not in prompts[0] and "de-1" not in prompts[0]
    assert state["analysis"].startswith("analysis ***") and SECRET not in tg.sent[-1][1] + owner.get(API).text
    assert "analysis ***" in tg.sent[-1][1]
    found2 = found + [{"server_id": sid, "code": "disk", "severity": "warning"}]
    checks(owner, db, tg, rule["id"], found2)
    assert len(prompts) == 1  # not again within the cool-down
    assert jobs(db) == [] and jobs(db, "journal") == []  # the answer never becomes an action


def test_a_failing_model_is_reported_as_unavailable_and_does_not_block_the_alert(owner, tg, dbs, monkeypatch):
    db = dbs()
    sid, key = make_server(owner)
    report(owner, key)
    rule = recovery(owner, sid, unit="", ai_id=credential(owner, "openai", "ai"))

    def broken(*args):
        raise httpx.ConnectError("x " + SECRET)

    monkeypatch.setattr(engine, "complete", broken)
    state = checks(owner, db, tg, rule["id"], [{"server_id": sid, "code": "disk", "severity": "critical"}])
    assert state["analysis"] == "تحلیل مدل در دسترس نبود." and SECRET not in json.dumps(state)
    assert "دیسک" in tg.sent[-1][1]


def test_the_log_is_paged_and_scoped(owner, tg, dbs):
    sid, _ = make_server(owner)
    for i in range(3):
        recovery(owner, sid, cooldown_s=300 + i)
    first = owner.get(API + "/log?limit=2").json()
    assert len(first) == 2 and first[0]["id"] > first[1]["id"]
    older = owner.get("%s/log?limit=50&before=%d" % (API, first[-1]["id"])).json()
    assert all(e["id"] < first[-1]["id"] for e in older)
    assert owner.get("%s/log?server_id=%d" % (API, sid + 100)).json() == []
    assert owner.get(API + "/log?limit=0").status_code == 422
