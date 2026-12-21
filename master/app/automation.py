"""Owner-approved rules. The model can explain an incident but never supplies a job, a unit or DNS arguments."""
import ipaddress
import json
import re
import sqlite3
import threading
import time
from typing import Any, Dict, List, Literal, Optional

import httpx
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field, field_validator

from . import audit, failover, ratelimit
from .db import get_db
from .deps import Actor, current_workspace, session_only
from .errors import DLError
from .features.credentials import service as credentials
from .features.overview.probes import MAX_TARGETS
from .features.servers.router import create_job
from .features.servers.schemas import JobCreate
from .features.servers.service import job_args_valid
from .workspaces import member_role, server_row

router = APIRouter(prefix="/automation", tags=["automation"])
MAX_RULES = 50
APPROVAL_TTL_S = 1800
_LOCKS = [threading.Lock() for _ in range(64)]
_NAME_LOCKS = [threading.Lock() for _ in range(64)]
DOMAIN = re.compile(r"[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*")
CLOUD_FAILURES = (httpx.HTTPError, failover.CloudError, KeyError, TypeError)


def server_lock(sid: int) -> threading.Lock:
    """One at a time per server: the scheduler, an approval and an owner's edit never interleave on its rules."""
    return _LOCKS[sid % len(_LOCKS)]


def name_lock(name: str) -> threading.Lock:
    """One at a time per DNS name, so two rules of one record never read, decide and write over each other."""
    return _NAME_LOCKS[sum(name.encode()) % len(_NAME_LOCKS)]


class RecoveryCfg(BaseModel):
    unit: str = Field(default="", max_length=100)
    approval: Literal["auto", "ask"] = "ask"
    cooldown_s: int = Field(default=3600, ge=300, le=86400)
    max_attempts: int = Field(default=1, ge=1, le=3)
    admin_id: int = Field(default=0, ge=0)
    ai_id: int = Field(default=0, ge=0)


class DnsCfg(BaseModel):
    credential_id: int = Field(gt=0)
    domain: str = Field(max_length=253)
    zone: str = Field(max_length=300)
    kind: Literal["A", "AAAA", "CNAME"] = "A"
    fallback: str = Field(default="", max_length=253)
    address: str = Field(default="", max_length=45)
    ip: str = Field(default="", max_length=15)
    port: int = Field(default=443, ge=1, le=65535)
    mode: Literal["dry_run", "live"] = "dry_run"
    admin_id: int = Field(default=0, ge=0)

    @field_validator("domain", "fallback")
    @classmethod
    def _name(cls, v: str) -> str:
        v = v.strip().lower().rstrip(".")
        if v and not DOMAIN.fullmatch(v):
            raise ValueError("name")
        return v

    @field_validator("zone", "address", "ip")
    @classmethod
    def _trim(cls, v: str) -> str:
        return v.strip()


class RuleEvent(BaseModel):
    ts: int
    code: str


class RuleOut(BaseModel):
    id: int
    server_id: int
    kind: Literal["recovery", "dns"]
    enabled: bool
    recovery: Optional[RecoveryCfg] = None
    dns: Optional[DnsCfg] = None
    status: str
    phase: str
    last: str
    pending: bool
    acked: bool
    analysis: str
    protected: bool
    approval_id: Optional[int] = None
    created: int
    updated: int
    events: List[RuleEvent]


class Admin(BaseModel):
    id: int
    name: str


class AutomationOut(BaseModel):
    rules: List[RuleOut]
    admins: List[Admin]
    max_rules: int


class PreviewRecord(BaseModel):
    type: str
    content: str
    ttl: Optional[int] = None
    proxied: bool
    zone: str


class Dependent(BaseModel):
    name: str
    type: str
    content: str


class Preview(BaseModel):
    path: List[str]
    addresses: List[str]
    aliases: List[str]
    backup: List[List[str]]
    types: List[str]
    records: Dict[str, List[PreviewRecord]]
    dependents: List[Dependent]


