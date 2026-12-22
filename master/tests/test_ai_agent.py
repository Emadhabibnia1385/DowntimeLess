import json
import time

import pytest

from app import bot
from app.db import connect
from app.features.ai import llm, runner, service
from conftest import FakeTelegram, add_user, make_server, report
from ws_world import login, switch

KEY = "sk-ant-agent-secret-1234567890"


def credential(owner, kind="anthropic", label="claude"):
    r = owner.post("/api/v1/credentials", json={"kind": kind, "label": label, "model": "claude-opus-5-5", "secret": KEY})
    assert r.status_code == 201, r.text
    return r.json()["id"]


def settings(owner, **over):
    body = {"mode": "ask", "credential_id": None, "schedule_on": False, "interval_s": 3600, "checklist": ["issues"], "auto_apply": False,
            "auto_kinds": [], "telegram_report": True, **over}
    return owner.put("/api/v1/ai/settings", json=body)


def server(owner, name="de-1", permission="safe"):
    sid, key = make_server(owner, name)
    report(owner, key, public_ip="198.51.100.9")
    assert owner.patch("/api/v1/servers/%d" % sid, json={"permission": permission}).status_code == 200
    return sid


class Script:
    """A fake model: each step returns the next (text, calls); it records what it was sent."""

    def __init__(self, steps):
        self.steps, self.seen = list(steps), []

    def __call__(self, provider, model, key, system, msgs, tools):
        self.seen.append({"system": system, "msgs": json.loads(json.dumps(msgs, default=str)), "tools": [t["name"] for t in tools]})
        text, calls = self.steps.pop(0) if self.steps else ("done", [])
        msgs.append({"role": "assistant", "content": text})
        return text, calls


def wait(owner, cid, timeout=10):
    deadline = time.time() + timeout
    while time.time() < deadline:
        d = owner.get("/api/v1/ai/conversations/%d" % cid).json()
        if d["conversation"]["status"] != "running":
            return d
        time.sleep(0.05)
    pytest.fail("turn did not finish")


@pytest.fixture(autouse=True)
def no_network(monkeypatch):
    monkeypatch.setattr("app.features.ai.kb.refresh", lambda force=False: False)


def call(name, **args):
    return {"id": "c-" + name, "name": name, "input": args}


def test_settings_are_owner_only_and_validated(owner, tg):
    assert owner.get("/api/v1/ai/settings").json()["auto_apply"] is False  # off by default
    ai = credential(owner)
    assert settings(owner, credential_id=ai).status_code == 200
    assert settings(owner, interval_s=61).json()["code"] == "ai.invalid"
    assert settings(owner, auto_kinds=["reboot"]).json()["code"] == "ai.invalid"  # never auto
    assert settings(owner, checklist=["bogus"]).json()["code"] == "ai.invalid"
    cf = credential(owner, "cloudflare", "cf") if False else None
    gem = owner.post("/api/v1/credentials", json={"kind": "gemini", "label": "g", "model": "gemini-x", "secret": KEY}).json()["id"]
    assert settings(owner, credential_id=gem).json()["code"] == "ai.provider"
    assert cf is None
    add_user(tg_id=777, role="admin", name="Second")
    admin = login(owner.app, FakeTelegram(), 777)
    switch(admin, 1)
    assert admin.get("/api/v1/ai/settings").status_code == 200
    assert settings(admin).status_code == 403
    add_user(tg_id=778, role="viewer", name="Third")
    viewer = login(owner.app, FakeTelegram(), 778)
    switch(viewer, 1)
    assert viewer.get("/api/v1/ai/settings").status_code == 403
    key = owner.post("/api/v1/keys", json={"name": "k", "scope": "full"}).json()["token"]
    from fastapi.testclient import TestClient
    assert TestClient(owner.app).get("/api/v1/ai/settings", headers={"Authorization": "Bearer " + key}).status_code in (401, 403)


