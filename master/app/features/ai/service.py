"""Settings, proposed actions and their decisions. A change runs only with a person's approval or the owner's auto list."""
import html
import json
import logging
import sqlite3
import time
from typing import Any, Dict, List, Optional

from ... import audit
from ...deps import Actor
from ...errors import DLError
from ...workspaces import member_role
from ..reports import events as changelog
from ..servers.router import create_job
from ..servers.schemas import JobCreate
from .operate import RUN_KINDS
from .tools import ACTION_KINDS, AUTO_OK, CONFIG_KINDS

log = logging.getLogger("dl.ai")
MODES = ("ask", "order", "auto")
RUN_STALE_S = 3600
ACTION_TTL_S = 24 * 3600
INTERVALS = (1800, 3600, 7200, 14400, 21600, 43200, 86400)
CHECKLIST = ("offline", "issues", "tunnels", "relay_paths", "resources", "agents", "dns", "changes", "quality", "routes")
DEFAULT_CHECKLIST = ["offline", "issues", "tunnels", "relay_paths"]
KIND_FA = {
    "service_restart": "ری‌استارت سرویس", "tunnel_restart": "ری‌استارت تانل", "nft_reload": "بارگذاری دوباره قانون‌های DNAT",
    "sysctl_apply": "اعمال دوباره sysctl", "ipset_sync": "همگام‌سازی ipset", "vacuum_logs": "پاک‌سازی لاگ‌های قدیمی",
    "apt_upgrade_safe": "به‌روزرسانی امن بسته‌ها", "reboot": "ری‌بوت سرور", "dns_failover_group": "گروه جایگزینی DNS",
    "server_change": "تغییر روی سرور", "dns_change": "تغییر رکورد DNS",
}


def settings(db: sqlite3.Connection, ws: int) -> Dict[str, Any]:
    row = db.execute("SELECT * FROM ai_settings WHERE workspace_id=?", (ws,)).fetchone()
    if not row:
        return {"credential_id": None, "schedule_on": False, "interval_s": 3600, "checklist": list(DEFAULT_CHECKLIST),
                "auto_apply": False, "auto_kinds": [], "telegram_report": True, "updated_by": None, "updated": 0, "next_run": 0, "mode": "order"}
    return {"credential_id": row["credential_id"], "schedule_on": bool(row["schedule_on"]), "interval_s": row["interval_s"],
            "checklist": json.loads(row["checklist"]), "auto_apply": bool(row["auto_apply"]),
            "auto_kinds": json.loads(row["auto_kinds"]), "telegram_report": bool(row["telegram_report"]),
            "updated_by": row["updated_by"], "updated": row["updated"], "next_run": row["next_run"], "mode": row["mode"]}


def save_settings(db: sqlite3.Connection, ws: int, user_id: int, body: Dict[str, Any]) -> Dict[str, Any]:
    if body["interval_s"] not in INTERVALS or body.get("mode", "order") not in MODES:
        raise DLError("ai.invalid")
    if any(c not in CHECKLIST for c in body["checklist"]) or any(k not in AUTO_OK for k in body["auto_kinds"]):
        raise DLError("ai.invalid")
    cid = body.get("credential_id")
    if cid is not None:
        cred = db.execute("SELECT kind FROM credentials WHERE id=? AND workspace_id=?", (cid, ws)).fetchone()
        if not cred:
            raise DLError("credential.not_found")
        if cred["kind"] not in ("anthropic", "openai"):
            raise DLError("ai.provider")
    before = settings(db, ws)
    now = int(time.time())
    next_run = before["next_run"]
    if body["schedule_on"] and (not before["schedule_on"] or before["interval_s"] != body["interval_s"]):
        next_run = now + 60  # first run a minute after switching on
    db.execute(
        "INSERT INTO ai_settings (workspace_id, credential_id, schedule_on, interval_s, checklist, auto_apply, auto_kinds, telegram_report, "
        "updated_by, updated, next_run, mode) VALUES (?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(workspace_id) DO UPDATE SET "
        "credential_id=excluded.credential_id, schedule_on=excluded.schedule_on, interval_s=excluded.interval_s, checklist=excluded.checklist, "
        "auto_apply=excluded.auto_apply, auto_kinds=excluded.auto_kinds, telegram_report=excluded.telegram_report, "
        "updated_by=excluded.updated_by, updated=excluded.updated, next_run=excluded.next_run, mode=excluded.mode",
        (ws, cid, int(body["schedule_on"]), body["interval_s"], json.dumps(sorted(set(body["checklist"]))), int(body["auto_apply"]),
         json.dumps(sorted(set(body["auto_kinds"]))), int(body["telegram_report"]), user_id, now, next_run,
         body.get("mode") or before["mode"]))
    if before["mode"] != (body.get("mode") or before["mode"]):
        audit.record(db, ws, "ai_settings", "assistant mode: %s" % body["mode"], detail={"user_id": user_id})
    if before["auto_apply"] != body["auto_apply"] or sorted(before["auto_kinds"]) != sorted(body["auto_kinds"]):
        audit.record(db, ws, "ai_settings", "auto-apply %s: %s" % ("on" if body["auto_apply"] else "off", ", ".join(body["auto_kinds"]) or "-"),
                     detail={"user_id": user_id})
    return settings(db, ws)


