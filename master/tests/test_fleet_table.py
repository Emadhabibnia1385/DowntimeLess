import json
import time

from app.db import connect
from app.faformat import jalali, tehran_stamp
from app.features.telegram import fleet_table as ft

from conftest import make_server, report

API = "/api/v1/telegram"


def channel(owner, chat_id="-1001234567890", name="کانال ناوگان"):
    r = owner.post(API + "/channels", json={"name": name, "chat_id": chat_id})
    assert r.status_code == 201, r.text
    return r.json()["id"]


def path(cid, tail=""):
    return "%s/channels/%d/fleet-table%s" % (API, cid, tail)


def cells_text(rich):
    """Every string inside a rich message, flattened."""
    out = []

    def walk(v, key=None):
        if isinstance(v, str):
            if key == "text":
                out.append(v)
        elif isinstance(v, dict):
            for k, x in v.items():
                walk(x, k if k == "text" else key)
        elif isinstance(v, list):
            for x in v:
                walk(x, key)
    walk(rich)
    return out


def fleet(owner, n=3):
    ids = []
    for i in range(n):
        sid, key = make_server(owner, "srv-%d" % i, "relay" if i % 2 else "exit")
        report(owner, key, public_ip="203.0.113.%d" % (10 + i), geo={"country": "DE", "city": "Falkenstein"})
        ids.append(sid)
    return ids


def set_table(owner, cid, **over):
    body = {"enabled": True, "categories": [], "columns": list(ft.DEFAULT_COLUMNS), "every_h": 1, "edit_previous": False}
    body.update(over)
    return owner.put(path(cid), json=body)


# ---- settings -------------------------------------------------------------------------------------

def test_defaults_then_save_and_read_back(owner):
    cid = channel(owner)
    got = owner.get(path(cid)).json()
    assert got["enabled"] is False and got["every_h"] == 0 and got["categories"] == []
    assert got["columns"] == ["name", "ipv4", "ports", "role", "location", "status"] == got["default_columns"]
    assert got["available_columns"] == list(ft.COLUMNS) and got["schedules"] == [0, 1, 6, 12, 24]
    cat = owner.post("/api/v1/categories", json={"name": "آلمان"}).json()["id"]
    r = set_table(owner, cid, columns=["status", "name", "uptime"], categories=[cat, 0, cat], every_h=6, edit_previous=True)
    assert r.status_code == 200, r.text
    got = owner.get(path(cid)).json()
    # display order is the allowlist's, not the request's; duplicates go
    assert got["columns"] == ["name", "status", "uptime"] and got["categories"] == [0, cat]
    assert got["enabled"] is True and got["every_h"] == 6 and got["edit_previous"] is True and got["next_at"] == 6 * 3600


def test_unknown_and_secret_columns_are_refused_with_a_registry_error(owner):
    cid = channel(owner)
    for bad in (["password"], ["name", "token"], ["subscription_link"], ["enroll_token"], ["panel_url"], ["api_key"],
                ["agent_hash"], ["NAME"], [""]):
        r = set_table(owner, cid, columns=bad)
        assert r.status_code == 422 and r.json()["code"] == "fleet_table.column_unknown", (bad, r.text)
        assert r.json()["message"]  # Persian message from the registry
    assert set_table(owner, cid, columns=[]).json()["code"] == "fleet_table.invalid"
    for every in (2, -1, 48):
        assert set_table(owner, cid, every_h=every).json()["code"] == "fleet_table.invalid", every
    assert set_table(owner, cid, categories=[9999]).json()["code"] == "fleet_table.invalid"
    r = owner.get(path(cid, "/preview"), params={"columns": "name,password"})
    assert r.json()["code"] == "fleet_table.column_unknown"
    assert owner.get(path(cid, "/preview"), params={"categories": "x"}).json()["code"] == "fleet_table.invalid"


def test_another_workspaces_category_is_not_a_choice(owner):
    cid = channel(owner)
    db = connect()
    db.execute("INSERT INTO workspaces (name, created_at) VALUES ('other', 1)")
    other = db.execute("INSERT INTO categories (workspace_id, name, created_at) VALUES (2, 'x', 1)").lastrowid
    db.close()
    assert set_table(owner, cid, categories=[other]).json()["code"] == "fleet_table.invalid"


