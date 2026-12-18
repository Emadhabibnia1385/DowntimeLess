import httpx
import pytest

from app import assistant, failover
from app.db import connect
from conftest import add_user

URL = "/api/v1/credentials"
SECRET = "sk-test-0123456789abcdef"
BODY = {"kind": "openai", "label": "main", "model": "gpt-test", "secret": SECRET}


def make(owner, **over):
    r = owner.post(URL, json={**BODY, **over})
    assert r.status_code == 201, r.text
    return r.json()


def test_session_and_owner_only(client, owner):
    from fastapi.testclient import TestClient

    assert TestClient(client.app).post(URL, json=BODY).status_code == 401
    key = owner.post("/api/v1/keys", json={"name": "k", "scope": "read"}).json()["token"]
    from fastapi.testclient import TestClient

    api = TestClient(owner.app)
    assert api.get(URL, headers={"Authorization": "Bearer " + key}).status_code in (401, 403)
    assert api.post(URL, json=BODY, headers={"Authorization": "Bearer " + key}).status_code in (401, 403)


def test_secret_is_masked_everywhere_and_sealed_at_rest(owner, tmp_path):
    made = make(owner)
    assert made["hint"] == "cdef" and "secret" not in made
    assert SECRET not in owner.get(URL).text and SECRET not in str(made)
    db = connect()
    blob = db.execute("SELECT secret FROM credentials WHERE id=?", (made["id"],)).fetchone()[0]
    db.close()
    assert SECRET.encode() not in blob and blob
    for path in tmp_path.rglob("*"):
        if path.is_file() and path.name != "automation.key":
            try:
                assert SECRET.encode() not in path.read_bytes(), path
            except PermissionError:
                pass


@pytest.mark.parametrize("over", [
    {"secret": "short"}, {"secret": "has a space inside"}, {"secret": "dl_panel_token_value"}, {"secret": "x" * 513},
    {"label": "   "}, {"model": "../etc"}, {"model": ""},
])
def test_invalid_input_is_refused(owner, over):
    r = owner.post(URL, json={**BODY, **over})
    assert r.status_code in (422, 400), r.text
    assert owner.get(URL).json() == []


def test_cloudflare_takes_no_model_and_labels_are_unique(owner):
    assert owner.post(URL, json={"kind": "cloudflare", "label": "cf", "model": "x", "secret": SECRET}).status_code == 422
    make(owner, kind="cloudflare", label="cf", model="")
    assert owner.post(URL, json={"kind": "cloudflare", "label": "cf", "secret": SECRET}).json()["code"] == "credential.exists"


def test_limit(owner, monkeypatch):
    from app.features.credentials import service

    monkeypatch.setattr(service, "LIMIT", 2)
    make(owner, label="a")
    make(owner, label="b")
    assert owner.post(URL, json={**BODY, "label": "c"}).json()["code"] == "credential.limit"


def test_rotation_keeps_the_id_and_replaces_the_secret(owner, monkeypatch):
    made = make(owner)
    seen = []
    monkeypatch.setattr(assistant, "complete", lambda provider, model, key, prompt: seen.append(key) or "ok")
    new = "sk-rotated-9876543210zyx"
    r = owner.patch("%s/%d" % (URL, made["id"]), json={"secret": new})
    assert r.status_code == 200 and r.json()["id"] == made["id"] and r.json()["hint"] == "0zyx"[-4:] and new not in r.text
    assert owner.post("%s/%d/test" % (URL, made["id"])).json() == {"ok": True, "status": "ok"}
    assert seen == [new]
    assert owner.patch("%s/%d" % (URL, made["id"]), json={"label": "renamed"}).json()["label"] == "renamed"
    assert owner.post("%s/%d/test" % (URL, made["id"])).status_code == 200 and seen[-1] == new  # a rename does not touch the secret


@pytest.mark.parametrize("status,word", [(401, "rejected"), (403, "rejected"), (404, "model"), (429, "limited"), (500, "failed")])
def test_the_test_button_names_the_cause_without_echoing_the_provider(owner, monkeypatch, status, word):
    made = make(owner)

    def refuse(provider, model, key, prompt):
        request = httpx.Request("POST", "https://x.test")
        raise httpx.HTTPStatusError("body mentions " + key, request=request, response=httpx.Response(status, request=request, text=key))

    monkeypatch.setattr(assistant, "complete", refuse)
    r = owner.post("%s/%d/test" % (URL, made["id"]))
    assert r.json() == {"ok": False, "status": word} and SECRET not in r.text
    assert owner.get(URL).json()[0]["status"] == word


def test_unreachable_provider(owner, monkeypatch):
    made = make(owner)

    def down(*args):
        raise httpx.ConnectError("no route")

    monkeypatch.setattr(assistant, "complete", down)
    assert owner.post("%s/%d/test" % (URL, made["id"])).json()["status"] == "unreachable"


def test_delete_is_blocked_while_a_rule_uses_it(owner):
    from conftest import make_server

    made = make(owner, kind="anthropic", model="claude-test")
    sid, _ = make_server(owner)
    r = owner.put("/api/v1/automation/servers/%d/recovery" % sid, json={"unit": "", "ai_id": made["id"]})
    assert r.status_code == 200, r.text
    assert owner.get(URL).json()[0]["in_use"] == 1
    assert owner.delete("%s/%d" % (URL, made["id"])).json()["code"] == "credential.in_use"
    assert owner.delete("/api/v1/automation/rules/%d" % r.json()["id"]).status_code == 204
    assert owner.delete("%s/%d" % (URL, made["id"])).status_code == 204
    assert owner.get(URL).json() == []


def test_zones_need_a_cloudflare_credential_and_never_show_the_token(owner, monkeypatch):
    ai = make(owner)
    cf = make(owner, kind="cloudflare", label="cf", model="")
    monkeypatch.setattr(failover, "zones", lambda token: [{"id": "a" * 32, "name": "example.com"}] if token == SECRET else [])
    assert owner.get("%s/%d/zones" % (URL, ai["id"])).json()["code"] == "credential.wrong_kind"
    r = owner.get("%s/%d/zones" % (URL, cf["id"]))
    assert r.json() == [{"id": "a" * 32, "name": "example.com"}] and SECRET not in r.text
    monkeypatch.setattr(failover, "zones", lambda token: (_ for _ in ()).throw(failover.CloudError("bad")))
    assert owner.get("%s/%d/zones" % (URL, cf["id"])).json()["code"] == "cloud.unavailable"


def test_an_admin_cannot_touch_the_owners_keys(client, owner):
    add_user(tg_id=777, role="admin", name="Second")
    made = make(owner)
    from conftest import FakeTelegram
    from ws_world import login, switch

    admin = login(client.app, FakeTelegram(), 777)
    assert switch(admin, 1)["role"] == "admin"
    assert admin.get(URL).status_code == 403
    assert admin.delete("%s/%d" % (URL, made["id"])).status_code == 403
    assert admin.post("%s/%d/test" % (URL, made["id"])).status_code == 403
