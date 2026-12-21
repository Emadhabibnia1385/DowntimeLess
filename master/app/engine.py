"""The incident agent's scheduler: each 30 s every server with rules is checked once, one rule at a time.

Detect, decide from fixed rules, act through the job whitelist, verify, tell the people responsible. The model only
explains; it never chooses a job, a unit or a DNS change."""
import json
import logging
import time
from concurrent.futures import ThreadPoolExecutor
from html import escape
from typing import Any, Dict, List, Optional

from . import audit, failover, ratelimit
from .assistant import complete
from .automation import APPROVAL_TTL_S, cfg_of, name_lock, recipients, server_lock
from .db import connect
from .deps import Actor
from .errors import DLError
from .features.credentials import service as credentials
from .features.failover_groups import service as groups
from .features.overview.service import issues
from .features.servers.router import create_job
from .features.servers.schemas import JobCreate
from .features.servers.service import server_out
from .workspaces import member_role, server_row

log = logging.getLogger("dl.engine")
JOB_WAIT_S = 150
AI_EVERY_S = 600
RETRY_S = 300
TRANSIENT = {"verifying", "stabilizing"}  # between a write and its proof: the last message still stands
QUIET = {"", "ready", "unconfirmed", "released"}
POSITIVE = {"restored"}
WORDS = {
    "restart_pending": "راه‌اندازی مجدد سرویس در انتظار نتیجه است",
    "restart_failed": "راه‌اندازی مجدد سرویس موفق نبود؛ بررسی دستی لازم است",
    "restart_blocked": "سطح دسترسی این سرور اجازهٔ راه‌اندازی مجدد را نمی‌دهد",
    "restart_cooldown": "تا پایان زمان انتظار، راه‌اندازی مجدد دوباره انجام نمی‌شود",
    "approval_pending": "راه‌اندازی مجدد منتظر تأیید مدیر است",
    "approval_expired": "مهلت تأیید راه‌اندازی مجدد تمام شد",
    "failed_units": "سرویس‌های ناموفق systemd",
    "offline": "سرور گزارش نمی‌دهد",
    "disk": "دیسک رو به پر شدن است",
    "ram": "مصرف RAM بالاست",
    "retrans": "ارسال مجدد TCP بالاست",
    "removed": "آدرس سرور از DNS خارج شد",
    "redirected": "رکورد به مقصد پشتیبان منتقل شد",
    "restored": "رکورد DNS به حالت اصلی برگشت",
    "conflict": "رکورد DNS با تنظیمات ثبت‌شده فرق دارد؛ چیزی تغییر نکرد",
    "no_backup": "همتای سالم برای جایگزینی پیدا نشد؛ چیزی تغییر نکرد",
    "flapping": "تغییرهای پیاپی؛ تغییر خودکار DNS تا پایان بازه متوقف شد",
    "write_failed": "نوشتن در Cloudflare اثر نکرد؛ بعداً دوباره تلاش می‌شود",
    "ip_changed": "آی‌پی عمومی سرور عوض شده؛ قانون را بازبینی کنید",
    "cloud_error": "پاسخ Cloudflare ناقص یا نامعتبر بود",
    "key_error": "توکن Cloudflare یا کلید رمزگذاری در دسترس نیست",
    "would_remove": "آزمایشی: آدرس از DNS خارج می‌شد",
    "would_redirect": "آزمایشی: رکورد منتقل می‌شد",
}
PROMPT = ("به فارسی در سه جمله علت احتمالی و یک بررسی امن و فقط‌خواندنی را پیشنهاد بده. فقط تحلیل کن و هیچ فرمانی نده. "
          "کدهای رخداد: ")


def describe(codes: List[str]) -> str:
    return "، ".join(WORDS.get(c.split(":")[0], c) for c in codes)


class Run:
    """Everything one rule needs for one check."""

    def __init__(self, db, tg, row, server, found):
        self.db, self.tg, self.row, self.found = db, tg, row, found
        self.ws, self.sid, self.rid = row["workspace_id"], row["server_id"], row["id"]
        self.cfg, self.state = cfg_of(row), json.loads(row["state"])
        self.server, self.s, self.now = server, server_out(server), int(time.time())
        self.dns = row["kind"] == "dns"

    def save(self) -> None:
        self.db.execute("UPDATE automation_rules SET state=?, updated=? WHERE id=? AND workspace_id=?",
                        (json.dumps(self.state), self.now, self.rid, self.ws))

    def audit(self, kind: str, title: str, detail: Optional[Dict[str, Any]] = None) -> None:
        audit.record(self.db, self.ws, kind, title, self.sid, self.rid, detail)


