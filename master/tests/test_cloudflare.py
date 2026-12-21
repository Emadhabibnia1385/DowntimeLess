"""The Cloudflare dashboard: zones and records of a stored token, guarded one-record edits, the log and its rollback;
and the credential test that tells a revoked token from a token that lacks a permission."""
import json

import pytest
from fastapi.testclient import TestClient

from app.db import connect
from cf_fake import GOOD, Z1, Z2, install, rid
from conftest import FakeTelegram, add_user, make_server

CRED = "/api/v1/credentials"
CF = "/api/v1/cloudflare"


@pytest.fixture
def cf(monkeypatch):
    return install(monkeypatch)


def token(owner, secret=GOOD, label="cf"):
    r = owner.post(CRED, json={"kind": "cloudflare", "label": label, "secret": secret})
    assert r.status_code == 201, r.text
    return r.json()["id"]


def ours(owner):
    """Two of the workspace's servers own 203.0.113.1 and 198.51.100.2."""
    db = connect()
    for name, ip in (("iran-1", "203.0.113.1"), ("nl-1", "198.51.100.2")):
        sid, _ = make_server(owner, name, "relay" if name.startswith("iran") else "exit")
        db.execute("UPDATE servers SET public_ip=? WHERE id=?", (ip, sid))
    db.close()
    return sid


def dns_rule(owner, domain="auto.example.com", record=rid(5)):
    sid = ours(owner)
    db = connect()
    db.execute("INSERT INTO automation_rules (workspace_id, server_id, kind, owner_id, config, state, created) VALUES (1,?,'dns',1,?,?,1)",
               (sid, json.dumps({"domain": domain, "fallback": "", "zone": Z1, "kind": "A"}), json.dumps({"record": record})))
    db.close()


def recs(owner, cid, **params):
    r = owner.get("%s/%d/zones/%s/records" % (CF, cid, Z1), params=params)
    assert r.status_code == 200, r.text
    return r.json()


def snap(r):
    return {k: r.get(k) for k in ("type", "name", "content", "proxied", "ttl", "priority")} | {"comment": r.get("comment", "")}


def live(cf, n):
    return next(r for z in cf.records.values() for r in z if r["id"] == rid(n))


def url(cid, n=None):
    return "%s/%d/zones/%s/records%s" % (CF, cid, Z1, "" if n is None else "/" + rid(n))


def log_rows():
    db = connect()
    try:
        return [(r["kind"], json.loads(r["detail"])) for r in db.execute("SELECT kind, detail FROM automation_log WHERE kind LIKE 'cf_%' ORDER BY id")]
    finally:
        db.close()


def all_log_text():
    db = connect()
    try:
        return " ".join(r[0] + r[1] for r in db.execute("SELECT title, detail FROM automation_log"))
    finally:
        db.close()


# ---- the credential test -------------------------------------------------------------------------------------------------

@pytest.mark.parametrize("mode,word", [
    ("good", "ok"), ("revoked", "rejected"), ("account", "permission"), ("nozones", "no_zones"), ("noedit", "permission"),
    ("nodns", "permission"), ("down", "unreachable"), ("limited", "limited"),
])
def test_the_token_test_names_the_cause_and_never_the_body(owner, cf, mode, word):
    secret = "cf-%s-token-0123456789abcdefghij0123" % mode
    cf.tokens[secret] = mode
    cid = token(owner, secret)
    r = owner.post("%s/%d/test" % (CRED, cid))
    assert r.json() == {"ok": word == "ok", "status": word} and secret not in r.text
    row = owner.get(CRED).json()[0]
    assert row["status"] == word and row["checked"] > 0


def test_a_rotated_token_starts_untested_and_the_new_one_is_used(owner, cf):
    old = "cf-revoked-token-0123456789abcdefghij01"
    cf.tokens[old] = "revoked"
    cid = token(owner, old)
    assert owner.post("%s/%d/test" % (CRED, cid)).json()["status"] == "rejected"
    r = owner.patch("%s/%d" % (CRED, cid), json={"secret": GOOD})
    assert r.status_code == 200 and r.json()["status"] == "" and r.json()["checked"] == 0 and r.json()["hint"] == GOOD[-4:]
    assert owner.get(CRED).json()[0]["status"] == ""  # a reload shows the saved, untested token
    assert owner.post("%s/%d/test" % (CRED, cid)).json()["status"] == "ok"
    renamed = owner.patch("%s/%d" % (CRED, cid), json={"label": "main"}).json()
    assert renamed["status"] == "ok" and renamed["checked"] > 0  # a rename keeps the verdict


