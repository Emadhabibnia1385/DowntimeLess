"""The owner's model keys and Cloudflare tokens: stored encrypted, shown only by their last four characters."""
import re
import sqlite3
import time
from typing import List, Literal, Optional

import httpx
from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from ... import assistant, audit, failover, ratelimit, vault
from ..cloudflare import client as cloudflare
from ...db import get_db
from ...deps import Actor, current_workspace, session_only
from ...errors import DLError
from . import service as svc

router = APIRouter(prefix="/credentials", tags=["credentials"])
MODEL = re.compile(r"[a-zA-Z0-9][a-zA-Z0-9._-]{0,99}")


def owner(actor: Actor = Depends(session_only)) -> Actor:
    """Keys and tokens are the owner's, from a signed-in session: an API key never reads or writes them."""
    if actor.role != "owner":
        raise DLError("auth.forbidden")
    return actor


class CredentialOut(BaseModel):
    id: int
    kind: Literal["openai", "anthropic", "gemini", "cloudflare"]
    label: str
    model: str
    hint: str
    created: int
    updated: int
    checked: int
    status: str
    in_use: int


class CredentialIn(BaseModel):
    kind: Literal["openai", "anthropic", "gemini", "cloudflare"]
    label: str = Field(min_length=1, max_length=60)
    model: str = Field(default="", max_length=100)
    secret: str = Field(max_length=512)


class CredentialPatch(BaseModel):
    label: Optional[str] = Field(default=None, min_length=1, max_length=60)
    model: Optional[str] = Field(default=None, max_length=100)
    secret: Optional[str] = Field(default=None, max_length=512)


class CredentialCheck(BaseModel):
    ok: bool
    status: str


class Zone(BaseModel):
    id: str
    name: str


def _model_ok(kind: str, model: str) -> bool:
    return model == "" if kind == "cloudflare" else MODEL.fullmatch(model) is not None


@router.get("", response_model=List[CredentialOut], operation_id="credentials_list")
def listing(_: Actor = Depends(owner), ws: int = Depends(current_workspace), db: sqlite3.Connection = Depends(get_db)):
    return [svc.out(db, r) for r in db.execute("SELECT * FROM credentials WHERE workspace_id=? ORDER BY kind, label", (ws,))]


@router.post("", response_model=CredentialOut, status_code=201, operation_id="credentials_create")
def create(body: CredentialIn, actor: Actor = Depends(owner), ws: int = Depends(current_workspace),
           db: sqlite3.Connection = Depends(get_db)):
    secret, label = body.secret.strip(), body.label.strip()
    if not label or not vault.valid_secret(secret) or not _model_ok(body.kind, body.model.strip()):
        raise DLError("credential.invalid")
    if db.execute("SELECT COUNT(*) FROM credentials WHERE workspace_id=?", (ws,)).fetchone()[0] >= svc.LIMIT:
        raise DLError("credential.limit")
    now = int(time.time())
    db.execute("BEGIN IMMEDIATE")
    try:
        cid = db.execute(
            "INSERT INTO credentials (workspace_id, kind, label, model, secret, hint, created_by, created, updated) VALUES (?,?,?,?,?,?,?,?,?)",
            (ws, body.kind, label, body.model.strip(), b"", vault.hint(secret), actor.user_id, now, now),
        ).lastrowid
        try:
            sealed = vault.seal(ws, cid, secret, create=True)
        except vault.VaultError:
            raise DLError("vault.unavailable") from None
        db.execute("UPDATE credentials SET secret=? WHERE id=? AND workspace_id=?", (sealed, cid, ws))
        db.execute("COMMIT")
    except sqlite3.IntegrityError:
        db.execute("ROLLBACK")
        raise DLError("credential.exists") from None
    except Exception:
        if db.in_transaction:
            db.execute("ROLLBACK")
        raise
    audit.record(db, ws, "auto_credential", "credential added: %s %s" % (body.kind, label), detail={"id": cid, "kind": body.kind})
    return svc.out(db, svc.row(db, ws, cid))