# ---- recovery policy -------------------------------------------------------------------------------------------

def _clear(state: Dict[str, Any]) -> None:
    for key in ("phase", "tries", "attempt", "job", "failed_at", "approval"):
        state.pop(key, None)


def _fail(run: Run, why: str) -> List[str]:
    run.state.update(phase="failed", failed_at=run.now)
    run.audit("auto_restart", "restart did not recover the unit", {"why": why, "unit": run.cfg.unit})
    return ["restart_failed"]


def _start(run: Run, user_id: int, role: str) -> List[str]:
    st = run.state
    st.update(phase="waiting", restart=run.now, attempt=run.now, tries=st.get("tries", 0) + 1)
    st.pop("job", None)
    st.pop("failed_at", None)
    run.save()  # the intent is stored first: after a crash the attempt is known, never repeated blindly
    try:
        job = create_job(run.sid, JobCreate(kind="service_restart", args={"unit": run.cfg.unit}),
                         Actor(user_id, role, "automation", run.ws), run.ws, run.db)
    except DLError as exc:
        return _fail(run, exc.code)
    st["job"] = job["id"]
    run.audit("auto_restart", "restart queued", {"unit": run.cfg.unit, "job": job["id"], "attempt": st["tries"]})
    return ["restart_pending"]


def _ask(run: Run) -> List[str]:
    db, st = run.db, run.state
    open_one = db.execute("SELECT id FROM approvals WHERE workspace_id=? AND rule_id=? AND status='pending' AND expires>?",
                          (run.ws, run.rid, run.now)).fetchone()
    aid = open_one["id"] if open_one else db.execute(
        "INSERT INTO approvals (workspace_id, server_id, rule_id, action, args, reason, created, expires) VALUES (?,?,?,?,?,?,?,?)",
        (run.ws, run.sid, run.rid, "service_restart", json.dumps({"unit": run.cfg.unit}), "failed_units", run.now,
         run.now + APPROVAL_TTL_S)).lastrowid
    st.update(phase="approval", approval=aid)
    run.save()
    if not open_one:
        run.audit("auto_approval", "restart waits for approval", {"approval": aid, "unit": run.cfg.unit})
    return ["approval_pending"]


def _approval(run: Run) -> List[str]:
    db, st = run.db, run.state
    found = db.execute("SELECT * FROM approvals WHERE id=? AND workspace_id=?", (st.get("approval"), run.ws)).fetchone()
    if not found:
        st["phase"] = ""
        return []
    status = found["status"]
    if status == "pending" and found["expires"] < run.now:
        db.execute("UPDATE approvals SET status='expired' WHERE id=? AND workspace_id=? AND status='pending'", (found["id"], run.ws))
        status = "expired"
    if status == "pending":
        return ["approval_pending"]
    if status == "approved":
        st.update(phase="waiting", restart=run.now, attempt=run.now, tries=st.get("tries", 0) + 1, job=found["job_id"])
        st.pop("approval", None)
        return ["restart_pending"]
    st.pop("approval", None)
    st.update(restart=run.now, phase="")
    if status == "failed":
        return _fail(run, "approval failed")
    return ["approval_expired" if status == "expired" else "restart_cooldown"]


def _job(run: Run) -> List[str]:
    st, s = run.state, run.s
    job = run.db.execute(  # ws: server_row - restricted to this rule's scoped server
        "SELECT status, result, done_at FROM jobs WHERE id=? AND server_id=?", (st.get("job"), run.sid)).fetchone()
    waited = run.now - st.get("attempt", run.now)
    if job and job["status"] in ("queued", "sent"):
        return ["restart_pending"] if waited < JOB_WAIT_S else _fail(run, "no result from the agent")
    if not job:
        return ["restart_pending"] if waited < JOB_WAIT_S else _fail(run, "job missing")
    try:
        result = json.loads(job["result"] or "{}")
    except ValueError:
        result = {}
    if job["status"] == "ok" and isinstance(result, dict) and result.get("active") is True:
        st["phase"] = "verifying"
        if s["last_seen"] < (job["done_at"] or 0) and waited < JOB_WAIT_S * 2:
            return ["restart_pending"]  # the agent has not reported since the restart
        return _fail(run, "still failed after the restart")
    return _fail(run, "job %s" % job["status"])