# ---- who may use the dashboard ----------------------------------------------------------------------------------------------

def routes(cid):
    body = {"type": "A", "name": "x", "content": "192.0.2.1", "ttl": 1, "proxied": False}
    exp = {"type": "A", "name": "nl.example.com", "content": "203.0.113.1", "proxied": True}
    return [("GET", "%s/%d/zones" % (CF, cid), None), ("GET", url(cid), None), ("POST", url(cid), body),
            ("PATCH", url(cid, 1), {"expected": exp, "record": body}), ("DELETE", url(cid, 1), {"expected": exp}),
            ("GET", CF + "/log", None), ("POST", CF + "/log/1/rollback", None)]


def test_only_a_signed_in_owner_reaches_it(client, owner, cf):
    cid = token(owner)
    key = owner.post("/api/v1/keys", json={"name": "k", "scope": "full"}).json()["token"]
    add_user(tg_id=777, role="admin", name="Second")
    from ws_world import login, switch

    admin = login(client.app, FakeTelegram(), 777)
    switch(admin, 1)
    anon = TestClient(client.app)
    for method, path, body in routes(cid):
        assert anon.request(method, path, json=body).status_code == 401, path
        assert anon.request(method, path, json=body, headers={"Authorization": "Bearer " + key}).status_code in (401, 403), path
        assert admin.request(method, path, json=body).status_code == 403, path
    assert cf.calls == [] and cf.writes() == []


def test_an_ai_key_is_not_a_cloudflare_token(owner, cf):
    r = owner.post(CRED, json={"kind": "openai", "label": "ai", "model": "gpt-x", "secret": "sk-test-0123456789abcdef"})
    assert owner.get("%s/%d/zones" % (CF, r.json()["id"])).json()["code"] == "credential.wrong_kind"


# ---- reading ----------------------------------------------------------------------------------------------------------------

def test_zones_say_whether_the_token_may_edit(owner, cf):
    cid = token(owner)
    r = owner.get("%s/%d/zones" % (CF, cid))
    assert r.json() == [{"id": Z1, "name": "example.com", "status": "active", "can_edit": True},
                        {"id": Z2, "name": "example.net", "status": "active", "can_edit": True}]
    assert GOOD not in r.text


def test_records_page_search_and_type_filter(owner, cf):
    dns_rule(owner)
    cid = token(owner)
    page = recs(owner, cid, per_page=10)
    assert page["zone"] == "example.com" and page["total"] == 9 and page["total_pages"] == 1
    by = {r["id"]: r for r in page["records"]}
    assert by[rid(5)]["managed"] and not by[rid(3)]["managed"]
    assert by[rid(1)]["server_id"] is not None and by[rid(9)]["server_id"] is None
    assert by[rid(7)]["priority"] == 10 and by[rid(6)]["comment"] == "spf"
    assert not by[rid(8)]["editable"] and by[rid(6)]["editable"]
    found = recs(owner, cid, name="NL", type="A")
    assert [r["id"] for r in found["records"]] == [rid(1), rid(2)]
    assert cf.calls[-1][2] == {"page": 1, "per_page": 50, "order": "name", "direction": "asc", "name.contains": "nl", "type": "A"}
    second = recs(owner, cid, per_page=10, page=2)
    assert second["records"] == [] and second["page"] == 2


def test_bad_ids_and_types_never_reach_cloudflare(owner, cf):
    cid = token(owner)
    assert owner.get("%s/%d/zones/%s/records" % (CF, cid, "../zones")).status_code in (404, 422)
    assert owner.get("%s/%d/zones/%s/records" % (CF, cid, "Z" * 32)).json()["code"] == "cloudflare.id_invalid"
    assert owner.get(url(cid), params={"type": "BOGUS"}).status_code == 422
    assert owner.get(url(cid), params={"per_page": 5000}).status_code == 422
    assert cf.calls == []


