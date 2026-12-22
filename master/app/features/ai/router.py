"""The AI operator: chat, scheduled checks and proposed actions. Signed-in owner and admins only; an API key never drives it."""
import sqlite3
from typing import List, Literal, Optional

from fastapi import APIRouter, Depends, Query, Request
from pydantic import BaseModel, Field

from ... import ratelimit
from ...db import get_db
from ...deps import Actor, current_workspace, session_only
from ...errors import DLError
from . import runner, service
from .tools import AUTO_OK

router = APIRouter(prefix="/ai", tags=["ai"])


def staff(actor: Actor = Depends(session_only), ws: int = Depends(current_workspace),
          db: sqlite3.Connection = Depends(get_db)) -> Actor:
    service.require_ai_role(db, ws, actor.user_id)
    return actor


def owner(actor: Actor = Depends(session_only)) -> Actor:
    if actor.role != "owner":
        raise DLError("auth.forbidden")
    return actor


class SettingsIn(BaseModel):
    credential_id: Optional[int] = Field(default=None, gt=0)
    schedule_on: bool = False
    interval_s: int = 3600
    checklist: List[str] = Field(default_factory=list, max_length=20)
    auto_apply: bool = False
    auto_kinds: List[str] = Field(default_factory=list, max_length=10)
    telegram_report: bool = True
    mode: Literal["ask", "order", "auto"] = "order"


class SettingsOut(SettingsIn):
    updated: int
    next_run: int
    intervals: List[int]
    checklist_options: List[str]
    auto_options: List[str]


class ActionOut(BaseModel):
    id: int
    conversation_id: Optional[int]
    server_id: Optional[int]
    server_name: str
    kind: str
    args: dict
    reason: str
    rollback: str
    status: Literal["pending", "queued", "done", "failed", "rejected", "expired", "refused"]
    auto: bool
    job_id: Optional[int]
    result: str
    created: int
    expires: int
    decided_by: Optional[int]
    decided_at: Optional[int]


class MessageOut(BaseModel):
    id: int
    role: Literal["user", "assistant", "tool", "progress", "error"]
    content: str
    ts: int


class ConversationOut(BaseModel):
    id: int
    source: Literal["web", "telegram", "schedule"]
    title: str
    status: Literal["idle", "running", "failed"]
    report: str
    created: int
    updated: int


class ConversationDetail(BaseModel):
    conversation: ConversationOut
    messages: List[MessageOut]
    actions: List[ActionOut]


class MessageIn(BaseModel):
    message: str = Field(min_length=1, max_length=8000)


class ActionDecision(BaseModel):
    approve: bool


def _settings_out(db: sqlite3.Connection, ws: int):
    s = service.settings(db, ws)
    return {**s, "intervals": list(service.INTERVALS), "checklist_options": list(service.CHECKLIST), "auto_options": list(AUTO_OK)}


def _conv(db: sqlite3.Connection, ws: int, cid: int) -> sqlite3.Row:
    row = db.execute("SELECT * FROM ai_conversations WHERE id=? AND workspace_id=?", (cid, ws)).fetchone()
    if not row:
        raise DLError("ai.conversation_not_found")
    return row


def _conv_out(r: sqlite3.Row):
    return {k: r[k] for k in ("id", "source", "title", "status", "report", "created", "updated")}


@router.get("/settings", response_model=SettingsOut, operation_id="ai_get_settings")
def get_settings(_: Actor = Depends(staff), ws: int = Depends(current_workspace), db: sqlite3.Connection = Depends(get_db)):
    return _settings_out(db, ws)


@router.put("/settings", response_model=SettingsOut, operation_id="ai_put_settings")
def put_settings(body: SettingsIn, actor: Actor = Depends(owner), ws: int = Depends(current_workspace),
                 db: sqlite3.Connection = Depends(get_db)):
    """Only the owner sets the model, the schedule and the auto list, so a change runs only under their own decision."""
    service.save_settings(db, ws, actor.user_id, body.model_dump())
    return _settings_out(db, ws)


@router.get("/conversations", response_model=List[ConversationOut], operation_id="ai_list_conversations")
def list_conversations(source: Optional[Literal["web", "telegram", "schedule"]] = None, limit: int = Query(default=50, ge=1, le=200),
                       _: Actor = Depends(staff), ws: int = Depends(current_workspace), db: sqlite3.Connection = Depends(get_db)):
    rows = db.execute("SELECT * FROM ai_conversations WHERE workspace_id=? AND (? IS NULL OR source=?) ORDER BY updated DESC LIMIT ?",
                      (ws, source, source, limit))
    return [_conv_out(r) for r in rows]


