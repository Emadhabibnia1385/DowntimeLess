"""Data-path test sources and results on the automation page: owner only, signed-in session only."""
import sqlite3
import time
from typing import List, Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from ... import audit
from ...automation import owner
from ...db import get_db
from ...deps import Actor, current_workspace
from . import service

router = APIRouter(prefix="/automation/datapath", tags=["automation"])


class DatapathSourceIn(BaseModel):
    label: str = Field(min_length=1, max_length=64)
    secret: str = Field(min_length=8, max_length=service.SECRET_MAX)


class DatapathSourceOut(BaseModel):
    id: int
    label: str
    hint: str
    created: int
    updated: int
    configs: int
    fetched: int
    error: str


class MemberHealth(BaseModel):
    group_id: int
    group: str
    server_id: int
    name: str
    position: int
    state: str
    mbps: Optional[float] = None
    relays: int
    tests: int
    errors: List[str]


class Tester(BaseModel):
    server_id: int
    name: str
    online: bool


class DatapathOut(BaseModel):
    sources: List[DatapathSourceOut]
    testers: List[Tester]
    members: List[MemberHealth]
    matched_groups: int
    groups: int


@router.get("", response_model=DatapathOut, operation_id="automation_datapath_status")
def datapath_status(_: Actor = Depends(owner), ws: int = Depends(current_workspace), db: sqlite3.Connection = Depends(get_db)):
    from ..failover_groups.service import _member_ids

    now = int(time.time())
    groups = service._groups(db, ws)
    matched = service.match(groups, service.configs(ws))
    members = []
    for g in groups:
        for pos, sid in enumerate(_member_ids(db, ws, g["id"])):
            row = db.execute("SELECT name, alias FROM servers WHERE id=? AND workspace_id=?", (sid, ws)).fetchone()
            members.append({"group_id": g["id"], "group": g["name"], "server_id": sid, "position": pos,
                            "name": (row["alias"] or row["name"]) if row else "#%d" % sid,
                            **service.health(db, g["id"], sid, now)})
    testers = [{"server_id": r["id"], "name": r["alias"] or r["name"], "online": (r["last_seen"] or 0) >= now - service.ONLINE_S}
               for r in db.execute("SELECT id, name, alias, last_seen FROM servers WHERE workspace_id=? AND role='relay' AND datapath_on=1 "
                                   "ORDER BY id", (ws,))]
    return {"sources": service.list_sources(db, ws), "testers": testers, "members": members,
            "matched_groups": len(matched), "groups": len(groups)}


@router.post("/sources", response_model=DatapathSourceOut, status_code=201, operation_id="automation_datapath_source_add")
def datapath_source_add(body: DatapathSourceIn, actor: Actor = Depends(owner), ws: int = Depends(current_workspace),
                        db: sqlite3.Connection = Depends(get_db)):
    out = service.add_source(db, ws, actor.user_id, body.label, body.secret)
    audit.record(db, ws, "auto_credential", "data-path source added: %s" % out["label"], detail={"source": out["id"], "configs": out["configs"]})
    return out


@router.delete("/sources/{sid}", status_code=204, operation_id="automation_datapath_source_delete")
def datapath_source_delete(sid: int, _: Actor = Depends(owner), ws: int = Depends(current_workspace), db: sqlite3.Connection = Depends(get_db)):
    service.delete_source(db, ws, sid)
    audit.record(db, ws, "auto_credential", "data-path source removed", detail={"source": sid})
