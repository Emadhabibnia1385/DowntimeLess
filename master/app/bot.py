import logging
import threading
import time
from html import escape
from typing import Any, Dict

from . import invites
from .features.ai import telegram_chat as agent_chat
from .db import connect
from .features.auth import linking
from .features.auth import service as auth
from .settings import get_settings
from .telegram import Telegram
from .workspaces import default_workspace, member_role
from .features.servers.service import status_of

log = logging.getLogger("dl.bot")


def _name(frm: Dict[str, Any]) -> str:
    return (frm.get("first_name", "") + " " + frm.get("last_name", "")).strip() or frm.get("username", "")


def handle(tg: Telegram, update: Dict[str, Any]) -> None:
    db = connect()
    try:
        if "callback_query" in update:
            _callback(tg, db, update["callback_query"])
        elif "message" in update and update["message"].get("text"):
            _message(tg, db, update["message"])
    finally:
        db.close()


def notify_requests(tg: Telegram, db, reqs, tg_id: int, username: str, name: str) -> None:
    """Tell each inviter who asked to join (numeric id and name, so a username squatter is seen) and to approve in the panel."""
    who = "@%s (شناسهٔ <code>%d</code>%s)" % (escape(username or ""), tg_id, "، " + escape(name) if name else "")
    for c in reqs:
        inviter = db.execute("SELECT tg_id FROM users WHERE id=?", (c["invited_by"],)).fetchone() if c["invited_by"] else None
        if inviter and inviter["tg_id"]:
            tg.send(inviter["tg_id"], "📨 %s درخواست پیوستن به فضای کار «%s» را با نقش %s داده است.\nاگر همان کسی است که دعوت کردید، "
                    "در صفحهٔ اعضا تأیید کنید؛ وگرنه رد کنید یا دعوت را لغو کنید. تا تأیید شما هیچ دسترسی ندارد."
                    % (who, escape(c["workspace"]), c["role"]))


def _offer_invites(tg: Telegram, db, frm: Dict[str, Any], chat: int) -> None:
    """A plain /start from someone with a Telegram username that was invited: ask them, never grant anything."""
    for r in invites.offers(db, frm.get("username")):
        by = r["by_name"] or r["by_username"] or "?"
        tg.send(chat, "📨 <b>دعوت به فضای کار</b>\n«%s»، از طرف %s، با نقش %s.\n\nفقط اگر این دعوت را انتظار داشتید و دعوت‌کننده را "
                "می‌شناسید ادامه دهید. بعد از «بله» دعوت‌کننده باید تأیید کند." % (escape(r["ws_name"]), escape(by), r["role"]),
                [[{"text": "✅ بله", "callback_data": "inv:ok:%d" % r["id"]}, {"text": "❌ نه", "callback_data": "inv:no:%d" % r["id"]}]])


LINK_REFUSED = {
    "same": "ℹ️ این تلگرام از قبل به همین حساب وصل است.",
    "panel_owner": "⛔ این تلگرام حساب مالک پنل است و به حساب دیگری وصل یا در آن ادغام نمی‌شود. اگر خودتان مالک هستید، با همین "
                   "تلگرام وارد پنل شوید و در صفحهٔ حساب، نام کاربری و رمز بگذارید. اگر کسی این لینک را برایتان فرستاده، آن را نادیده بگیرید.",
}
LINK_OWN = ("⚠️ فقط اگر <b>خودتان همین الان</b> در پنل «اتصال تلگرام» را زده‌اید «بله» بزنید. اگر کسی این لینک را برایتان فرستاده، "
            "«نه» بزنید.")


def _ask_link(tg: Telegram, db, chat: int, frm: Dict[str, Any], row) -> None:
    """Confirmation 1: say in plain words what a yes does. A phished tap must not look harmless."""
    why = linking.refusal(db, row)
    if why:
        linking.deny(db, row["id"])
        return tg.send(chat, LINK_REFUSED[why])
    account = escape(linking.account_label(db, row["user_id"]))
    mine = linking.owner_label(db, frm["id"])
    if mine is None:
        text = ("🔗 <b>اتصال تلگرام به حساب پنل</b>\nحساب: <code>%s</code>\n\nبعد از اتصال، هر کس به حساب <code>%s</code> دسترسی دارد "
                "می‌تواند با این تلگرام وارد شود و هشدارها و دعوت‌های این تلگرام را بگیرد.\n\n%s\nبعد از «بله» یک کد می‌گیرید که "
                "باید در خود پنل وارد شود." % (account, account, LINK_OWN))
    else:
        text = ("⚠️ <b>ادغام دو حساب</b>\nاین تلگرام الان در پنل حساب «%s» را دارد. با ادامه، حساب «%s» در حساب <code>%s</code> ادغام و "
                "<b>حذف</b> می‌شود: همهٔ فضاهای کار، سرورها و کلیدهای API آن به <code>%s</code> می‌رسد و هر کس رمز آن حساب را "
                "داشته باشد صاحب همه‌شان می‌شود. این کار برگشت ندارد.\n\nفقط اگر هر دو حساب مال خود شماست ادامه دهید.\n%s"
                % (escape(mine), escape(mine), account, account, LINK_OWN))
    tg.send(chat, text, [[{"text": "✅ بله، خودم خواستم", "callback_data": "ln:ok:%d" % row["id"]},
                          {"text": "❌ نه", "callback_data": "ln:no:%d" % row["id"]}]])


