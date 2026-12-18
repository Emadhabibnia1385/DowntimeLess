"""Read-only diagnostics. Only numeric telemetry and base issue codes leave the workspace; the key stays on the master."""
import json
import sqlite3
from typing import Any, Dict, List, Optional

import httpx
from fastapi import APIRouter, Depends, Response
from pydantic import BaseModel, Field

from . import ratelimit
from .db import get_db
from .deps import Actor, current_workspace, session_only
from .errors import DLError
from .features.credentials import service as credentials
from .features.overview.service import issues
from .features.servers.service import server_out

router = APIRouter(tags=["assistant"])
METRICS = ("cpu_pct", "ram_pct", "disk_pct", "tcp_retrans_pct", "rx_bps", "tx_bps")
RULES = ("Answer in Persian as a read-only monitoring assistant. Cite server IDs. State uncertainty. "
         "Never claim to run actions, never ask for secrets and never suggest a shell command to paste. "
         "Recommend only: reading the named issue's guide in the panel, a read-only check, or a recovery the owner already "
         "configured in the Automation page (a named service restart, DNS failover). "
         "Online means the agent reports; it does not prove the VPN works.")


class Question(BaseModel):
    credential_id: int = Field(gt=0)
    message: str = Field(min_length=1, max_length=12000)
    server_id: Optional[int] = Field(default=None, gt=0)


class Answer(BaseModel):
    reply: str


def complete(provider: str, model: str, key: str, prompt: str) -> str:
    messages = [{"role": "user", "content": prompt}]
    if provider == "anthropic":
        url = "https://api.anthropic.com/v1/messages"
        headers = {"x-api-key": key, "anthropic-version": "2023-06-01"}
        body = {"messages": messages, "model": model, "max_tokens": 1200}
    elif provider == "gemini":
        url = "https://generativelanguage.googleapis.com/v1beta/models/%s:generateContent" % model
        headers = {"x-goog-api-key": key}
        body = {"contents": [{"parts": [{"text": prompt}]}], "generationConfig": {"maxOutputTokens": 2048}}
    else:
        url = "https://api.openai.com/v1/chat/completions"
        headers = {"Authorization": "Bearer " + key}
        body = {"messages": messages, "model": model, "max_completion_tokens": 2048, "store": False}
    result = httpx.post(url, headers=headers, json=body, timeout=40, follow_redirects=False)
    result.raise_for_status()
    data = result.json()
    if provider == "anthropic":
        return "\n".join(p["text"] for p in data["content"] if p.get("type") == "text")
    if provider == "gemini":
        return "\n".join(p["text"] for p in data["candidates"][0]["content"]["parts"] if "text" in p and not p.get("thought"))
    return data["choices"][0]["message"]["content"]


def snapshot(db: sqlite3.Connection, ws: int, server_id: Optional[int]) -> Dict[str, Any]:
    """What the model may read: ids, roles, states, numbers and base issue codes. No names, addresses or evidence text."""
    servers: List[Dict[str, Any]] = []
    for row in db.execute("SELECT * FROM servers WHERE workspace_id=? AND (? IS NULL OR id=?) ORDER BY id", (ws, server_id, server_id)):
        s = server_out(row)
        info: Dict[str, Any] = {"id": s["id"], "role": s["role"], "status": s["status"], "permission": s["permission"]}
        if s["status"] == "online":
            info.update({k: s["latest"][k] for k in METRICS if isinstance(s["latest"].get(k), (int, float))})
        servers.append(info)
    ids = {s["id"] for s in servers}
    found = [{"server_id": i["server_id"], "code": i["code"].split(":")[0], "severity": i["severity"]}
             for i in issues(db, ws) if i["server_id"] in ids and not i.get("acked")]
    rules = [{"server_id": r["server_id"], "kind": r["kind"], "enabled": bool(r["enabled"])}
             for r in db.execute("SELECT server_id, kind, enabled FROM automation_rules WHERE workspace_id=?", (ws,)) if r["server_id"] in ids]
    return {"servers": servers, "open_issues": found[:60], "automation_rules": rules}


@router.post("/assistant/chat", response_model=Answer, operation_id="assistant_chat")
def chat(q: Question, response: Response, actor: Actor = Depends(session_only), ws: int = Depends(current_workspace),
         db: sqlite3.Connection = Depends(get_db)):
    if actor.role != "owner":
        raise DLError("auth.forbidden")
    cred, key = credentials.secret(db, ws, q.credential_id, credentials.AI_KINDS)
    ratelimit.hit("assistant:%s" % actor.user_id, 12, 60)
    data = snapshot(db, ws, q.server_id)
    if q.server_id and not data["servers"]:
        raise DLError("server.not_found")
    prompt = RULES + "\nLatest telemetry: " + json.dumps(data) + "\nConversation:\n" + q.message
    response.headers["Cache-Control"] = "no-store"
    try:
        reply = complete(cred["kind"], cred["model"], key, prompt)
        if not isinstance(reply, str) or not reply.strip():
            raise ValueError()
        return Answer(reply=reply.replace(key, "***")[:12000])
    except (httpx.HTTPError, ValueError, TypeError, KeyError, IndexError, AttributeError):
        raise DLError("provider.unavailable") from None