class RulePatch(BaseModel):
    enabled: Optional[bool] = None
    mode: Optional[Literal["dry_run", "live"]] = None


class LogOut(BaseModel):
    id: int
    ts: int
    kind: str
    title: str
    server_id: Optional[int] = None
    rule_id: Optional[int] = None
    detail: Dict[str, Any]


class ApprovalOut(BaseModel):
    id: int
    server_id: int
    rule_id: int
    action: str
    unit: str
    reason: str
    status: str
    created: int
    expires: int
    decided_by: Optional[int] = None
    decided_at: Optional[int] = None
    job_id: Optional[int] = None


class Decision(BaseModel):
    decision: Literal["approve", "reject"]


def owner(actor: Actor = Depends(session_only)) -> Actor:
    if actor.role != "owner":
        raise DLError("auth.forbidden")
    return actor


def recipients(db: sqlite3.Connection, ws: int):
    return db.execute("SELECT u.id,u.name,u.tg_id FROM users u JOIN workspace_members m ON m.user_id=u.id "
                      "WHERE m.workspace_id=? AND m.role IN ('owner','admin') AND u.tg_id IS NOT NULL ORDER BY u.id", (ws,)).fetchall()


def cfg_of(row: sqlite3.Row):
    base = json.loads(row["config"])
    if row["kind"] == "recovery":
        return RecoveryCfg(**base, ai_id=row["ai_id"] or 0)
    return DnsCfg(**base, credential_id=row["credential_id"])


def rule_out(row: sqlite3.Row) -> Dict[str, Any]:
    state, cfg = json.loads(row["state"]), cfg_of(row)
    dns = row["kind"] == "dns"
    return {
        "id": row["id"], "server_id": row["server_id"], "kind": row["kind"], "enabled": bool(row["enabled"]),
        "recovery": None if dns else cfg, "dns": cfg if dns else None,
        "status": state.get("dns", "") if dns else state.get("phase", ""), "phase": state.get("phase", ""),
        "last": state.get("last", ""), "pending": bool(state.get("pending")), "acked": bool(state.get("acked")),
        "analysis": state.get("analysis", ""), "protected": bool(state.get("backup")),
        "approval_id": state.get("approval"), "created": row["created"], "updated": row["updated"],
        "events": [{"ts": t, "code": c} for t, c in state.get("events", [])],
    }


def rule_row(db: sqlite3.Connection, ws: int, rid: int) -> sqlite3.Row:
    row = db.execute("SELECT * FROM automation_rules WHERE id=? AND workspace_id=?", (rid, ws)).fetchone()
    if not row:
        raise DLError("rule.not_found")
    return row


def _check_admin(db: sqlite3.Connection, ws: int, admin_id: int) -> None:
    if admin_id and admin_id not in [r["id"] for r in recipients(db, ws)]:
        raise DLError("rule.admin_invalid")


def _room(db: sqlite3.Connection, ws: int) -> None:
    if db.execute("SELECT COUNT(*) FROM automation_rules WHERE workspace_id=?", (ws,)).fetchone()[0] >= MAX_RULES:
        raise DLError("rule.limit")


@router.get("", response_model=AutomationOut, operation_id="automation_list")
def listing(_: Actor = Depends(owner), ws: int = Depends(current_workspace), db: sqlite3.Connection = Depends(get_db)):
    rows = db.execute("SELECT * FROM automation_rules WHERE workspace_id=? ORDER BY server_id, id", (ws,)).fetchall()
    return {"rules": [rule_out(r) for r in rows], "admins": [{"id": r["id"], "name": r["name"]} for r in recipients(db, ws)],
            "max_rules": MAX_RULES}