AGE = ((86400, "روز"), (3600, "ساعت"), (60, "دقیقه"))


def _ago(seconds: float) -> str:
    for size, word in AGE:
        if seconds >= size:
            return "%d %s پیش" % (seconds // size, word)
    return "چند ثانیه پیش"


def _open_issues(db, ws: int, server_id: int = 0):
    if server_id:
        return db.execute("SELECT severity, title FROM incidents WHERE workspace_id=? AND closed_at IS NULL AND server_id=? "
                          "ORDER BY opened_at DESC", (ws, server_id)).fetchall()
    return db.execute("SELECT severity, title FROM incidents WHERE workspace_id=? AND closed_at IS NULL "
                      "ORDER BY opened_at DESC", (ws,)).fetchall()


def _fleet_status(db, ws: int, user_id: int, url: str) -> str:
    counts = {"online": 0, "offline": 0, "pending": 0}
    offline = []
    for row in db.execute("SELECT * FROM servers WHERE workspace_id=?", (ws,)):
        state = status_of(row)
        counts[state] += 1
        if state == "offline":
            offline.append(row["alias"] or row["name"])
    name = db.execute("SELECT name FROM workspaces WHERE id=?", (ws,)).fetchone()["name"]
    lines = ["<b>%s</b>" % escape(name),
             "آنلاین %d · آفلاین %d · در انتظار نصب %d" % (counts["online"], counts["offline"], counts["pending"])]
    if offline:
        lines.append("آفلاین: " + "، ".join(escape(n) for n in offline[:5]) + (" …" if len(offline) > 5 else ""))
    issues = _open_issues(db, ws)
    critical = sum(1 for i in issues if i["severity"] == "critical")
    lines.append("مشکل باز: %d (بحرانی %d)" % (len(issues), critical))
    if member_role(db, ws, user_id) == "owner":
        waiting = db.execute("SELECT COUNT(*) AS n FROM approvals WHERE workspace_id=? AND status='pending'", (ws,)).fetchone()["n"]
        if waiting:
            lines.append("منتظر تأیید شما: %d\n%s" % (waiting, escape(url + "/automation")))
    lines.append(escape(url + "/servers"))
    return "\n".join(lines)


def _server_status(db, ws: int, query: str, url: str) -> str:
    like = "%" + query.lower().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
    rows = db.execute(
        "SELECT * FROM servers WHERE workspace_id=? AND (lower(name) LIKE ? ESCAPE '\\' OR lower(alias) LIKE ? ESCAPE '\\') ORDER BY id LIMIT 4",
        (ws, like, like)).fetchall()
    if not rows:
        return "سروری با این نام پیدا نشد."
    if len(rows) > 1:
        return "چند سرور پیدا شد، نام دقیق‌تر بنویسید:\n" + "\n".join("• " + escape(r["alias"] or r["name"]) for r in rows)
    row = rows[0]
    state = {"online": "آنلاین", "offline": "آفلاین", "pending": "در انتظار نصب"}[status_of(row)]
    lines = ["<b>%s</b>\n%s" % (escape(row["alias"] or row["name"]), state)]
    if row["last_seen"]:
        lines.append("آخرین گزارش: " + _ago(time.time() - row["last_seen"]))
    issues = _open_issues(db, ws, row["id"])
    lines.append("مشکل باز: %d" % len(issues))
    lines += ["• " + escape((i["title"] or "")[:80]) for i in issues[:3]]
    lines.append(escape("%s/servers/%d" % (url, row["id"])))
    return "\n".join(lines)


def _message(tg: Telegram, db, msg: Dict[str, Any]) -> None:
    frm, chat, text = msg["from"], msg["chat"]["id"], msg["text"].strip()
    command, _, query = text.partition(" ")
    if command in ("/status", "/agent"):
        if msg["chat"].get("type") != "private" or chat != frm["id"]:
            return
        user = db.execute("SELECT id FROM users WHERE tg_id=?", (chat,)).fetchone()
        ws = default_workspace(db, user["id"]) if user else None
        if ws is None:
            return
        url = get_settings().public_url.rstrip("/")
        if command == "/agent":
            agent_chat.start(tg, db, chat, ws, user["id"])
            return
        tg.send(chat, _server_status(db, ws, query.strip(), url) if query.strip() else _fleet_status(db, ws, user["id"], url))
        return
    if command == "/stop" and msg["chat"].get("type") == "private":
        agent_chat.stop(tg, db, chat)
        return
    if not text.startswith("/") and msg["chat"].get("type") == "private" and chat == frm["id"] and agent_chat.forward(tg, db, chat, text):
        return
    arg = text.split(" ", 1)[1].strip() if text.startswith("/start ") else ""
    if text == "/start":  # only a plain start, never a login or link start: an invite is offered, not pushed
        _offer_invites(tg, db, frm, chat)
    if arg.startswith("ln_"):
        row = linking.bot_seen(db, arg[3:], frm["id"], frm.get("username"), _name(frm))
        if not row:
            tg.send(chat, "⛔ این لینک اتصال پیدا نشد، منقضی شده یا قبلاً استفاده شده است.")
        else:
            _ask_link(tg, db, chat, frm, row)
    elif arg.startswith("claim_"):
        ok = auth.claim_owner(db, arg[6:], frm["id"], _name(frm), frm.get("username"))
        tg.send(chat, "✅ شما مالک این پنل شدید. حالا از پنل وب وارد شوید." if ok else "⛔ این لینک نامعتبر است یا قبلاً استفاده شده.")
    elif arg.startswith("wl_"):
        res = auth.link_challenge(db, arg[3:], frm["id"])
        if not res:
            tg.send(chat, "⛔ درخواست ورود پیدا نشد یا منقضی شده است.")
        elif res[1] is None:
            log.info("login challenge %d refused: telegram id %d is not a member", res[0]["id"], frm["id"])
            tg.send(chat, "⛔ این حساب تلگرام در پنل ثبت نشده است.\nشناسهٔ عددی این حساب: <code>%d</code>\n\nاگر مالک پنل هستید، "
                    "احتمالاً با حساب تلگرام دیگری وارد شده‌اید؛ با همان حسابی که پنل را با آن ساختید وارد شوید، یا این شناسه را در "
                    "صفحهٔ اعضا اضافه کنید." % frm["id"])
        else:
            ch = res[0]
            log.info("login challenge %d linked to user %d", ch["id"], res[1]["id"])
            # someone added by Telegram id alone gets the name Telegram knows, for the member list and their own workspace
            db.execute("UPDATE users SET name=? WHERE id=? AND name=''", (_name(frm)[:64], res[1]["id"]))
            db.execute("UPDATE users SET tg_username=? WHERE id=? AND tg_username IS NULL", (frm.get("username"), res[1]["id"]))
            tg.send(
                chat,
                "🔐 <b>درخواست ورود به پنل</b>\nآی‌پی: <code>%s</code>\nمرورگر: %s\n\nخودتان بودید؟" % (escape(ch["ip"] or "?"), escape((ch["ua"] or "?")[:80])),
                [[{"text": "✅ بله، من بودم", "callback_data": "wl:ok:%d" % ch["id"]}, {"text": "❌ نه", "callback_data": "wl:no:%d" % ch["id"]}]],
            )
    else:
        s = get_settings()
        # the numeric id is what an owner needs to add this person as a member
        private = msg["chat"].get("type") == "private" and chat == frm["id"]
        tg.send(chat, "🛡 <b>DowntimeLess</b>\nمانیتور و مدیریت سرورهای VPN\n\nشناسهٔ عددی تلگرام شما: <code>%d</code>\n\nتوسعه‌دهنده: @%s\nGitHub: github.com/%s"
                % (frm["id"], s.dev_telegram, s.dev_github), agent_chat.buttons(db, frm["id"]) if private else None)


def _callback(tg: Telegram, db, cb: Dict[str, Any]) -> None:
    parts = cb.get("data", "").split(":")
    if len(parts) == 3 and parts[0] == "inv" and parts[2].isdigit():
        frm = cb["from"]
        if parts[1] == "ok":
            reqs = invites.request(db, None, frm["id"], frm.get("username"), _name(frm), only=int(parts[2]))
            tg.answer(cb["id"], "ثبت شد" if reqs else "منقضی شده")
            notify_requests(tg, db, reqs, frm["id"], frm.get("username") or "", _name(frm))
            label = "⏳ درخواست شما فرستاده شد؛ بعد از تأیید دعوت‌کننده وارد شوید." if reqs else "⌛ این دعوت دیگر معتبر نیست."
        else:
            tg.answer(cb["id"], "ثبت شد")
            label = "❌ دعوت را رد کردید."
        if "message" in cb:
            tg.edit(cb["message"]["chat"]["id"], cb["message"]["message_id"], label)
        return
    if (len(parts) == 3 and parts[0] == "ap" and parts[1] in ("ok", "no") and parts[2].isdigit()) or (
            len(parts) == 2 and parts[0] == "ak" and parts[1].isdigit()):
        from . import automation
        label = (automation.by_telegram(db, cb["from"]["id"], int(parts[2]), parts[1] == "ok") if parts[0] == "ap"
                 else automation.ack_by_telegram(db, cb["from"]["id"], int(parts[1])))
        tg.answer(cb["id"], label[:180])
        if "message" in cb:
            tg.edit(cb["message"]["chat"]["id"], cb["message"]["message_id"], escape(label))
        return
    if len(parts) == 3 and parts[0] == "aa" and parts[1] in ("ok", "no") and parts[2].isdigit():
        from .features.ai import service as ai_service
        label = ai_service.by_telegram(db, cb["from"]["id"], int(parts[2]), parts[1] == "ok", tg)
        tg.answer(cb["id"], label[:180])
        if "message" in cb:
            tg.edit(cb["message"]["chat"]["id"], cb["message"]["message_id"], escape(label))
        return
    if parts == ["ai", "start"] and "message" in cb:
        tg.answer(cb["id"])
        user = db.execute("SELECT id FROM users WHERE tg_id=?", (cb["from"]["id"],)).fetchone()
        ws = default_workspace(db, user["id"]) if user else None
        if ws is not None and cb["message"]["chat"]["id"] == cb["from"]["id"]:
            agent_chat.start(tg, db, cb["from"]["id"], ws, user["id"])
        return
    if len(parts) == 3 and parts[0] == "ln" and parts[2].isdigit():
        code = linking.bot_decide(db, int(parts[2]), cb["from"]["id"], parts[1] == "ok")
        tg.answer(cb["id"], "ثبت شد" if code is not None else "منقضی شده")
        if "message" in cb:
            if code is None:
                label = "⌛ این درخواست منقضی شده است."
            elif not code:
                label = "❌ اتصال رد شد."
            else:
                label = ("✅ در تلگرام تأیید شد.\n\nکد تأیید: <code>%s</code>\n\nاین کد را فقط <b>خودتان</b> در همان صفحهٔ پنل که باز کرده‌اید "
                         "وارد کنید. آن را برای هیچ‌کس نفرستید؛ مدیر یا پشتیبانی هیچ‌وقت این کد را از شما نمی‌خواهد." % code)
            tg.edit(cb["message"]["chat"]["id"], cb["message"]["message_id"], label)
        return
    if len(parts) != 3 or parts[0] != "wl" or not parts[2].isdigit():
        return tg.answer(cb["id"])
    ok = auth.decide_challenge(db, int(parts[2]), cb["from"]["id"], parts[1] == "ok")
    tg.answer(cb["id"], "ثبت شد" if ok else "منقضی شده")
    if "message" in cb:
        label = "✅ ورود تأیید شد." if ok and parts[1] == "ok" else ("❌ ورود رد شد." if ok else "⌛ این درخواست منقضی شده است.")
        tg.edit(cb["message"]["chat"]["id"], cb["message"]["message_id"], label)


def notify_admins(tg: Telegram, ws: int, text: str) -> None:
    """A private message to the owner and admins of one workspace; nobody else hears about its fleet."""
    db = connect()
    try:
        rows = db.execute(
            "SELECT u.tg_id FROM workspace_members m JOIN users u ON u.id=m.user_id "
            "WHERE m.workspace_id=? AND m.role IN ('owner','admin') AND u.tg_id IS NOT NULL ORDER BY u.id",
            (ws,),
        ).fetchall()
    finally:
        db.close()
    for r in rows:
        tg.send(r["tg_id"], text)


def poll_forever(tg: Telegram, stop: threading.Event) -> None:
    offset = 0
    while not stop.is_set():
        try:
            for u in tg.updates(offset):
                offset = u["update_id"] + 1
                try:
                    handle(tg, u)
                except Exception:
                    log.exception("update failed")
        except Exception as exc:
            log.warning("polling error: %s", exc)
            stop.wait(5)