def test_routes_need_admin_and_a_channel_of_this_workspace(owner):
    cid = channel(owner)
    token = owner.post("/api/v1/keys", json={"name": "t", "scope": "read"}).json()["token"]
    h = {"Authorization": "Bearer " + token}
    for method, tail in (("get", ""), ("put", ""), ("get", "/preview"), ("post", "/send")):
        kwargs = {"json": {"columns": ["name"]}} if method == "put" else {}
        assert getattr(owner, method)(path(cid, tail), headers=h, **kwargs).status_code == 403
    assert owner.get(path(999)).json()["code"] == "channel.not_found"
    assert owner.post(path(999, "/send")).json()["code"] == "channel.not_found"
    owner.post("/api/v1/auth/logout")
    assert owner.get(path(cid)).status_code == 401


def test_no_column_id_can_ever_name_a_secret():
    assert ft.DENY.search("password") and ft.DENY.search("sub_link") and ft.DENY.search("enroll_token")
    assert ft.DENY.search("panel_url") and ft.DENY.search("agent_key") and ft.DENY.search("bot_token")
    assert not [c for c in ft.COLUMNS if ft.DENY.search(c)]
    assert set(ft.DEFAULT_COLUMNS) <= set(ft.COLUMNS) and len(ft.COLUMNS) <= 20


# ---- rendering ------------------------------------------------------------------------------------

def test_the_rendered_table_never_carries_a_secret_value_even_when_the_row_has_one(owner):
    fleet(owner, 2)
    secrets = {
        "enroll_hash": "SECRET-ENROLL-HASH", "agent_hash": "SECRET-AGENT-HASH",
        "last_report": json.dumps({"password": "SECRET-PASS", "token": "SECRET-TOKEN",
                                   "sub_link": "https://SECRET-SUB.example/sub/abc", "panel": "https://admin:SECRET-PW@panel"}),
    }
    db = connect()
    notes = ["vless://SECRET-UUID@host:443", "token SECRET-T", "https://x/sub/SECRET-S", "key=SECRET-K",
             "QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVo0NTY3ODk"]
    for i, sid in enumerate([r[0] for r in db.execute("SELECT id FROM servers WHERE workspace_id=1")]):
        db.execute("UPDATE servers SET note=?, ports=? WHERE id=?", (notes[i % len(notes)], "19647,abc" if i else "19647", sid))
        for k, v in secrets.items():
            db.execute("UPDATE servers SET %s=? WHERE id=?" % k, (v + str(sid) if k.endswith("hash") else v, sid))
    table = ft.build(db, 1, ft.COLUMNS, [])
    db.close()
    rendered = json.dumps(ft.rich_messages(table), ensure_ascii=False) + "".join(ft.pre_messages(table)) + json.dumps(table, ensure_ascii=False)
    for needle in ("SECRET", "admin:", "/sub/", "http", "vless", "QUJDREVG"):
        assert needle not in rendered, needle
    by_name = {r[0]: dict(zip(table["columns"], r)) for r in table["rows"]}
    assert by_name["srv-0"]["note"] == "-" and by_name["srv-0"]["ports"] == "19647" and by_name["srv-1"]["ports"] == "-"
    assert len(table["rows"]) == 2 and all(len(r) == len(ft.COLUMNS) for r in table["rows"])


def test_rich_message_follows_the_bot_api_shape(owner):
    fleet(owner, 3)
    db = connect()
    table = ft.build(db, 1, ["name", "ipv4", "status", "agent_version"], [])
    db.close()
    [msg] = ft.rich_messages(table)
    assert set(msg) == {"blocks", "is_rtl", "skip_entity_detection"} and msg["is_rtl"] is True
    kinds = [b["type"] for b in msg["blocks"]]
    assert kinds == ["heading", "paragraph", "table"]
    tbl = msg["blocks"][2]
    assert tbl["is_bordered"] and tbl["is_striped"] and tbl["is_compact"]
    head, *rows = tbl["cells"]
    assert [c["text"] for c in head] == ["نام", "IP", "وضعیت", "نسخهٔ agent"] and all(c["is_header"] for c in head)
    assert len(rows) == 3
    for row in rows:
        assert all(c["align"] in ("left", "center", "right") and c["valign"] in ("top", "middle", "bottom") for c in row)
        assert row[1]["text"] == {"type": "code", "text": row[1]["text"]["text"]}  # an IP stays monowidth and LTR
        assert row[1]["text"]["text"].startswith("203.0.113.")
        assert row[2]["text"] == "🟢 آنلاین"  # a word with the emoji, never colour alone
    para = msg["blocks"][1]["text"]
    assert "تهران" in para and "آنلاین ۳" in para and "آفلاین ۰" in para and "مجموع ۳" in para