@router.post("/preview", response_model=Preview, operation_id="automation_preview")
def preview(cfg: DnsCfg, actor: Actor = Depends(owner), ws: int = Depends(current_workspace),
            db: sqlite3.Connection = Depends(get_db)):
    ratelimit.hit("dns-preview:%s" % actor.user_id, 12, 60)
    if not cfg.domain or not cfg.zone:
        raise DLError("rule.dns_invalid")
    _, token = credentials.secret(db, ws, cfg.credential_id, ("cloudflare",))
    try:
        return failover.preview(cfg, token)
    except CLOUD_FAILURES:
        raise DLError("cloud.unavailable") from None
    except ValueError:
        raise DLError("rule.dns_unsafe") from None


@router.put("/servers/{sid}/recovery", response_model=RuleOut, operation_id="automation_put_recovery")
def put_recovery(sid: int, cfg: RecoveryCfg, actor: Actor = Depends(owner), ws: int = Depends(current_workspace),
                 db: sqlite3.Connection = Depends(get_db)):
    server = server_row(db, ws, sid)
    unit = cfg.unit.strip()
    if unit and (server["permission"] == "read" or not unit.endswith(".service")
                 or not job_args_valid("service_restart", {"unit": unit})):
        raise DLError("rule.service_invalid")
    _check_admin(db, ws, cfg.admin_id)
    if cfg.ai_id:
        credentials.row(db, ws, cfg.ai_id, credentials.AI_KINDS)
    now = int(time.time())
    with server_lock(sid):
        old = db.execute("SELECT * FROM automation_rules WHERE workspace_id=? AND server_id=? AND kind='recovery'", (ws, sid)).fetchone()
        if not old:
            _room(db, ws)
        state = json.loads(old["state"]) if old else {}
        if old and json.loads(old["config"]).get("unit", "") != unit:
            for key in ("phase", "tries", "restart", "attempt", "job", "approval", "failed_at"):
                state.pop(key, None)
            db.execute("UPDATE approvals SET status='cancelled' WHERE workspace_id=? AND rule_id=? AND status='pending'", (ws, old["id"]))
        config = json.dumps(cfg.model_copy(update={"unit": unit}).model_dump(exclude={"ai_id"}))
        db.execute(
            "INSERT INTO automation_rules (workspace_id, server_id, kind, owner_id, ai_id, config, state, created, updated) "
            "VALUES (?,?,'recovery',?,?,?,?,?,?) ON CONFLICT (server_id) WHERE kind='recovery' DO UPDATE SET "
            "owner_id=excluded.owner_id, ai_id=excluded.ai_id, config=excluded.config, state=excluded.state, enabled=1, updated=excluded.updated",
            (ws, sid, actor.user_id, cfg.ai_id or None, config, json.dumps(state), now, now))
        row = db.execute("SELECT * FROM automation_rules WHERE workspace_id=? AND server_id=? AND kind='recovery'", (ws, sid)).fetchone()
        audit.record(db, ws, "auto_rule", "recovery policy saved", sid, row["id"],
                     {"unit": unit, "approval": cfg.approval, "cooldown_s": cfg.cooldown_s, "max_attempts": cfg.max_attempts})
    return rule_out(row)


def enroll_state(db: sqlite3.Connection, ws: int, cfg: DnsCfg, token: str, exclude: int = 0) -> Dict[str, Any]:
    """Read the zones, pick the one record this rule may change and the peers that must stay, or say why it is not safe."""
    try:
        names = failover.inventory(cfg.zone, token)
        selected = failover.enroll(cfg, names)
        info = failover.preview(cfg, token, names)
        candidates = info["backup"][1] if cfg.kind == "CNAME" else info["addresses"]
        own = cfg.address or cfg.ip
        peers = [ip for ip in candidates if ip != own and (cfg.kind == "CNAME" or (":" in ip) == (cfg.kind == "AAAA"))]
        targets = list(dict.fromkeys([own, *peers]))
        if len(targets) > 12 or not all(ipaddress.ip_address(ip).is_global and not ipaddress.ip_address(ip).is_multicast
                                        for ip in targets):
            raise ValueError("expected public targets")
    except CLOUD_FAILURES:
        raise DLError("cloud.unavailable") from None
    except ValueError:
        raise DLError("rule.dns_unsafe") from None
    if db.execute("SELECT 1 FROM failover_groups WHERE workspace_id=? AND record_id=?", (ws, selected["id"])).fetchone():
        raise DLError("rule.dns_managed")
    used = {(ip, cfg.port) for ip in targets}
    for other in db.execute("SELECT config, state FROM automation_rules WHERE workspace_id=? AND kind='dns' AND id<>?", (ws, exclude)):
        status = json.loads(other["state"])
        if status.get("record") == selected["id"]:
            raise DLError("rule.dns_managed")
        used.update((ip, json.loads(other["config"])["port"]) for ip in status.get("targets", []))
    if len(used) > MAX_TARGETS:
        raise DLError("rule.capacity")
    return {"record": selected["id"], "zone": selected["zone"], "original": failover.payload(selected), "targets": targets}