@router.patch("/{cid}", response_model=CredentialOut, operation_id="credentials_update")
def update(cid: int, body: CredentialPatch, _: Actor = Depends(owner), ws: int = Depends(current_workspace),
           db: sqlite3.Connection = Depends(get_db)):
    """Rotation: a new secret replaces the old one under the same id, so every rule keeps working without being edited."""
    found = svc.row(db, ws, cid)
    label = body.label.strip() if body.label is not None else found["label"]
    model = body.model.strip() if body.model is not None else found["model"]
    if not label or not _model_ok(found["kind"], model):
        raise DLError("credential.invalid")
    sealed, hint, rotated = found["secret"], found["hint"], False
    if body.secret is not None:
        secret = body.secret.strip()
        if not vault.valid_secret(secret):
            raise DLError("credential.invalid")
        try:
            sealed, hint, rotated = vault.seal(ws, cid, secret, create=True), vault.hint(secret), True
        except vault.VaultError:
            raise DLError("vault.unavailable") from None
    try:
        # a new secret has not been tested yet: the old verdict and its time go with the old secret
        db.execute("UPDATE credentials SET label=?, model=?, secret=?, hint=?, updated=?, status=CASE WHEN ? THEN '' ELSE status END, "
                   "checked=CASE WHEN ? THEN 0 ELSE checked END WHERE id=? AND workspace_id=?",
                   (label, model, sealed, hint, int(time.time()), int(rotated), int(rotated), cid, ws))
    except sqlite3.IntegrityError:
        raise DLError("credential.exists") from None
    audit.record(db, ws, "auto_credential", "credential %s: %s" % ("rotated" if rotated else "edited", label), detail={"id": cid})
    return svc.out(db, svc.row(db, ws, cid))


@router.delete("/{cid}", status_code=204, operation_id="credentials_delete")
def delete(cid: int, _: Actor = Depends(owner), ws: int = Depends(current_workspace), db: sqlite3.Connection = Depends(get_db)):
    found = svc.row(db, ws, cid)
    if svc.usage(db, ws, cid):
        raise DLError("credential.in_use")
    db.execute("DELETE FROM credentials WHERE id=? AND workspace_id=?", (cid, ws))
    audit.record(db, ws, "auto_credential", "credential removed: %s" % found["label"], detail={"id": cid})


def _verdict(exc: Exception) -> str:
    """A fixed word, never the provider's own message: some providers echo part of the key."""
    if isinstance(exc, httpx.HTTPStatusError):
        code = exc.response.status_code
        return {401: "rejected", 403: "rejected", 404: "model", 429: "limited"}.get(code, "failed")
    return "unreachable"


@router.post("/{cid}/test", response_model=CredentialCheck, operation_id="credentials_test")
def test(cid: int, actor: Actor = Depends(owner), ws: int = Depends(current_workspace), db: sqlite3.Connection = Depends(get_db)):
    ratelimit.hit("credential-test:%s" % actor.user_id, 10, 60)
    found, secret = svc.secret(db, ws, cid)
    if found["kind"] == "cloudflare":
        status = cloudflare.check(secret)  # rejected, permission, no_zones, ... never the provider's words
    else:
        try:
            if not assistant.complete(found["kind"], found["model"], secret, "Reply with the single word: ok").strip():
                raise ValueError("empty")
            status = "ok"
        except Exception as exc:
            status = _verdict(exc) if isinstance(exc, httpx.HTTPError) else "failed"
    db.execute("UPDATE credentials SET checked=?, status=? WHERE id=? AND workspace_id=?", (int(time.time()), status, cid, ws))
    return {"ok": status == "ok", "status": status}


@router.get("/{cid}/zones", response_model=List[Zone], operation_id="credentials_zones")
def zone_list(cid: int, actor: Actor = Depends(owner), ws: int = Depends(current_workspace),
              db: sqlite3.Connection = Depends(get_db)):
    """The zones a Cloudflare token can see, so nobody has to dig a zone id out of the dashboard."""
    ratelimit.hit("credential-zones:%s" % actor.user_id, 20, 60)
    _, secret = svc.secret(db, ws, cid, ("cloudflare",))
    try:
        return failover.zones(secret)
    except (httpx.HTTPError, failover.CloudError, KeyError, TypeError):
        raise DLError("cloud.unavailable") from None