def test_status_words_location_role_and_numbers_are_persian(owner):
    sid, key = make_server(owner, "de-1", "relay")
    report(owner, key, public_ip="198.51.100.7", geo={"country": "DE", "city": "Falkenstein"})
    make_server(owner, "waiting", "exit")
    db = connect()
    db.execute("INSERT INTO incidents (workspace_id, key, code, server_id, severity, title, opened_at) VALUES (1,'k','cpu',?,'warning','t',1)", (sid,))
    db.execute("UPDATE servers SET last_seen=? WHERE id=?", (int(time.time()) - 7200, sid))
    table = ft.build(db, 1, ft.COLUMNS, [])
    db.close()
    rows = {r[0]: dict(zip(table["columns"], r)) for r in table["rows"]}
    de = rows["de-1"]
    assert de["status"] == "🔴 آفلاین" and de["role"] == "رله ایران" and de["location"] == "🇩🇪 آلمان · Falkenstein"
    assert de["issues"] == "۱" and de["last_report"] == "۲ ساعت پیش" and de["category"] == "بدون دسته"
    assert de["ipv4"] == "198.51.100.7" and de["agent_version"] == "0.1.0" and (de["uptime"] == "-" or de["uptime"].endswith("٪"))
    assert rows["waiting"]["status"] == "⚪ در انتظار نصب" and rows["waiting"]["ipv4"] == "-"
    assert table["totals"] == {"online": 0, "offline": 1, "pending": 1, "total": 2}


def test_categories_filter_the_rows(owner):
    cat = owner.post("/api/v1/categories", json={"name": "آلمان"}).json()["id"]
    owner.post("/api/v1/servers", json={"name": "in-cat", "category_id": cat})
    owner.post("/api/v1/servers", json={"name": "loose"})
    db = connect()
    names = lambda cats: [r[0] for r in ft.build(db, 1, ["name"], cats)["rows"]]  # noqa: E731
    assert names([]) == ["in-cat", "loose"]
    assert names([cat]) == ["in-cat"]
    assert names([0]) == ["loose"]
    db.close()