@router.post("/servers/{sid}/dns", response_model=RuleOut, status_code=201, operation_id="automation_add_dns")
def add_dns(sid: int, cfg: DnsCfg, actor: Actor = Depends(owner), ws: int = Depends(current_workspace),
            db: sqlite3.Connection = Depends(get_db)):
    server = server_row(db, ws, sid)
    ratelimit.hit("dns-add:%s" % actor.user_id, 12, 60)
    cfg = cfg.model_copy(update={"ip": cfg.ip or server["public_ip"] or ""})
    try:
        ipaddress.IPv4Address(cfg.ip)
        v6 = ipaddress.IPv6Address(cfg.address) if cfg.kind == "AAAA" else None
    except ValueError:
        raise DLError("rule.dns_invalid") from None
    if (not cfg.domain or not cfg.zone or cfg.ip != server["public_ip"] or (cfg.kind == "CNAME") != bool(cfg.fallback)
            or (cfg.kind == "AAAA") != (v6 is not None) or (cfg.kind != "AAAA" and cfg.address)):
        raise DLError("rule.dns_invalid")
    _check_admin(db, ws, cfg.admin_id)
    _, token = credentials.secret(db, ws, cfg.credential_id, ("cloudflare",))
    _room(db, ws)
    now = int(time.time())
    with server_lock(sid), name_lock(cfg.domain):
        state = enroll_state(db, ws, cfg, token)
        rid = db.execute(
            "INSERT INTO automation_rules (workspace_id, server_id, kind, owner_id, credential_id, config, state, created, updated) "
            "VALUES (?,?,'dns',?,?,?,?,?,?)",
            (ws, sid, actor.user_id, cfg.credential_id, json.dumps(cfg.model_dump(exclude={"credential_id"})), json.dumps(state), now, now)).lastrowid
        audit.record(db, ws, "auto_rule", "dns rule added: %s %s" % (cfg.kind, cfg.domain), sid, rid,
                     {"domain": cfg.domain, "kind": cfg.kind, "mode": cfg.mode, "targets": state["targets"]})
    return rule_out(rule_row(db, ws, rid))


@router.patch("/rules/{rid}", response_model=RuleOut, operation_id="automation_patch_rule")
def patch_rule(rid: int, body: RulePatch, actor: Actor = Depends(owner), ws: int = Depends(current_workspace),
               db: sqlite3.Connection = Depends(get_db)):
    row = rule_row(db, ws, rid)
    with server_lock(row["server_id"]):
        row = rule_row(db, ws, rid)
        state, config = json.loads(row["state"]), json.loads(row["config"])
        if state.get("backup") and ((body.enabled is False) or (body.mode and body.mode != config.get("mode"))):
            raise DLError("rule.recovery_pending")
        enabled = row["enabled"] if body.enabled is None else int(body.enabled)
        if row["kind"] == "dns":
            if body.mode:
                config["mode"] = body.mode
            if enabled and not row["enabled"]:  # back on: the record may have changed meanwhile, so enrol again from Cloudflare
                _, token = credentials.secret(db, ws, row["credential_id"], ("cloudflare",))
                with name_lock(config["domain"]):
                    fresh = enroll_state(db, ws, cfg_of(row).model_copy(update={"mode": config.get("mode", "dry_run")}), token, rid)
                state = {**fresh, "events": state.get("events", [])}
        elif body.mode:
            raise DLError("rule.invalid")
        db.execute("UPDATE automation_rules SET enabled=?, config=?, state=?, updated=? WHERE id=? AND workspace_id=?",
                   (enabled, json.dumps(config), json.dumps(state), int(time.time()), rid, ws))
        audit.record(db, ws, "auto_rule", "rule %s" % ("enabled" if enabled else "paused"), row["server_id"], rid,
                     {"enabled": bool(enabled), "mode": config.get("mode")})
    return rule_out(rule_row(db, ws, rid))