def test_a_revoked_token_on_the_page_marks_its_card(owner, cf):
    old = "cf-revoked-token-0123456789abcdefghij01"
    cf.tokens[old] = "revoked"
    cid = token(owner, old)
    r = owner.get("%s/%d/zones" % (CF, cid))
    assert r.status_code == 409 and r.json()["code"] == "cloudflare.rejected" and old not in r.text
    assert "«ویرایش»" in r.json()["message"]
    assert owner.get(CRED).json()[0]["status"] == "rejected"
    cf.tokens[old] = "down"
    assert owner.get("%s/%d/zones" % (CF, cid)).json()["code"] == "cloudflare.unreachable"


def test_a_token_without_dns_edit_is_told_so_on_write(owner, cf):
    secret = "cf-noedit-token-0123456789abcdefghij012"
    cf.tokens[secret] = "noedit"
    cid = token(owner, secret)
    r = owner.post(url(cid), json={"type": "TXT", "name": "t", "content": "hello"})
    assert r.json()["code"] == "cloudflare.permission"
    assert owner.get(CRED).json()[0]["status"] == "permission" and log_rows() == []


# ---- creating ---------------------------------------------------------------------------------------------------------------

def test_create_records_of_each_type_and_log_them(owner, cf):
    ours(owner)
    cid = token(owner)
    for body in (
        {"type": "A", "name": "new", "content": "198.51.100.2", "ttl": 300, "proxied": True},
        {"type": "AAAA", "name": "new6.example.com.", "content": "2001:DB8:0::5", "ttl": 120},
        {"type": "CNAME", "name": "alias", "content": "NL.example.com.", "ttl": 1, "proxied": True},
        {"type": "TXT", "name": "@", "content": "google-site-verification=abc", "ttl": 1, "proxied": True},
        {"type": "MX", "name": "@", "content": "mx2.example.com", "ttl": 3600, "priority": 20},
    ):
        r = owner.post(url(cid), json=body)
        assert r.status_code == 201, (body, r.text)
    made = [c[3] for c in cf.writes()]
    assert made[0] == {"type": "A", "name": "new.example.com", "content": "198.51.100.2", "ttl": 1, "proxied": True}  # proxied: auto TTL
    assert made[1]["content"] == "2001:db8::5" and made[2]["content"] == "nl.example.com"
    assert made[3]["proxied"] is False and made[3]["name"] == "example.com"  # TXT cannot be proxied
    assert made[4]["priority"] == 20
    rows = log_rows()
    assert [k for k, _ in rows] == ["cf_create"] * 5
    kind, d = rows[0]
    assert d["before"] is None and d["after"]["name"] == "new.example.com" and d["zone"] == "example.com" and d["credential_id"] == cid
    assert GOOD not in all_log_text()


@pytest.mark.parametrize("body", [
    {"type": "A", "name": "x", "content": "2001:db8::1"},
    {"type": "AAAA", "name": "x", "content": "192.0.2.1"},
    {"type": "A", "name": "bad name", "content": "192.0.2.1"},
    {"type": "A", "name": "a..b", "content": "192.0.2.1"},
    {"type": "A", "name": "x.*.example.com", "content": "192.0.2.1"},
    {"type": "CNAME", "name": "loop", "content": "loop.example.com"},
    {"type": "CNAME", "name": "x", "content": "not a host"},
    {"type": "MX", "name": "@", "content": "mx.example.com"},
    {"type": "TXT", "name": "x", "content": "line\nbreak"},
    {"type": "TXT", "name": "x", "content": "ok", "priority": 5},
    {"type": "A", "name": "x", "content": "192.0.2.1", "ttl": 30},
])
def test_invalid_records_are_refused_before_cloudflare(owner, cf, body):
    cid = token(owner)
    r = owner.post(url(cid), json=body)
    assert r.json()["code"] == "cloudflare.record_invalid", r.text
    assert cf.writes() == []


def test_create_refuses_a_managed_name_and_names_a_duplicate(owner, cf):
    dns_rule(owner)
    cid = token(owner)
    assert owner.post(url(cid), json={"type": "A", "name": "auto", "content": "192.0.2.9"}).json()["code"] == "cloudflare.managed"
    assert owner.post(url(cid), json={"type": "A", "name": "nl", "content": "203.0.113.1", "proxied": True}).json()["code"] == "cloudflare.duplicate"
    assert owner.post(url(cid), json={"type": "A", "name": "www", "content": "192.0.2.9"}).json()["code"] == "cloudflare.conflict"
    assert [c for c in cf.writes()] and log_rows() == []


