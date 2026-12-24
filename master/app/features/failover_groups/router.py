"""Failover groups on the automation page: owner only, signed-in session only, like every other automation route."""
import sqlite3
from typing import List, Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from ... import ratelimit
from ...automation import owner
from ...db import get_db
from ...deps import Actor, current_workspace
from . import service
from .service import GroupIn

router = APIRouter(prefix="/automation/groups", tags=["automation"])


class GroupMember(BaseModel):
    server_id: int
    name: str
    position: int
    role: str
    address: str
    health: str
    data: str = "unknown"  # real data-path test: good, weak, bad or unknown


class GroupSwitch(BaseModel):
    at: int
    from_server_id: int
    to_server_id: int
    from_address: str
    to_address: str
    reason: str


class GroupOut(BaseModel):
    id: int
    credential_id: int
    zone_id: str
    name: str
    record_type: str
    port: int
    main_server_id: int
    backup_server_ids: List[int]
    down_after_s: int
    back_after_s: int
    switch_back: bool
    enabled: bool
    status: str
    current_address: str
    current_server_id: Optional[int] = None
    members: List[GroupMember]
    last_switch: Optional[GroupSwitch] = None
    switches: int
    created: int
    updated: int


class GroupsOut(BaseModel):
    groups: List[GroupOut]
    max_groups: int
    max_backups: int
    down_choices: List[int]
    back_choices: List[int]


class GroupRecord(BaseModel):
    name: str
    type: str
    content: str
    ttl: Optional[int] = None
    proxied: bool
    zone_id: str


class GroupPreview(BaseModel):
    record: GroupRecord
    current_server_id: Optional[int] = None
    members: List[GroupMember]
    next_server_id: Optional[int] = None
    next_address: str


class RouteServer(BaseModel):
    id: int
    name: str
    role: str
    status: str
    country: Optional[str] = None


class RouteEdge(BaseModel):
    relay_id: int
    exit_id: int
    state: str


class RouteGroup(BaseModel):
    id: int
    name: str
    server_ids: List[int]
    current_server_id: Optional[int] = None
    edges: List[RouteEdge]


class RouteDomain(BaseModel):
    name: str
    relay_ids: List[int]
    exit_ids: List[int]
    edges: List[RouteEdge]


class RoutesOut(BaseModel):
    servers: List[RouteServer]
    groups: List[RouteGroup]
    domains: List[RouteDomain]
    edges: List[RouteEdge]
    synced_at: int


@router.get("", response_model=GroupsOut, operation_id="automation_groups_list")
def groups_list(_: Actor = Depends(owner), ws: int = Depends(current_workspace), db: sqlite3.Connection = Depends(get_db)):
    return {"groups": service.list_groups(db, ws), "max_groups": service.MAX_GROUPS, "max_backups": service.MAX_BACKUPS,
            "down_choices": list(service.DOWN_CHOICES), "back_choices": list(service.BACK_CHOICES)}


@router.get("/routes", response_model=RoutesOut, operation_id="automation_groups_routes")
def groups_routes(_: Actor = Depends(owner), ws: int = Depends(current_workspace), db: sqlite3.Connection = Depends(get_db)):
    return service.routes(db, ws)


@router.post("/preview", response_model=GroupPreview, operation_id="automation_groups_preview")
def groups_preview(body: GroupIn, gid: Optional[int] = None, actor: Actor = Depends(owner), ws: int = Depends(current_workspace),
                   db: sqlite3.Connection = Depends(get_db)):
    ratelimit.hit("group-preview:%s" % actor.user_id, 12, 60)
    return service.preview(db, ws, {**body.model_dump(), "id": gid or 0})


@router.post("", response_model=GroupOut, status_code=201, operation_id="automation_groups_create")
def groups_create(body: GroupIn, actor: Actor = Depends(owner), ws: int = Depends(current_workspace),
                  db: sqlite3.Connection = Depends(get_db)):
    ratelimit.hit("group-save:%s" % actor.user_id, 12, 60)
    return service.save_group(db, ws, actor, body.model_dump())


@router.put("/{gid}", response_model=GroupOut, operation_id="automation_groups_update")
def groups_update(gid: int, body: GroupIn, actor: Actor = Depends(owner), ws: int = Depends(current_workspace),
                  db: sqlite3.Connection = Depends(get_db)):
    ratelimit.hit("group-save:%s" % actor.user_id, 12, 60)
    return service.save_group(db, ws, actor, {**body.model_dump(), "id": gid})


@router.delete("/{gid}", status_code=204, operation_id="automation_groups_delete")
def groups_delete(gid: int, actor: Actor = Depends(owner), ws: int = Depends(current_workspace), db: sqlite3.Connection = Depends(get_db)):
    service.delete_group(db, ws, actor, gid)