def action_out(row: sqlite3.Row, names: Dict[int, str]) -> Dict[str, Any]:
    return {"id": row["id"], "conversation_id": row["conversation_id"], "server_id": row["server_id"],
            "server_name": names.get(row["server_id"] or 0, ""), "kind": row["kind"], "args": json.loads(row["args"]),
            "reason": row["reason"], "rollback": row["rollback"], "status": row["status"], "auto": bool(row["auto"]),
            "job_id": row["job_id"], "result": row["result"], "created": row["created"], "expires": row["expires"],
            "decided_by": row["decided_by"], "decided_at": row["decided_at"]}


def server_names(db: sqlite3.Connection, ws: int) -> Dict[int, str]:
    return {r["id"]: r["alias"] or r["name"] for r in db.execute("SELECT id, name, alias FROM servers WHERE workspace_id=?", (ws,))}


def _run(db: sqlite3.Connection, ws: int, action: sqlite3.Row, actor: Actor) -> None:
    """Queue the job built from the stored action only, as `actor`; the usual job rules (level, unit, one at a time) apply."""
    if action["kind"] in CONFIG_KINDS:
        _apply_config(db, ws, action, actor)
        return
    try:
        job = create_job(action["server_id"], JobCreate(kind=action["kind"], args=json.loads(action["args"])), actor, ws, db)
    except DLError as exc:
        db.execute("UPDATE ai_actions SET status='failed', result=? WHERE id=? AND workspace_id=?", (exc.code, action["id"], ws))
        audit.record(db, ws, "ai_action", "action %d refused: %s" % (action["id"], exc.code), server_id=action["server_id"],
                     detail={"action_id": action["id"], "kind": action["kind"]})
        return
    db.execute("UPDATE ai_actions SET status='queued', job_id=? WHERE id=? AND workspace_id=?", (job["id"], action["id"], ws))
    audit.record(db, ws, "ai_action", "%s queued (%s)" % (action["kind"], "auto" if action["auto"] else "approved"),
                 server_id=action["server_id"], detail={"action_id": action["id"], "job_id": job["id"], "args": json.loads(action["args"]),
                                                        "reason": action["reason"], "rollback": action["rollback"],
                                                        "by": actor.user_id, "auto": bool(action["auto"])})


def _apply_config(db: sqlite3.Connection, ws: int, action: sqlite3.Row, actor: Actor) -> None:
    """A panel setting the model proposed (a DNS failover group), saved through the same checks as the owner's own form."""
    from ..failover_groups import service as groups
    try:
        group = groups.save_group(db, ws, actor, json.loads(action["args"]))
    except DLError as exc:
        db.execute("UPDATE ai_actions SET status='failed', result=? WHERE id=? AND workspace_id=?", (exc.code, action["id"], ws))
        audit.record(db, ws, "ai_action", "action %d refused: %s" % (action["id"], exc.code), server_id=action["server_id"],
                     detail={"action_id": action["id"], "kind": action["kind"]})
        return
    gid = group.get("id") if isinstance(group, dict) else None
    db.execute("UPDATE ai_actions SET status='done', result=? WHERE id=? AND workspace_id=?",
               ("failover group #%s saved" % gid, action["id"], ws))
    audit.record(db, ws, "ai_action", "dns_failover_group saved (approved)", server_id=action["server_id"],
                 detail={"action_id": action["id"], "group_id": gid, "args": json.loads(action["args"]), "by": actor.user_id})


def ordered(mode: str, source: str, role: str) -> bool:
    """May a change run without a click? In a chat the owner's own order is the yes; a scheduled check needs the auto mode."""
    return mode == "auto" if source == "schedule" else mode in ("order", "auto") and role == "owner"