# ---- changing and deleting --------------------------------------------------------------------------------------------------

def test_update_checks_what_the_owner_saw_then_logs_before_and_after(owner, cf):
    ours(owner)
    cid = token(owner)
    before = snap(live(cf, 9))
    body = {"type": "A", "name": "stray", "content": "192.0.2.78", "ttl": 600}
    stale = owner.patch(url(cid, 9), json={"expected": {**before, "content": "192.0.2.1"}, "record": body})
    assert stale.json()["code"] == "cloudflare.stale" and cf.writes() == []
    r = owner.patch(url(cid, 9), json={"expected": before, "record": body})
    assert r.status_code == 200 and r.json()["content"] == "192.0.2.78" and r.json()["id"] == rid(9)
    assert live(cf, 9)["content"] == "192.0.2.78"
    kind, d = log_rows()[-1]
    assert kind == "cf_update" and d["before"]["content"] == "192.0.2.77" and d["after"]["content"] == "192.0.2.78"
    assert d["after"]["ttl"] == 600 and d["record_id"] == rid(9)


def test_update_and_delete_refuse_what_a_rule_manages(owner, cf):
    dns_rule(owner)
    cid = token(owner)
    exp = snap(live(cf, 5))
    body = {"type": "A", "name": "auto", "content": "192.0.2.10"}
    assert owner.patch(url(cid, 5), json={"expected": exp, "record": body}).json()["code"] == "cloudflare.managed"
    r = owner.request("DELETE", url(cid, 5), json={"expected": exp})
    assert r.json()["code"] == "cloudflare.managed"
    # renaming another record onto the managed name is refused too
    r = owner.patch(url(cid, 9), json={"expected": snap(live(cf, 9)), "record": {**body, "name": "auto"}})
    assert r.json()["code"] == "cloudflare.managed"
    assert cf.writes() == []


def test_the_last_address_of_a_name_that_reaches_our_servers_stays(owner, cf):
    ours(owner)
    cid = token(owner)
    solo = snap(live(cf, 3))  # solo.example.com -> 198.51.100.2, our foreign server, alone
    assert owner.request("DELETE", url(cid, 3), json={"expected": solo}).json()["code"] == "cloudflare.last_line"
    moved = {"type": "A", "name": "elsewhere", "content": "198.51.100.2"}
    assert owner.patch(url(cid, 3), json={"expected": solo, "record": moved}).json()["code"] == "cloudflare.last_line"
    as_txt = {"type": "TXT", "name": "solo", "content": "gone"}
    assert owner.patch(url(cid, 3), json={"expected": solo, "record": as_txt}).json()["code"] == "cloudflare.last_line"
    # a new address on the same name is fine, and so is one of two lines
    assert owner.patch(url(cid, 3), json={"expected": solo, "record": {**moved, "name": "solo", "content": "192.0.2.5"}}).status_code == 200
    assert owner.request("DELETE", url(cid, 2), json={"expected": snap(live(cf, 2))}).status_code == 204
    # a stray name (no server of ours) may lose its only line
    assert owner.request("DELETE", url(cid, 9), json={"expected": snap(live(cf, 9))}).status_code == 204
    assert [k for k, _ in log_rows()] == ["cf_update", "cf_delete", "cf_delete"]


def test_delete_compares_first_and_only_edits_the_five_types(owner, cf):
    cid = token(owner)
    assert owner.request("DELETE", url(cid, 8), json={"expected": snap(live(cf, 8))}).json()["code"] == "cloudflare.type_locked"
    gone = snap(live(cf, 9))
    cf.records[Z1] = [r for r in cf.records[Z1] if r["id"] != rid(9)]
    assert owner.request("DELETE", url(cid, 9), json={"expected": gone}).json()["code"] == "cloudflare.stale"
    assert cf.writes() == []


def test_a_cloudflare_refusal_is_a_fixed_word(owner, cf):
    cid = token(owner)
    cf.refuse_write = (400, 9005)
    r = owner.patch(url(cid, 6), json={"expected": snap(live(cf, 6)), "record": {"type": "TXT", "name": "@", "content": "v=spf1 ~all"}})
    assert r.json()["code"] == "cloudflare.refused" and GOOD not in r.text and "refused" not in r.json()["message"]
    assert log_rows() == []