def test_chat_proposes_a_change_that_waits_for_approval(owner, monkeypatch):
    sid = server(owner)
    settings(owner, credential_id=credential(owner))
    script = Script([("", [call("list_servers")]),
                     ("", [call("propose_action", server_id=sid, kind="reboot", reason="kernel update pending", rollback="none needed")]),
                     ("یک ری‌بوت پیشنهاد شد و منتظر تأیید شماست.", [])])
    monkeypatch.setattr(llm, "step", script)
    r = owner.post("/api/v1/ai/conversations", json={"message": "سرورها رو چک کن"})
    assert r.status_code == 201, r.text
    d = wait(owner, r.json()["conversation"]["id"])
    roles = [m["role"] for m in d["messages"]]
    assert roles[0] == "user" and roles[-1] == "assistant" and "tool" in roles
    assert "de-1" in json.dumps(script.seen[1]["msgs"], ensure_ascii=False)  # list_servers result went back to the model
    [action] = d["actions"]
    assert action["status"] == "pending" and action["kind"] == "reboot" and not action["auto"]
    db = connect()
    assert db.execute("SELECT COUNT(*) FROM jobs WHERE kind='reboot'").fetchone()[0] == 0  # nothing ran
    # approve: the job is built from the stored action only
    out = owner.post("/api/v1/ai/actions/%d/decide" % action["id"], json={"approve": True}).json()
    assert out["status"] == "queued" and out["job_id"]
    assert db.execute("SELECT kind FROM jobs WHERE id=?", (out["job_id"],)).fetchone()["kind"] == "reboot"
    again = owner.post("/api/v1/ai/actions/%d/decide" % action["id"], json={"approve": True})
    assert again.json()["code"] == "ai.action_closed"
    log = db.execute("SELECT detail FROM automation_log WHERE kind='ai_action' ORDER BY id DESC LIMIT 1").fetchone()["detail"]
    assert "rollback" in log and KEY not in log
    # the job finishes: the action settles
    db.execute("UPDATE jobs SET status='ok', result='{\"rollback\": \"nothing to undo\"}', done_at=? WHERE id=?", (int(time.time()), out["job_id"]))
    service.settle(db, int(time.time()))
    assert owner.get("/api/v1/ai/actions").json()[0]["status"] == "done"


def test_reject_and_read_level_and_excluded_server(owner, monkeypatch):
    sid = server(owner, "de-1")
    ro = server(owner, "ro-1", permission="read")
    hv = server(owner, "kvm-host")
    owner.patch("/api/v1/servers/%d" % hv, json={"agent_managed": False})
    settings(owner, credential_id=credential(owner))
    script = Script([("", [call("propose_action", server_id=ro, kind="vacuum_logs", reason="disk", rollback="none"),
                           call("server_detail", server_id=hv),
                           call("propose_action", server_id=sid, kind="vacuum_logs", reason="disk full", rollback="none")]),
                     ("ok", [])])
    monkeypatch.setattr(llm, "step", script)
    cid = owner.post("/api/v1/ai/conversations", json={"message": "x"}).json()["conversation"]["id"]
    d = wait(owner, cid)
    results = script.seen[1]["msgs"]
    text = json.dumps(results, ensure_ascii=False)
    assert "permission is 'read'" in text and "excluded from the agent" in text
    assert "kvm-host" in script.seen[0]["system"]  # named as excluded
    [action] = d["actions"]
    assert action["server_id"] == sid
    out = owner.post("/api/v1/ai/actions/%d/decide" % action["id"], json={"approve": False}).json()
    assert out["status"] == "rejected" and out["job_id"] is None


def test_auto_apply_only_for_listed_kinds(owner, monkeypatch):
    sid = server(owner)
    settings(owner, credential_id=credential(owner), auto_apply=True, auto_kinds=["vacuum_logs"])
    script = Script([("", [call("propose_action", server_id=sid, kind="vacuum_logs", reason="journal 3 GB", rollback="logs cannot come back"),
                           call("propose_action", server_id=sid, kind="reboot", reason="x", rollback="y")]),
                     ("ok", [])])
    monkeypatch.setattr(llm, "step", script)
    d = wait(owner, owner.post("/api/v1/ai/conversations", json={"message": "x"}).json()["conversation"]["id"])
    by_kind = {a["kind"]: a for a in d["actions"]}
    assert by_kind["vacuum_logs"]["auto"] and by_kind["vacuum_logs"]["status"] == "queued"
    assert by_kind["reboot"]["status"] == "pending" and not by_kind["reboot"]["auto"]


def test_key_never_stored_and_provider_errors_are_words(owner, monkeypatch):
    settings(owner, credential_id=credential(owner))
    monkeypatch.setattr(llm, "step", Script([("the key is " + KEY, [])]))
    d = wait(owner, owner.post("/api/v1/ai/conversations", json={"message": "x"}).json()["conversation"]["id"])
    assert KEY not in json.dumps(d)

    def boom(*a):
        raise llm.ProviderError("rejected")

    monkeypatch.setattr(llm, "step", boom)
    d = wait(owner, owner.post("/api/v1/ai/conversations", json={"message": "y"}).json()["conversation"]["id"])
    assert d["conversation"]["status"] == "failed" and "کلید" in d["messages"][-1]["content"]