def propose(db: sqlite3.Connection, ws: int, conversation_id: int, actor: Actor, p: Dict[str, Any], source: str = "schedule") -> Dict[str, Any]:
    """Store a proposal; run it at once when the owner's mode or auto list allows it, and nothing in it needs a click."""
    s = settings(db, ws)
    server = p["server"] or {"id": None}
    if p["kind"] not in ACTION_KINDS + CONFIG_KINDS + RUN_KINDS:
        raise DLError("job.kind_unknown")
    if db.execute("SELECT 1 FROM ai_actions WHERE workspace_id=? AND server_id IS ? AND kind=? AND args=? AND status IN ('pending','queued')",
                  (ws, server["id"], p["kind"], json.dumps(p["args"]))).fetchone():
        return {"status": "duplicate"}
    auto = ((s["auto_apply"] and p["kind"] in s["auto_kinds"] and p["kind"] in AUTO_OK)
            or (ordered(s["mode"], source, actor.role) and not p.get("click") and p["kind"] != "reboot"))
    now = int(time.time())
    aid = db.execute(
        "INSERT INTO ai_actions (workspace_id, conversation_id, server_id, kind, args, reason, rollback, auto, created, expires) "
        "VALUES (?,?,?,?,?,?,?,?,?,?)",
        (ws, conversation_id, server["id"], p["kind"], json.dumps(p["args"]), p["reason"], p["rollback"], int(auto), now, now + ACTION_TTL_S),
    ).lastrowid
    audit.record(db, ws, "ai_action", "proposed %s" % p["kind"], server_id=server["id"],
                 detail={"action_id": aid, "args": p["args"], "reason": p["reason"], "rollback": p["rollback"]})
    row = db.execute("SELECT * FROM ai_actions WHERE id=? AND workspace_id=?", (aid, ws)).fetchone()
    if auto and p["kind"] in RUN_KINDS:
        db.execute("UPDATE ai_actions SET status='queued' WHERE id=? AND workspace_id=?", (aid, ws))
        return {"status": "run", "id": aid, "auto": True}
    if auto:
        owner = s["updated_by"] or actor.user_id
        _run(db, ws, row, Actor(owner, "owner", "agent", ws))
        row = db.execute("SELECT * FROM ai_actions WHERE id=? AND workspace_id=?", (aid, ws)).fetchone()
    return {"status": row["status"], "id": aid, "auto": auto}


def decide(db: sqlite3.Connection, ws: int, aid: int, user_id: int, approve: bool, tg=None) -> sqlite3.Row:
    """Idempotent: only a pending, unexpired action changes, once."""
    role = member_role(db, ws, user_id)
    if role not in ("owner", "admin"):
        raise DLError("auth.forbidden")
    row = db.execute("SELECT * FROM ai_actions WHERE id=? AND workspace_id=?", (aid, ws)).fetchone()
    if not row:
        raise DLError("ai.action_not_found")
    if row["kind"] in RUN_KINDS and approve and role != "owner":
        raise DLError("auth.forbidden")  # root commands and DNS are the owner's alone
    now = int(time.time())
    changed = db.execute(
        "UPDATE ai_actions SET status=?, decided_by=?, decided_at=? WHERE id=? AND workspace_id=? AND status='pending' AND expires>?",
        ("queued" if approve else "rejected", user_id, now, aid, ws, now)).rowcount
    if not changed:
        raise DLError("ai.action_closed")
    if approve and row["kind"] in RUN_KINDS:
        from . import runner
        runner.run_approved(ws, aid, user_id, tg)
    elif approve:
        _run(db, ws, row, Actor(user_id, role, "session", ws))
    else:
        audit.record(db, ws, "ai_action", "rejected %s" % row["kind"], server_id=row["server_id"], detail={"action_id": aid, "by": user_id})
    return db.execute("SELECT * FROM ai_actions WHERE id=? AND workspace_id=?", (aid, ws)).fetchone()


def by_telegram(db: sqlite3.Connection, tg_id: int, aid: int, approve: bool, tg=None) -> str:
    row = db.execute("SELECT workspace_id FROM ai_actions WHERE id=?", (aid,)).fetchone()  # ws: caller_row - membership checked in decide
    user = db.execute("SELECT id FROM users WHERE tg_id=?", (tg_id,)).fetchone()
    if not row or not user:
        return "پیدا نشد."
    try:
        out = decide(db, row["workspace_id"], aid, user["id"], approve, tg)
    except DLError as exc:
        return {"auth.forbidden": "اجازهٔ این کار را ندارید.", "ai.action_closed": "این پیشنهاد قبلاً بسته شده یا منقضی شده است."}.get(
            exc.code, "انجام نشد.")
    if not approve:
        return "❌ رد شد."
    return "✅ تأیید شد و در صف اجرا رفت." if out["status"] == "queued" else "⛔ اجرا نشد: " + out["result"]


