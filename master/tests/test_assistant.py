import httpx
import pytest

from app import assistant, bot, ratelimit
from conftest import FakeTelegram, add_user, make_server, report
from ws_world import login, switch

URL = "/api/v1/assistant/chat"
CREDS = "/api/v1/credentials"
KEY = "sk-assistant-secret-1234567890"


def credential(owner, kind="openai", label="ai", **over):
    body = {"kind": kind, "label": label, "model": "" if kind == "cloudflare" else "model-1", "secret": KEY, **over}
    r = owner.post(CREDS, json=body)
    assert r.status_code == 201, r.text
    return r.json()["id"]


def ask(owner, cid, **over):
    return owner.post(URL, json={"credential_id": cid, "message": "status", **over})


def test_session_and_owner_only(client, owner):
    from fastapi.testclient import TestClient

    assert TestClient(client.app).post(URL, json={"credential_id": 1, "message": "x"}).status_code == 401
    add_user(tg_id=777, role="admin", name="Second")
    admin = login(client.app, FakeTelegram(), 777)
    switch(admin, 1)
    assert admin.post(URL, json={"credential_id": 1, "message": "x"}).status_code == 403


def test_a_key_in_the_request_is_not_accepted_and_nothing_goes_out_without_a_credential(owner, monkeypatch):
    monkeypatch.setattr(assistant, "complete", lambda *args: pytest.fail("unexpected outbound call"))
    assert owner.post(URL, json={"message": "status"}).status_code == 422
    assert owner.post(URL, json={"credential_id": 99, "message": "status"}).json()["code"] == "credential.not_found"
    assert ask(owner, credential(owner, "cloudflare", "cf"), message="x").json()["code"] == "credential.wrong_kind"
    ai = credential(owner)
    assert ask(owner, ai, server_id=999).json()["code"] == "server.not_found"
    assert ask(owner, ai, message="").status_code == 422


@pytest.mark.parametrize("kind,output", [
    ("openai", {"choices": [{"message": {"content": "ok"}}]}),
    ("anthropic", {"content": [{"type": "text", "text": "ok"}]}),
    ("gemini", {"candidates": [{"content": {"parts": [{"text": "ok"}]}}]}),
])
def test_each_provider_gets_the_key_only_in_a_header(owner, monkeypatch, kind, output):
    cid = credential(owner, kind)
    seen = {}

    def post(url, **kwargs):
        seen.update(url=url, **kwargs)
        return httpx.Response(200, request=httpx.Request("POST", url), json=output)

    monkeypatch.setattr(assistant.httpx, "post", post)
    response = ask(owner, cid)
    assert response.json() == {"reply": "ok"} and response.headers["cache-control"] == "no-store"
    assert KEY not in str(seen["json"]) + seen["url"] and KEY in str(seen["headers"])
    assert seen["follow_redirects"] is False and seen["url"].startswith("https://")
    assert "model-1" in str(seen["json"]) + seen["url"]


def test_the_model_sees_numbers_and_codes_never_names_addresses_or_evidence(owner, monkeypatch):
    sid, key = make_server(owner, "private-name")
    report(owner, key, public_ip="1.1.1.1", failed_units=["secret.service"], cpu_pct=93.0)
    assert owner.put("/api/v1/automation/servers/%d/recovery" % sid, json={"unit": ""}).status_code == 200
    prompts = []
    monkeypatch.setattr(assistant, "complete", lambda provider, model, key_, prompt: prompts.append(prompt) or "reply " + key_)
    cid = credential(owner)
    r = ask(owner, cid, message="why?", server_id=sid)
    prompt = prompts[0]
    for hidden in ("private-name", "1.1.1.1", "secret.service", KEY):
        assert hidden not in prompt, hidden
    assert '"cpu_pct": 93.0' in prompt and "failed_units" in prompt and '"role": "exit"' in prompt and "why?" in prompt
    assert '"automation_rules": [{"server_id": %d, "kind": "recovery"' % sid in prompt
    assert r.json()["reply"] == "reply ***"  # a provider that echoes the key does not leak it


def test_a_failing_provider_is_one_fixed_message(owner, monkeypatch):
    cid = credential(owner)

    def broken(*args):
        raise httpx.HTTPStatusError("denied " + KEY, request=httpx.Request("POST", "https://x"),
                                    response=httpx.Response(401, request=httpx.Request("POST", "https://x"), text=KEY))

    monkeypatch.setattr(assistant, "complete", broken)
    r = ask(owner, cid)
    assert r.status_code == 502 and r.json()["code"] == "provider.unavailable" and KEY not in r.text
    monkeypatch.setattr(assistant, "complete", lambda *args: "   ")
    assert ask(owner, cid).json()["code"] == "provider.unavailable"


def test_chat_is_rate_limited(owner, monkeypatch):
    cid = credential(owner)
    monkeypatch.setattr(assistant, "complete", lambda *args: "ok")
    ratelimit._hits.clear()
    codes = [ask(owner, cid).status_code for _ in range(14)]
    assert codes[:12] == [200] * 12 and 429 in codes[12:]


def test_private_bot_commands(owner, tg):
    def say(chat, kind, command):
        bot.handle(tg, {"message": {"from": {"id": 111}, "chat": {"id": chat, "type": kind}, "text": command}})

    tg.sent.clear()
    say(-55, "group", "/status")
    say(222, "private", "/agent")
    assert not tg.sent
    say(111, "private", "/status")
    assert "آنلاین" in tg.sent[-1][1]
    say(111, "private", "/agent")
    assert "/assistant" in tg.sent[-1][1]