# ---- the log and rollback --------------------------------------------------------------------------------------------------

def entries(owner):
    r = owner.get(CF + "/log")
    assert r.status_code == 200, r.text
    return r.json()


def test_rollback_of_a_change_puts_the_old_record_back_once(owner, cf):
    cid = token(owner)
    before = snap(live(cf, 6))
    owner.patch(url(cid, 6), json={"expected": before, "record": {"type": "TXT", "name": "@", "content": "v=spf1 ~all", "ttl": 300}})
    entry = entries(owner)[0]
    assert entry["kind"] == "cf_update" and entry["before"]["content"] == "v=spf1 -all" and not entry["rolled_back"]
    assert owner.post("%s/log/%d/rollback" % (CF, entry["id"])).status_code == 204
    assert live(cf, 6)["content"] == "v=spf1 -all" and live(cf, 6)["ttl"] == 1
    got = entries(owner)
    assert got[0]["kind"] == "cf_rollback" and got[0]["of"] == entry["id"] and got[1]["rolled_back"]
    assert owner.post("%s/log/%d/rollback" % (CF, entry["id"])).json()["code"] == "cloudflare.rolled_back"


def test_rollback_of_a_create_deletes_and_of_a_delete_recreates(owner, cf):
    cid = token(owner)
    made = owner.post(url(cid), json={"type": "TXT", "name": "t", "content": "hello"}).json()
    owner.request("DELETE", url(cid, 7), json={"expected": snap(live(cf, 7))})
    deleted, created = entries(owner)
    assert owner.post("%s/log/%d/rollback" % (CF, created["id"])).status_code == 204
    assert cf.find("t.example.com") == []
    assert owner.post("%s/log/%d/rollback" % (CF, deleted["id"])).status_code == 204
    back = cf.find("example.com", "MX")
    assert [(r["content"], r["priority"]) for r in back] == [("mail.example.com", 10)] and back[0]["id"] != rid(7)
    assert made["id"] != back[0]["id"]
    # the rollback of a rollback is a change like any other
    undo = entries(owner)[0]
    assert undo["kind"] == "cf_rollback" and undo["before"] is None and undo["after"]["content"] == "mail.example.com"
    assert owner.post("%s/log/%d/rollback" % (CF, undo["id"])).status_code == 204
    assert cf.find("example.com", "MX") == []


def test_rollback_refuses_when_the_record_moved_on_or_a_rule_took_it(owner, cf):
    cid = token(owner)
    owner.patch(url(cid, 9), json={"expected": snap(live(cf, 9)), "record": {"type": "A", "name": "stray", "content": "192.0.2.78"}})
    entry = entries(owner)[0]
    live(cf, 9)["content"] = "192.0.2.99"  # someone changed it in the Cloudflare dashboard since
    assert owner.post("%s/log/%d/rollback" % (CF, entry["id"])).json()["code"] == "cloudflare.stale"
    live(cf, 9)["content"] = "192.0.2.78"
    dns_rule(owner, domain="stray.example.com", record="")
    assert owner.post("%s/log/%d/rollback" % (CF, entry["id"])).json()["code"] == "cloudflare.managed"
    assert owner.post("%s/log/999/rollback" % CF).json()["code"] == "cloudflare.log_not_found"
    assert len(cf.writes()) == 1


def test_rollback_of_a_delete_refuses_a_twin(owner, cf):
    cid = token(owner)
    exp = snap(live(cf, 9))
    owner.request("DELETE", url(cid, 9), json={"expected": exp})
    owner.post(url(cid), json={"type": "A", "name": "stray", "content": "192.0.2.77"})
    deleted = entries(owner)[1]
    assert owner.post("%s/log/%d/rollback" % (CF, deleted["id"])).json()["code"] == "cloudflare.duplicate"


def test_writes_are_rate_limited(owner, cf, monkeypatch):
    from app.features.cloudflare import router

    monkeypatch.setattr(router, "WRITES", (2, 60))
    cid = token(owner)
    codes = [owner.post(url(cid), json={"type": "TXT", "name": "r%d" % i, "content": "x"}).status_code for i in range(3)]
    assert codes == [201, 201, 429]