@router.delete("/rules/{rid}", status_code=204, operation_id="automation_delete_rule")
def delete_rule(rid: int, _: Actor = Depends(owner), ws: int = Depends(current_workspace), db: sqlite3.Connection = Depends(get_db)):
    row = rule_row(db, ws, rid)
    with server_lock(row["server_id"]):
        row = rule_row(db, ws, rid)
        if json.loads(row["state"]).get("backup"):
            raise DLError("rule.recovery_pending")
        db.execute("DELETE FROM automation_rules WHERE id=? AND workspace_id=?", (rid, ws))
        audit.record(db, ws, "auto_rule", "rule removed: %s" % row["kind"], row["server_id"], rid, {"kind": row["kind"]})


def _pending(db: sqlite3.Connection, ws: int, rid: int):
    row = rule_row(db, ws, rid)
    state = json.loads(row["state"])
    if row["kind"] != "dns" or not state.get("backup"):
        raise DLError("rule.not_pending")
    return row, state


@router.post("/rules/{rid}/restore", response_model=RuleOut, operation_id="automation_restore_rule")
def restore_rule(rid: int, actor: Actor = Depends(owner), ws: int = Depends(current_workspace),
                 db: sqlite3.Connection = Depends(get_db)):
    """Manual recovery: a person decides the original record must come back now, whatever the health checks say."""
    ratelimit.hit("dns-restore:%s" % actor.user_id, 6, 60)
    row, _ = _pending(db, ws, rid)
    _, token = credentials.secret(db, ws, row["credential_id"], ("cloudflare",))
    with server_lock(row["server_id"]), name_lock(json.loads(row["config"])["domain"]):
        row, state = _pending(db, ws, rid)

        def save() -> None:
            db.execute("UPDATE automation_rules SET state=?, updated=? WHERE id=? AND workspace_id=?",
                       (json.dumps(state), int(time.time()), rid, ws))

        def emit(kind: str, title: str, detail: Dict[str, Any]) -> None:
            audit.record(db, ws, kind, title, row["server_id"], rid, detail)

        try:
            failover.force_restore(cfg_of(row), token, state, save, emit)
        except CLOUD_FAILURES:
            raise DLError("cloud.unavailable") from None
        except ValueError:
            raise DLError("rule.dns_unsafe") from None
    return rule_out(rule_row(db, ws, rid))


@router.post("/rules/{rid}/release", response_model=RuleOut, operation_id="automation_release_rule")
def release_rule(rid: int, _: Actor = Depends(owner), ws: int = Depends(current_workspace),
                 db: sqlite3.Connection = Depends(get_db)):
    """Manual recovery: the owner fixed the record by hand. Forget the removal and pause the rule; turning it on enrols again."""
    row, state = _pending(db, ws, rid)
    with server_lock(row["server_id"]):
        row, state = _pending(db, ws, rid)
        fresh = {"events": state.get("events", []), "dns": "released"}
        db.execute("UPDATE automation_rules SET enabled=0, state=?, updated=? WHERE id=? AND workspace_id=?",
                   (json.dumps(fresh), int(time.time()), rid, ws))
        audit.record(db, ws, "auto_rule", "removal released by the owner", row["server_id"], rid, {"domain": json.loads(row["config"])["domain"]})
    return rule_out(rule_row(db, ws, rid))