def _restart(run: Run) -> List[str]:
    cfg, st, s, now = run.cfg, run.state, run.s, run.now
    if s["status"] != "online":
        return []
    phase = st.get("phase", "")
    if cfg.unit not in s["latest"]["failed_units"]:
        if not phase:
            return []
        if s["last_seen"] <= st.get("attempt", 0):
            return ["restart_pending"]
        run.db.execute("UPDATE approvals SET status='cancelled' WHERE workspace_id=? AND rule_id=? AND status='pending'", (run.ws, run.rid))
        run.audit("auto_restart", "unit is active again", {"unit": cfg.unit, "phase": phase})
        _clear(st)
        return []
    if s["permission"] not in ("safe", "full"):
        return ["restart_blocked"]
    if phase == "approval":
        return _approval(run)
    if phase in ("waiting", "verifying"):
        return _job(run)
    if phase == "failed":
        if st.get("tries", 0) >= cfg.max_attempts or now - st.get("restart", 0) < cfg.cooldown_s:
            return ["restart_failed"]
        st["phase"] = ""
    if now - st.get("restart", 0) < cfg.cooldown_s:
        return ["restart_cooldown"]
    return _ask(run) if cfg.approval == "ask" else _start(run, run.row["owner_id"], "owner")


def _recovery(run: Run) -> List[str]:
    codes = sorted({i["code"].split(":")[0] for i in run.found if i["server_id"] == run.sid
                    and i["severity"] in ("warning", "critical") and not i.get("acked")})
    if run.cfg.unit:
        extra = _restart(run)
        if set(extra) & {"restart_pending", "approval_pending"} and run.s["latest"]["failed_units"] == [run.cfg.unit]:
            codes = [c for c in codes if c != "failed_units"]
        codes += extra
    return codes


# ---- DNS rule --------------------------------------------------------------------------------------------------

def _dns(run: Run) -> Optional[List[str]]:
    st, cfg = run.state, run.cfg
    try:
        _, token = credentials.secret(run.db, run.ws, cfg.credential_id, ("cloudflare",))
    except DLError:
        st["dns"] = "key_error"
        return ["key_error"]
    current = server_out(server_row(run.db, run.ws, run.sid))
    try:
        with name_lock(cfg.domain):
            code = failover.reconcile(run.db, run.ws, current, cfg, token, st, run.save, run.audit)
    except Exception:
        log.error("dns rule %d: Cloudflare check failed", run.rid)  # the error text may carry URLs and ids; keep it out of the log
        code = "cloud_error"
    st["dns"] = code
    if code in TRANSIENT:
        return None
    return [] if code in QUIET else [code]


# ---- telling people --------------------------------------------------------------------------------------------

def _analyze(run: Run, signature: str) -> None:
    cfg, st = run.cfg, run.state
    if run.dns or not cfg.ai_id or run.now - st.get("ai_at", 0) < AI_EVERY_S:
        return
    try:
        ratelimit.hit("ai:%d" % run.ws, 60, 3600)
        cred, key = credentials.secret(run.db, run.ws, cfg.ai_id, credentials.AI_KINDS)
    except DLError:
        st["analysis"] = "تحلیل مدل در دسترس نبود."
        return
    st["ai_at"] = run.now
    run.save()
    metrics = {k: v for k, v in run.s["latest"].items()
               if k in ("cpu_pct", "ram_pct", "disk_pct", "tcp_retrans_pct") and isinstance(v, (int, float))}
    try:
        answer = complete(cred["kind"], cred["model"], key, PROMPT + signature + "\n" + json.dumps(metrics))
        st["analysis"] = answer.replace(key, "***")[:900]
        run.audit("auto_ai", "model analysis stored", {"provider": cred["kind"]})
    except Exception:
        st["analysis"] = "تحلیل مدل در دسترس نبود."


def _message(run: Run, codes: List[str]):
    s, cfg, st = run.s, run.cfg, run.state
    lines = ["%s <b>%s</b> (#%d)" % ("🌐" if run.dns else "🤖", escape(s["alias"] or s["name"]), run.sid)]
    if run.dns:
        lines.append("<code>%s</code> · %s%s" % (escape(cfg.domain), cfg.kind, " · آزمایشی" if cfg.mode == "dry_run" else ""))
    if not codes:
        lines.append("✅ برطرف شد")
    else:
        good = all(c in POSITIVE for c in codes)
        lines.append(("✅ " if good else "⚠️ ") + escape(describe(codes)))
    if not run.dns and "approval_pending" in codes and st.get("approval"):
        lines.append("درخواست: راه‌اندازی مجدد سرویس <code>%s</code>" % escape(cfg.unit))
    if st.get("analysis"):
        lines.append("\n" + escape(st["analysis"]))
    if "approval_pending" in codes and st.get("approval"):
        a = st["approval"]
        buttons = [[{"text": "✅ تأیید", "callback_data": "ap:ok:%d" % a}, {"text": "❌ رد", "callback_data": "ap:no:%d" % a}]]
    elif codes and not all(c in POSITIVE for c in codes):
        buttons = [[{"text": "👁 دیدم", "callback_data": "ak:%d" % run.rid}]]
    else:
        buttons = None
    return "\n".join(lines), buttons