def test_a_big_fleet_is_split_under_the_rich_and_plain_limits(owner):
    db = connect()
    now = int(time.time())
    for i in range(905):
        db.execute("INSERT INTO servers (workspace_id, name, public_ip, created_at) VALUES (1,?,?,?)", ("s%04d" % i, "10.0.%d.%d" % (i // 250, i % 250), now))
    table = ft.build(db, 1, ft.COLUMNS, [])
    db.close()
    rich = ft.rich_messages(table)
    assert len(rich) == 3
    for i, msg in enumerate(rich):
        blocks = len(msg["blocks"]) - 1 + len(msg["blocks"][2]["cells"])  # rows count as blocks
        assert blocks <= 500 and sum(len(s) for s in cells_text(msg)) <= 32768
        assert ("بخش %s از ۳" % "۱۲۳"[i]) in msg["blocks"][0]["text"]
    assert sum(len(m["blocks"][2]["cells"]) - 1 for m in rich) == 905
    pre = ft.pre_messages(table)
    assert len(pre) > 3 and all(len(p) <= 4096 for p in pre)
    assert sum(p.count("\n\u200f\u2068s") for p in pre) == 905


def test_the_pre_fallback_keeps_ips_ltr_and_escapes_html(owner):
    sid, key = make_server(owner, "<b>x</b>&y", "exit")
    report(owner, key, public_ip="203.0.113.5")
    db = connect()
    [text] = ft.pre_messages(ft.build(db, 1, ["name", "ipv4", "status"], []))
    db.close()
    assert "<b>x</b>&y" not in text and "&lt;b&gt;x&lt;/b&gt;&amp;y" in text
    assert "\u2066203.0.113.5\u2069" in text and text.count("<pre>") == 1
    assert all(line.startswith("\u200f") for line in text.split("<pre>")[1].split("</pre>")[0].split("\n"))


def test_tehran_time_and_jalali_date():
    assert jalali(2026, 12, 21) == (1405, 9, 30) and jalali(2026, 3, 21) == (1405, 1, 1)
    assert tehran_stamp(1797849300) == "۱۴۰۵/۰۹/۳۰ ساعت ۱۴:۰۵"  # 2026-12-21 10:35 UTC


# ---- posting --------------------------------------------------------------------------------------

def test_send_now_posts_a_rich_table_and_logs_it(owner, tg):
    fleet(owner, 2)
    cid = channel(owner)
    r = owner.post(path(cid, "/send"))
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["status"] == "ok" and body["format"] == "rich" and body["messages"] == 1 and body["servers"] == 2
    assert body["settings"]["enabled"] is False and body["settings"]["posted_at"] > 0
    [(chat, rich)] = tg.rich
    assert chat == -1001234567890 and rich["blocks"][2]["type"] == "table"
    ev = owner.get("/api/v1/reports/changes").json()
    line = next(e for e in ev["events"] if e["kind"] == "telegram_post")
    assert line["detail"]["status"] == "ok" and line["detail"]["via"] == "manual" and line["detail"]["channel_id"] == cid
    # a second press right away is refused, never a second message
    assert owner.post(path(cid, "/send")).json()["code"] == "rate.limited" and len(tg.rich) == 1


def test_an_api_without_rich_messages_gets_the_pre_table(owner, tg):
    fleet(owner, 2)
    cid = channel(owner)
    tg.rich_ok = False
    body = owner.post(path(cid, "/send")).json()
    assert body["format"] == "pre" and body["status"] == "ok"
    assert tg.rich == [] and len(tg.html) == 1 and "<pre>" in tg.html[0][1]


def test_send_errors_use_the_registry(owner, tg):
    cid = channel(owner)
    tg.refuse = True
    r = owner.post(path(cid, "/send"))
    assert r.status_code == 502 and r.json()["code"] == "telegram.send_failed"
    assert owner.get(path(cid)).json()["last_error"] == "send_failed"
    owner.app.state.tg = None
    db = connect()
    db.execute("UPDATE channel_fleet_tables SET last_try_at=0 WHERE workspace_id=1")
    db.close()
    assert owner.post(path(cid, "/send")).json()["code"] == "bot.not_configured"


def test_edit_previous_edits_and_falls_back_to_a_new_post(owner, tg):
    fleet(owner, 2)
    cid = channel(owner)
    set_table(owner, cid, edit_previous=True)
    db = connect()
    ch = db.execute("SELECT * FROM telegram_channels WHERE id=?", (cid,)).fetchone()
    first = ft.post(db, tg, 1, ch, "schedule")
    assert first["status"] == "ok" and not first["edited"] and len(tg.rich) == 1
    second = ft.post(db, tg, 1, ch, "schedule")
    assert second["edited"] and len(tg.rich) == 1 and tg.edits[-1][1] == 101
    tg.edit_ok = False  # the old message was deleted in the channel
    third = ft.post(db, tg, 1, ch, "schedule")
    assert not third["edited"] and len(tg.rich) == 2
    assert json.loads(db.execute("SELECT message_ids FROM channel_fleet_tables WHERE channel_id=?", (cid,)).fetchone()[0]) == [102]
    db.close()


def test_the_scheduler_posts_when_due_and_a_failure_retries_later_without_spam(owner, tg):
    fleet(owner, 1)
    cid = channel(owner)
    quiet = channel(owner, "-1009999999999", "خاموش")
    set_table(owner, cid, every_h=1)
    set_table(owner, quiet, enabled=False, every_h=1)
    now = int(time.time())
    assert ft.post_due(tg, now) == 1 and len(tg.rich) == 1
    assert ft.post_due(tg, now + 600) == 0  # not due again for an hour
    tg.refuse = True
    assert ft.post_due(tg, now + 3600) == 1 and len(tg.rich) == 1
    assert ft.post_due(tg, now + 3660) == 0  # next tick: still waiting out the retry gap
    assert ft.post_due(tg, now + 3600 + ft.RETRY_S) == 1
    db = connect()
    fails = [r for r in db.execute("SELECT detail FROM events WHERE workspace_id=1 AND kind='telegram_post'")
             if json.loads(r[0])["status"] == "error"]
    db.close()
    assert len(fails) == 1  # one line per failure streak
    tg.refuse = False
    assert ft.post_due(tg, now + 3600 + 2 * ft.RETRY_S) == 1 and len(tg.rich) == 2
    assert owner.get(path(cid)).json()["last_error"] == ""


def test_a_partial_split_post_is_not_reposted(owner, tg):
    db = connect()
    now = int(time.time())
    for i in range(450):
        db.execute("INSERT INTO servers (workspace_id, name, created_at) VALUES (1,?,?)", ("s%03d" % i, now))
    db.close()
    cid = channel(owner)
    set_table(owner, cid, every_h=1)
    tg.fail_after = 1
    assert ft.post_due(tg, now) == 1
    assert len(tg.rich) == 1 and tg.html == []  # no fallback after a part went out
    assert owner.get(path(cid)).json()["last_error"] == "partial"
    assert ft.post_due(tg, now + 120) == 0


def test_deleting_the_channel_drops_its_table(owner):
    cid = channel(owner)
    set_table(owner, cid)
    assert owner.delete(API + "/channels/%d" % cid).status_code == 204
    db = connect()
    assert db.execute("SELECT COUNT(*) FROM channel_fleet_tables WHERE workspace_id=1").fetchone()[0] == 0
    db.close()


def test_preview_matches_what_would_be_sent(owner):
    fleet(owner, 2)
    cid = channel(owner)
    r = owner.get(path(cid, "/preview"), params={"columns": "status,name"})
    assert r.status_code == 200, r.text
    p = r.json()
    assert p["columns"] == ["name", "status"] and p["headers"] == ["نام", "وضعیت"] and p["messages"] == 1
    assert p["rows"] == [["srv-0", "🟢 آنلاین"], ["srv-1", "🟢 آنلاین"]] and p["totals"]["online"] == 2
    assert owner.get(path(cid, "/preview")).json()["columns"] == list(ft.DEFAULT_COLUMNS)


# ---- server ports and note ------------------------------------------------------------------------

def test_ports_and_note_are_validated_saved_logged_and_shown(owner):
    r = owner.post("/api/v1/servers", json={"name": "de-1", "ports": "19444, 19447 19444", "note": "  لوکیشن   آلمان "})
    assert r.status_code == 201, r.text
    srv = r.json()["server"]
    assert srv["ports"] == "19444,19447" and srv["note"] == "لوکیشن آلمان"
    sid = srv["id"]
    for bad in ("0", "65536", "abc", "19647;rm", ",".join(str(1000 + i) for i in range(11))):
        r = owner.patch("/api/v1/servers/%d" % sid, json={"ports": bad})
        assert r.status_code == 422 and r.json()["code"] == "server.ports_invalid", bad
    for secret in ("vless://abc@1.2.3.4:443?x=y", "password: hunter2", "my token is x", "key=abc", "https://x.y/sub/abc",
                   "trojan://p@h:443", "hy2://pass@host", "QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVo0NTY3ODk="):
        r = owner.patch("/api/v1/servers/%d" % sid, json={"note": secret})
        assert r.status_code == 422 and r.json()["code"] == "server.note_secret", secret
        assert r.json()["message"] == "توضیحات نباید رمز، کلید یا لینک اشتراک داشته باشد."
    assert owner.post("/api/v1/servers", json={"name": "x", "note": "ss://abc"}).json()["code"] == "server.note_secret"
    r = owner.patch("/api/v1/servers/%d" % sid, json={"ports": "19647", "note": "تانل آلمان"})
    assert r.json()["ports"] == "19647" and r.json()["note"] == "تانل آلمان"
    assert owner.patch("/api/v1/servers/%d" % sid, json={"alias": "y"}).json()["ports"] == "19647"  # left out: kept
    assert owner.patch("/api/v1/servers/%d" % sid, json={"ports": ""}).json()["ports"] == ""
    logged = [e for e in owner.get("/api/v1/reports/changes").json()["events"] if e["kind"] == "server_edited"]
    assert {e["detail"]["field"] for e in logged} == {"ports", "note"}
    owner.patch("/api/v1/servers/%d" % sid, json={"ports": "19647"})
    db = connect()
    row = dict(zip(*(lambda t: (t["columns"], t["rows"][0]))(ft.build(db, 1, ["name", "ports", "note"], []))))
    db.close()
    assert row == {"name": "y", "ports": "19647", "note": "تانل آلمان"}