def settle(db: sqlite3.Connection, now: int) -> List[sqlite3.Row]:
    """Queued actions whose job has finished get its outcome; pending ones past their time expire. Returns the ones just settled."""
    db.execute("UPDATE ai_actions SET status='expired' WHERE status='pending' AND expires<=?", (now,))  # ws: retention - by age, every workspace alike
    db.execute("UPDATE ai_actions SET status='failed', result='interrupted: the panel restarted while it ran; the server undoes it by itself if it had a rollback' "  # ws: retention - by age, every workspace alike
               "WHERE status='queued' AND job_id IS NULL AND kind IN (?,?) AND MAX(created, COALESCE(decided_at, 0))<?", (*RUN_KINDS, now - RUN_STALE_S))
    done = []
    for a in db.execute("SELECT * FROM ai_actions WHERE status='queued' AND job_id IS NOT NULL").fetchall():  # ws: retention - every workspace's queue
        j = db.execute("SELECT status, result, error FROM jobs WHERE id=?", (a["job_id"],)).fetchone()  # ws: caller_row - the action's own job
        if j is None or j["status"] in ("queued", "sent"):
            continue
        try:
            res = json.loads(j["result"]) if j["result"] else {}
        except ValueError:
            res = {}
        note = (res.get("rollback") if isinstance(res, dict) else None) or ""
        summary = (j["error"] or "")[:300] if j["status"] != "ok" else json.dumps(res, ensure_ascii=False)[:600]
        status = "done" if j["status"] == "ok" else "failed"
        db.execute("UPDATE ai_actions SET status=?, result=?, rollback=CASE WHEN ?<>'' THEN rollback || char(10) || ? ELSE rollback END "
                   "WHERE id=? AND workspace_id=?", (status, summary, note, note, a["id"], a["workspace_id"]))
        audit.record(db, a["workspace_id"], "ai_action", "%s %s" % (a["kind"], status), server_id=a["server_id"],
                     detail={"action_id": a["id"], "job_id": a["job_id"], "rollback": a["rollback"] + ("\n" + note if note else "")})
        done.append(db.execute("SELECT * FROM ai_actions WHERE id=?", (a["id"],)).fetchone())  # ws: caller_row - the row just read
    return done


def describe(row: sqlite3.Row, names: Dict[int, str]) -> str:
    args = json.loads(row["args"])
    if row["kind"] in RUN_KINDS:
        what = args["command"] if row["kind"] == "server_change" else json.dumps(args.get("record") or args.get("expected") or {}, ensure_ascii=False)
        return "<b>%s</b>%s\nدلیل: %s\n<pre>%s</pre>%s" % (
            html.escape(args.get("title") or KIND_FA[row["kind"]]),
            " روی «%s»" % html.escape(names.get(row["server_id"], "?")) if row["server_id"] else "", html.escape(row["reason"][:400]),
            html.escape(what[:1500]), "" if row["rollback"] else "\n⚠️ این تغییر راه بازگشت خودکار ندارد.")
    unit = (" <code>%s</code>" % html.escape(args["unit"])) if args.get("unit") else ""
    return "<b>%s</b>%s روی «%s»\nدلیل: %s\nبازگشت: %s" % (
        KIND_FA.get(row["kind"], row["kind"]), unit, html.escape(names.get(row["server_id"] or 0, "?")),
        html.escape(row["reason"][:400]), html.escape(row["rollback"][:300]))


def notify_pending(tg, db: sqlite3.Connection, ws: int, rows: List[sqlite3.Row]) -> None:
    """One Telegram message per pending action, with approve and reject buttons, to the owner and admins."""
    if tg is None or not rows:
        return
    names = server_names(db, ws)
    people = db.execute("SELECT u.tg_id FROM workspace_members m JOIN users u ON u.id=m.user_id WHERE m.workspace_id=? "
                        "AND m.role IN ('owner','admin') AND u.tg_id IS NOT NULL", (ws,)).fetchall()
    for r in rows:
        text = "🤖 <b>پیشنهاد دستیار</b> (منتظر تأیید)\n" + describe(r, names)
        buttons = [[{"text": "✅ تأیید و اجرا", "callback_data": "aa:ok:%d" % r["id"]}, {"text": "❌ رد", "callback_data": "aa:no:%d" % r["id"]}]]
        for p in people:
            tg.send(p["tg_id"], text, buttons)


def require_ai_role(db: sqlite3.Connection, ws: int, user_id: Optional[int]) -> str:
    role = member_role(db, ws, user_id) if user_id else None
    if role not in ("owner", "admin"):
        raise DLError("auth.forbidden")
    return role


def credential_for(db: sqlite3.Connection, ws: int):
    from ..credentials import service as credentials

    s = settings(db, ws)
    if not s["credential_id"]:
        raise DLError("ai.no_credential")
    cred, key = credentials.secret(db, ws, s["credential_id"], ("anthropic", "openai"))
    return cred, key


def log_change(db: sqlite3.Connection, ws: int, text: str) -> None:
    changelog.record(db, ws, "ai_report", text[:200])
