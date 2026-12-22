"""The panel's SSH access to its servers. The owner's own signed-in session only: an API key never opens or closes root access."""
import sqlite3
from typing import List, Literal, Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from ...db import get_db
from ...deps import Actor, current_workspace, session_only
from ...errors import DLError
from . import service

router = APIRouter(prefix="/ssh", tags=["ssh"])


def owner(actor: Actor = Depends(session_only)) -> Actor:
    if actor.role != "owner":
        raise DLError("auth.forbidden")
    return actor


class SshServer(BaseModel):
    server_id: int
    server_name: str
    state: Literal["", "wanted", "installing", "testing", "ok", "failed", "removing"]
    blocked: Literal["", "excluded", "level"]  # why the key may not go there: excluded by the owner, or a read-only level
    error: str
    via: str  # the server it is reached through, "" for a direct connection
    port: Optional[int]
    checked: int


class SshOverview(BaseModel):
    public_key: str
    servers: List[SshServer]


class SshInstall(BaseModel):
    server_ids: Optional[List[int]] = Field(default=None, max_length=500)  # null: every server that allows it


@router.get("", response_model=SshOverview, operation_id="ssh_overview")
def overview(_: Actor = Depends(owner), ws: int = Depends(current_workspace), db: sqlite3.Connection = Depends(get_db)):
    return service.overview(db, ws)


@router.post("/install", response_model=SshOverview, operation_id="ssh_install")
def install(body: SshInstall, actor: Actor = Depends(owner), ws: int = Depends(current_workspace), db: sqlite3.Connection = Depends(get_db)):
    service.request(db, ws, actor.user_id, body.server_ids)
    return service.overview(db, ws)


@router.post("/servers/{server_id}/test", response_model=SshOverview, operation_id="ssh_test")
def test(server_id: int, _: Actor = Depends(owner), ws: int = Depends(current_workspace), db: sqlite3.Connection = Depends(get_db)):
    service.retest(db, ws, server_id)
    return service.overview(db, ws)


@router.delete("/servers/{server_id}", response_model=SshOverview, operation_id="ssh_remove")
def remove(server_id: int, actor: Actor = Depends(owner), ws: int = Depends(current_workspace), db: sqlite3.Connection = Depends(get_db)):
    service.remove(db, ws, actor.user_id, server_id)
    return service.overview(db, ws)