def acknowledge(db: sqlite3.Connection, ws: int, rid: int) -> None:
    """Stop repeating the current message for this rule; a different state speaks again."""
    row = rule_row(db, ws, rid)
    with server_lock(row["server_id"]):
        row = rule_row(db, ws, rid)
        state = json.loads(row["state"])
        state["acked"], state["pending"] = True, False
        db.execute("UPDATE automation_rules SET state=?, updated=? WHERE id=? AND workspace_id=?",
                   (json.dumps(state), int(time.time()), rid, ws))
        audit.record(db, ws, "auto_ack", "notification acknowledged", row["server_id"], rid, {"signature": state.get("signature", "")})


@router.post("/rules/{rid}/ack", response_model=RuleOut, operation_id="automation_ack_rule")
def ack_rule(rid: int, _: Actor = Depends(owner), ws: int = Depends(current_workspace), db: sqlite3.Connection = Depends(get_db)):
    acknowledge(db, ws, rid)
    return rule_out(rule_row(db, ws, rid))


@router.get("/log", response_model=List[LogOut], operation_id="automation_log")
def log_list(server_id: Optional[int] = None, before: Optional[int] = None, limit: int = Query(default=50, ge=1, le=200),
             _: Actor = Depends(owner), ws: int = Depends(current_workspace), db: sqlite3.Connection = Depends(get_db)):
    rows = db.execute(
        "SELECT * FROM automation_log WHERE workspace_id=? AND (? IS NULL OR server_id=?) AND (? IS NULL OR id<?) "
        "ORDER BY id DESC LIMIT ?", (ws, server_id, server_id, before, before, limit)).fetchall()
    return [{"id": r["id"], "ts": r["ts"], "kind": r["kind"], "title": r["title"], "server_id": r["server_id"],
             "rule_id": r["rule_id"], "detail": json.loads(r["detail"])} for r in rows]


def approval_out(row: sqlite3.Row) -> Dict[str, Any]:
    keys = ("id", "server_id", "rule_id", "action", "reason", "status", "created", "expires", "decided_by", "decided_at", "job_id")
    return {**{k: row[k] for k in keys}, "unit": json.loads(row["args"]).get("unit", "")}


@router.get("/approvals", response_model=List[ApprovalOut], operation_id="automation_approvals")
def approvals(_: Actor = Depends(owner), ws: int = Depends(current_workspace), db: sqlite3.Connection = Depends(get_db)):
    db.execute("UPDATE approvals SET status='expired' WHERE workspace_id=? AND status='pending' AND expires<?", (ws, int(time.time())))
    rows = db.execute("SELECT * FROM approvals WHERE workspace_id=? ORDER BY id DESC LIMIT 30", (ws,)).fetchall()
    return [approval_out(r) for r in rows]