def _detail(db: sqlite3.Connection, ws: int, cid: int, after: int = 0):
    conv = _conv(db, ws, cid)
    msgs = db.execute("SELECT id, role, content, ts FROM ai_messages WHERE workspace_id=? AND conversation_id=? AND id>? ORDER BY id LIMIT 500",
                      (ws, cid, after)).fetchall()
    names = service.server_names(db, ws)
    acts = db.execute("SELECT * FROM ai_actions WHERE workspace_id=? AND conversation_id=? ORDER BY id", (ws, cid)).fetchall()
    return {"conversation": _conv_out(conv), "messages": [dict(m) for m in msgs], "actions": [service.action_out(a, names) for a in acts]}


@router.post("/conversations", response_model=ConversationDetail, status_code=201, operation_id="ai_start_conversation")
def start(body: MessageIn, actor: Actor = Depends(staff), ws: int = Depends(current_workspace),
          db: sqlite3.Connection = Depends(get_db)):
    ratelimit.hit("ai:%s" % actor.user_id, 20, 300)
    service.credential_for(db, ws)
    cid = runner.new_conversation(db, ws, actor.user_id, "web", body.message.strip().splitlines()[0])
    runner.begin(db, ws, cid, actor.user_id, body.message.strip())
    return _detail(db, ws, cid)


@router.get("/conversations/{cid}", response_model=ConversationDetail, operation_id="ai_get_conversation")
def get_conversation(cid: int, after: int = Query(default=0, ge=0), _: Actor = Depends(staff), ws: int = Depends(current_workspace),
                     db: sqlite3.Connection = Depends(get_db)):
    return _detail(db, ws, cid, after)


@router.post("/conversations/{cid}/messages", response_model=ConversationDetail, operation_id="ai_send_message")
def send(cid: int, body: MessageIn, actor: Actor = Depends(staff), ws: int = Depends(current_workspace),
         db: sqlite3.Connection = Depends(get_db)):
    ratelimit.hit("ai:%s" % actor.user_id, 20, 300)
    _conv(db, ws, cid)
    service.credential_for(db, ws)
    runner.begin(db, ws, cid, actor.user_id, body.message.strip())
    return _detail(db, ws, cid)


@router.post("/conversations/{cid}/stop", response_model=ConversationOut, operation_id="ai_stop_conversation")
def stop(cid: int, _: Actor = Depends(staff), ws: int = Depends(current_workspace), db: sqlite3.Connection = Depends(get_db)):
    """Ends the turn before its next step; a change that is already running on a server finishes or rolls back first."""
    _conv(db, ws, cid)
    db.execute("UPDATE ai_conversations SET stop=1 WHERE id=? AND workspace_id=? AND status='running'", (cid, ws))
    return _conv_out(_conv(db, ws, cid))


@router.delete("/conversations/{cid}", status_code=204, operation_id="ai_delete_conversation")
def delete(cid: int, _: Actor = Depends(staff), ws: int = Depends(current_workspace), db: sqlite3.Connection = Depends(get_db)):
    if _conv(db, ws, cid)["status"] == "running":
        raise DLError("ai.busy")
    db.execute("DELETE FROM ai_conversations WHERE id=? AND workspace_id=?", (cid, ws))


@router.post("/run-now", response_model=ConversationOut, status_code=201, operation_id="ai_run_now")
def run_now(request: Request, actor: Actor = Depends(owner), ws: int = Depends(current_workspace), db: sqlite3.Connection = Depends(get_db)):
    """One scheduled check right now, with the saved checklist, reported like a scheduled one."""
    ratelimit.hit("ai-run:%s" % actor.user_id, 4, 600)
    s = service.settings(db, ws)
    service.credential_for(db, ws)
    if db.execute("SELECT 1 FROM ai_conversations WHERE workspace_id=? AND source='schedule' AND status='running'", (ws,)).fetchone():
        raise DLError("ai.busy")
    cid = runner.new_conversation(db, ws, actor.user_id, "schedule", "بررسی دستی")
    runner.begin(db, ws, cid, actor.user_id, runner.scheduled_prompt(s["checklist"], s["interval_s"]), getattr(request.app.state, "tg", None))
    return _conv_out(_conv(db, ws, cid))


@router.get("/actions", response_model=List[ActionOut], operation_id="ai_list_actions")
def actions(status: Optional[str] = None, limit: int = Query(default=100, ge=1, le=500), _: Actor = Depends(staff),
            ws: int = Depends(current_workspace), db: sqlite3.Connection = Depends(get_db)):
    names = service.server_names(db, ws)
    rows = db.execute("SELECT * FROM ai_actions WHERE workspace_id=? AND (? IS NULL OR status=?) ORDER BY id DESC LIMIT ?",
                      (ws, status, status, limit))
    return [service.action_out(r, names) for r in rows]


@router.post("/actions/{aid}/decide", response_model=ActionOut, operation_id="ai_decide_action")
def decide(aid: int, body: ActionDecision, request: Request, actor: Actor = Depends(staff), ws: int = Depends(current_workspace),
           db: sqlite3.Connection = Depends(get_db)):
    row = service.decide(db, ws, aid, actor.user_id, body.approve, getattr(request.app.state, "tg", None))
    return service.action_out(row, service.server_names(db, ws))