def _announce(run: Run, codes: Optional[List[str]]) -> None:
    st, now = run.state, run.now
    if codes is not None:
        signature = ", ".join(codes)
        if signature != st.get("signature", ""):
            before = st.get("signature", "")
            positive_before = bool(before) and set(before.split(", ")) <= POSITIVE
            st.update(signature=signature, last=signature or "resolved", acked=False, analysis="", delivered=[],
                      pending=not (not signature and positive_before))
            st["events"] = [[now, st["last"]]] + st.get("events", [])[:19]
            run.audit("auto_state", describe(codes) if codes else "resolved", {"signature": signature})
            run.save()
            if codes:
                _analyze(run, signature)
    signature = st.get("signature", "")
    codes = signature.split(", ") if signature else []
    if not (run.tg and st.get("pending") and not st.get("acked") and (st.get("retry_at", 0) <= now or st.get("notified") != signature)):
        return
    st.update(notified=signature, retry_at=now + RETRY_S)
    people = recipients(run.db, run.ws)
    responsible = [r for r in people if r["id"] == run.cfg.admin_id] if run.cfg.admin_id else []
    targets = responsible or people  # a responsible admin who left or has no Telegram never leaves the workspace unheard
    text, buttons = _message(run, codes)
    delivered = st.setdefault("delivered", [])
    for person in targets:
        if person["id"] not in delivered and run.tg.send(person["tg_id"], text, buttons):
            delivered.append(person["id"])
    st["pending"] = not targets or any(r["id"] not in delivered for r in targets)
    if not st["pending"]:
        run.audit("auto_notify", "notification delivered", {"to": len(delivered)})


def check(db, tg, row, found) -> None:
    """One rule, one time. Safe to call again at any moment: every step reads its state back first."""
    ws, sid = row["workspace_id"], row["server_id"]
    if member_role(db, ws, row["owner_id"]) != "owner":
        return  # the person who approved it is no longer the owner: the rule waits, it does not act
    run = Run(db, tg, row, server_row(db, ws, sid), found)
    _announce(run, _dns(run) if run.dns else _recovery(run))
    run.save()


def _process(app, stop, sid: int, ws: int, found) -> None:
    if stop.is_set():
        return
    db = connect()
    try:
        with server_lock(sid):
            rows = db.execute("SELECT * FROM automation_rules WHERE workspace_id=? AND server_id=? AND enabled=1 ORDER BY id",
                              (ws, sid)).fetchall()
            for row in rows:
                if stop.is_set():
                    return
                try:
                    check(db, app.state.tg, row, found)
                except Exception:
                    log.error("automation rule %d failed", row["id"])
    except Exception:
        log.error("automation check failed for server %d", sid)
    finally:
        db.close()


def _groups(app, stop) -> None:
    if stop.is_set():
        return
    db = connect()
    try:
        groups.tick(db, app.state.tg)
    except Exception:
        log.error("failover groups check failed")
    finally:
        db.close()


def run(app, stop) -> None:
    with ThreadPoolExecutor(max_workers=4) as pool:
        pending: Dict[int, Any] = {}
        grouped: Optional[Any] = None
        while not stop.wait(30):
            pending = {sid: task for sid, task in pending.items() if not task.done()}
            if grouped is None or grouped.done():
                grouped = pool.submit(_groups, app, stop)
            try:
                db = connect()
                try:
                    cache: Dict[int, Any] = {}
                    queue = db.execute(  # ws: probe_queue - the scheduler's own queue; every item is then processed inside its workspace
                        "SELECT server_id, workspace_id, MAX(kind='recovery') AS wants FROM automation_rules WHERE enabled=1 "
                        "GROUP BY server_id, workspace_id").fetchall()
                    for sid, ws, wants in queue:
                        if sid in pending or stop.is_set():
                            continue
                        if wants and ws not in cache:
                            cache[ws] = issues(db, ws)
                        pending[sid] = pool.submit(_process, app, stop, sid, ws, cache.get(ws, []))
                finally:
                    db.close()
            except Exception:
                log.error("automation scheduling failed")