def decide(db: sqlite3.Connection, ws: int, aid: int, user_id: int, approve: bool) -> sqlite3.Row:
    """A person's yes or no. The job is built here from the stored action, never from anything the caller sends."""
    found = db.execute("SELECT * FROM approvals WHERE id=? AND workspace_id=?", (aid, ws)).fetchone()
    if not found:
        raise DLError("approval.not_found")
    role = member_role(db, ws, user_id)
    rule = db.execute("SELECT * FROM automation_rules WHERE id=? AND workspace_id=?", (found["rule_id"], ws)).fetchone()
    responsible = cfg_of(rule).admin_id if rule else 0
    if role not in ("owner", "admin") or (role != "owner" and responsible and responsible != user_id):
        raise DLError("approval.forbidden")
    with server_lock(found["server_id"]):
        now = int(time.time())
        found = db.execute("SELECT * FROM approvals WHERE id=? AND workspace_id=?", (aid, ws)).fetchone()
        if found["status"] != "pending":
            raise DLError("approval.closed")
        if found["expires"] < now:
            db.execute("UPDATE approvals SET status='expired' WHERE id=? AND workspace_id=? AND status='pending'", (aid, ws))
            raise DLError("approval.closed")
        server = server_row(db, ws, found["server_id"])
        args = json.loads(found["args"])
        problem = None
        if approve and (found["action"] != "service_restart" or not job_args_valid("service_restart", args)):
            problem = "job.args_invalid"
        elif approve and server["permission"] not in ("safe", "full"):
            problem = "job.permission"
        if problem:
            db.execute("UPDATE approvals SET status='failed', decided_by=?, decided_at=? WHERE id=? AND workspace_id=? AND status='pending'",
                       (user_id, now, aid, ws))
            audit.record(db, ws, "auto_approval", "approval failed: %s" % problem, found["server_id"], found["rule_id"], {"approval": aid})
            raise DLError(problem)
        won = db.execute("UPDATE approvals SET status=?, decided_by=?, decided_at=? WHERE id=? AND workspace_id=? AND status='pending'",
                         ("approved" if approve else "rejected", user_id, now, aid, ws)).rowcount
        if not won:
            raise DLError("approval.closed")
        audit.record(db, ws, "auto_approval", "restart %s" % ("approved" if approve else "rejected"), found["server_id"],
                     found["rule_id"], {"approval": aid, "by": user_id, "unit": args.get("unit")})
        if approve:
            try:
                job = create_job(found["server_id"], JobCreate(kind=found["action"], args=args), Actor(user_id, role, "automation", ws), ws, db)
            except DLError as exc:
                db.execute("UPDATE approvals SET status='failed' WHERE id=? AND workspace_id=?", (aid, ws))
                audit.record(db, ws, "auto_approval", "job refused: %s" % exc.code, found["server_id"], found["rule_id"], {"approval": aid})
                raise
            db.execute("UPDATE approvals SET job_id=? WHERE id=? AND workspace_id=?", (job["id"], aid, ws))
    return db.execute("SELECT * FROM approvals WHERE id=? AND workspace_id=?", (aid, ws)).fetchone()


@router.post("/approvals/{aid}", response_model=ApprovalOut, operation_id="automation_decide")
def decide_route(aid: int, body: Decision, actor: Actor = Depends(owner), ws: int = Depends(current_workspace),
                 db: sqlite3.Connection = Depends(get_db)):
    ratelimit.hit("approval:%s" % actor.user_id, 20, 60)
    return approval_out(decide(db, ws, aid, actor.user_id, body.decision == "approve"))


def by_telegram(db: sqlite3.Connection, tg_id: int, aid: int, approve: bool) -> str:
    """The same decision from a button. The person must be an owner or admin of the workspace the approval belongs to."""
    user = db.execute("SELECT id FROM users WHERE tg_id=?", (tg_id,)).fetchone()
    found = db.execute(  # ws: token_lookup - the button names one approval; its workspace is then checked against the person's memberships
        "SELECT workspace_id FROM approvals WHERE id=?", (aid,)).fetchone()
    if not user or not found:
        return "درخواست پیدا نشد."
    try:
        decide(db, found["workspace_id"], aid, user["id"], approve)
    except DLError as exc:
        return exc.message
    return "✅ تأیید شد؛ دستور در صف اجرا قرار گرفت." if approve else "❌ رد شد."


def ack_by_telegram(db: sqlite3.Connection, tg_id: int, rid: int) -> str:
    user = db.execute("SELECT id FROM users WHERE tg_id=?", (tg_id,)).fetchone()
    found = db.execute(  # ws: token_lookup - the button names one rule; its workspace is then checked against the person's memberships
        "SELECT workspace_id FROM automation_rules WHERE id=?", (rid,)).fetchone()
    if not user or not found or member_role(db, found["workspace_id"], user["id"]) not in ("owner", "admin"):
        return "دسترسی ندارید."
    acknowledge(db, found["workspace_id"], rid)
    return "ثبت شد؛ تا تغییر وضعیت پیام تکراری نمی‌آید."
