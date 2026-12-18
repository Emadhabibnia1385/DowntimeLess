import time

import pytest

from app import bot
from app.db import connect
from conftest import add_user, make_server, report


@pytest.fixture
def db():
    conn = connect()
    yield conn
    conn.close()


def say(tg, who, text, chat=None):
    chat = chat or who
    bot.handle(tg, {"message": {"from": {"id": who}, "chat": {"id": chat, "type": "private"}, "text": text}})
    return tg.sent[-1][1]


def approval(owner, db, sid):
    rid = owner.put("/api/v1/automation/servers/%d/recovery" % sid, json={"unit": "x.service"}).json()["id"]
    now = int(time.time())
    db.execute("INSERT INTO approvals (workspace_id, server_id, rule_id, action, args, reason, created, expires) VALUES (1,?,?,?,?,?,?,?)",
               (sid, rid, "service_restart", '{"unit": "x.service"}', "failed_units", now, now + 600))


def issue(db, sid, title, severity="warning", ws=1, closed=False):
    now = int(time.time())
    db.execute("INSERT INTO incidents (workspace_id, key, code, server_id, server_name, severity, title, evidence, opened_at, last_seen, closed_at) "
               "VALUES (?,?,?,?,?,?,?,'{}',?,?,?)", (ws, title, "disk", sid, "x", severity, title, now - 60, now, now if closed else None))


def test_the_fleet_summary_counts_servers_issues_and_waiting_approvals(owner, tg, db):
    a, key = make_server(owner, "alpha")
    b, _ = make_server(owner, "beta")
    report(owner, key)
    db.execute("UPDATE servers SET last_seen=? WHERE id=?", (int(time.time()) - 86400, b))
    issue(db, a, "disk-full", "critical")
    issue(db, a, "old", closed=True)
    approval(owner, db, a)
    text = say(tg, 111, "/status")
    assert "آنلاین 1" in text and "آفلاین 1" in text and "beta" in text
    assert "مشکل باز: 1 (بحرانی 1)" in text
    assert "/automation" in text and "منتظر تأیید" in text


def test_a_member_below_owner_does_not_see_the_approvals_line(owner, tg, db):
    add_user(tg_id=222, role="viewer", name="Viewer")
    sid, _ = make_server(owner, "alpha")
    approval(owner, db, sid)
    assert "منتظر تأیید" not in say(tg, 222, "/status")


def test_one_server_by_name_and_its_open_issues(owner, tg, db):
    a, key = make_server(owner, "alpha")
    make_server(owner, "alpine")
    report(owner, key)
    issue(db, a, "disk-full")
    text = say(tg, 111, "/status alpha")
    assert "alpha" in text and "آنلاین" in text and "disk-full" in text and "/servers/%d" % a in text
    assert "نام دقیق‌تر" in say(tg, 111, "/status alp")
    assert "پیدا نشد" in say(tg, 111, "/status nothing")
    assert "پیدا نشد" in say(tg, 111, "/status %")


def test_a_name_never_reaches_another_workspace(owner, tg, db):
    a, _ = make_server(owner, "alpha")
    db.execute("INSERT INTO workspaces (name, created_at) VALUES ('other', ?)", (int(time.time()),))
    other = db.execute("SELECT MAX(id) AS i FROM workspaces").fetchone()["i"]
    db.execute("INSERT INTO servers (workspace_id, name, role, created_at) VALUES (?, 'secret-box', 'exit', ?)", (other, int(time.time())))
    assert "پیدا نشد" in say(tg, 111, "/status secret")
    assert "secret-box" not in say(tg, 111, "/status")