def test_needs_a_credential(owner):
    assert owner.post("/api/v1/ai/conversations", json={"message": "x"}).json()["code"] == "ai.no_credential"


def test_telegram_chat_and_approval_buttons(owner, tg, monkeypatch):
    sid = server(owner)
    settings(owner, credential_id=credential(owner))
    bot.handle(tg, {"update_id": 5, "message": {"from": {"id": 111}, "chat": {"id": 111, "type": "private"}, "text": "/start"}})
    assert tg.sent[-1][2] == [[{"text": "💬 گفت‌وگو با دستیار", "callback_data": "ai:start"}]]
    bot.handle(tg, {"update_id": 6, "message": {"from": {"id": 111}, "chat": {"id": 111, "type": "private"}, "text": "/agent"}})
    assert "دستیار آماده است" in tg.sent[-1][1]
    monkeypatch.setattr(llm, "step", Script([("", [call("propose_action", server_id=sid, kind="reboot", reason="r", rollback="b")]),
                                             ("**همه سالم**، یک ری‌بوت پیشنهاد شد.", [])]))
    bot.handle(tg, {"update_id": 7, "message": {"from": {"id": 111}, "chat": {"id": 111, "type": "private"}, "text": "چک کن"}})
    deadline = time.time() + 10
    while time.time() < deadline and not any("منتظر تأیید" in s[1] for s in tg.sent):
        time.sleep(0.05)
    answer = [s for s in tg.sent if "<b>همه سالم</b>" in s[1]]
    assert answer
    ask = [s for s in tg.sent if "منتظر تأیید" in s[1]][-1]
    data = ask[2][0][0]["callback_data"]
    assert data.startswith("aa:ok:")
    bot.handle(tg, {"update_id": 8, "callback_query": {"id": "q", "from": {"id": 999}, "data": data}})  # a stranger
    assert connect().execute("SELECT status FROM ai_actions").fetchone()["status"] == "pending"
    bot.handle(tg, {"update_id": 9, "callback_query": {"id": "q", "from": {"id": 111}, "data": data}})
    assert connect().execute("SELECT status FROM ai_actions").fetchone()["status"] == "queued"
    bot.handle(tg, {"update_id": 10, "message": {"from": {"id": 111}, "chat": {"id": 111, "type": "private"}, "text": "/stop"}})
    before = len(tg.sent)
    bot.handle(tg, {"update_id": 11, "message": {"from": {"id": 111}, "chat": {"id": 111, "type": "private"}, "text": "hello"}})
    assert all("بررسی" not in s[1] for s in tg.sent[before:])


def test_scheduled_check_reports_to_telegram(owner, tg, monkeypatch):
    sid = server(owner)
    settings(owner, credential_id=credential(owner), schedule_on=True, interval_s=1800, checklist=["offline", "tunnels"])
    db = connect()
    db.execute("UPDATE ai_settings SET next_run=0")
    script = Script([("", [call("propose_action", server_id=sid, kind="reboot", reason="r", rollback="b")]),
                     ("مشتری‌ها مشکلی ندارند.", [])])
    monkeypatch.setattr(llm, "step", script)
    owner.app.state.tg = tg
    runner.tick(owner.app)
    deadline = time.time() + 10
    while time.time() < deadline and not any("گزارش بررسی خودکار" in s[1] for s in tg.sent):
        time.sleep(0.05)
    report_msg = [s for s in tg.sent if "گزارش بررسی خودکار" in s[1]][-1]
    assert "مشتری‌ها مشکلی ندارند" in report_msg[1] and "منتظر تأیید" in report_msg[1]
    assert any(s[2] and s[2][0][0]["callback_data"].startswith("aa:ok:") for s in tg.sent)
    assert "tunnel health" in script.seen[0]["msgs"][0]["content"]
    nxt = db.execute("SELECT next_run FROM ai_settings").fetchone()["next_run"]
    assert nxt > time.time() + 1700
    reports = owner.get("/api/v1/ai/conversations?source=schedule").json()
    assert reports and reports[0]["report"] == "مشتری‌ها مشکلی ندارند."
