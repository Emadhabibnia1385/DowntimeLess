"""The Cloudflare dashboard: a stored token's zones and records, and guarded one-record edits. Owner, signed in, nobody else."""
import sqlite3
from typing import List, Optional

from fastapi import APIRouter, Depends, Query

from ... import ratelimit
from ...db import get_db
from ...deps import Actor, current_workspace
from ..credentials.router import owner
from . import service
from .schemas import CfDeleteIn, CfLogEntry, CfRecord, CfRecordIn, CfRecordPage, CfUpdateIn, CfZone, ListedType

router = APIRouter(prefix="/cloudflare", tags=["cloudflare"])
READS, WRITES = (60, 60), (20, 60)


def _read(actor: Actor) -> None:
    ratelimit.hit("cloudflare-read:%s" % actor.user_id, *READS)


def _write(actor: Actor) -> None:
    ratelimit.hit("cloudflare-write:%s" % actor.user_id, *WRITES)


@router.get("/{cid}/zones", response_model=List[CfZone], operation_id="cloudflare_zones")
def zones(cid: int, actor: Actor = Depends(owner), ws: int = Depends(current_workspace), db: sqlite3.Connection = Depends(get_db)):
    """Every zone the stored token can see, and whether it may edit their records."""
    _read(actor)
    return service.zone_list(db, ws, cid)


@router.get("/{cid}/zones/{zone_id}/records", response_model=CfRecordPage, operation_id="cloudflare_records")
def records(cid: int, zone_id: str, page: int = Query(default=1, ge=1, le=1000), per_page: int = Query(default=50, ge=10, le=100),
            name: str = Query(default="", max_length=100), type: Optional[ListedType] = None,
            actor: Actor = Depends(owner), ws: int = Depends(current_workspace), db: sqlite3.Connection = Depends(get_db)):
    """One page of a zone's records, sorted by name; `name` keeps names that contain it."""
    _read(actor)
    return service.records(db, ws, cid, zone_id, page, per_page, name, type)


@router.post("/{cid}/zones/{zone_id}/records", response_model=CfRecord, status_code=201, operation_id="cloudflare_create_record")
def create_record(cid: int, zone_id: str, body: CfRecordIn, actor: Actor = Depends(owner), ws: int = Depends(current_workspace),
                  db: sqlite3.Connection = Depends(get_db)):
    _write(actor)
    return service.create(db, ws, actor.user_id, cid, zone_id, body)


@router.patch("/{cid}/zones/{zone_id}/records/{record_id}", response_model=CfRecord, operation_id="cloudflare_update_record")
def update_record(cid: int, zone_id: str, record_id: str, body: CfUpdateIn, actor: Actor = Depends(owner),
                  ws: int = Depends(current_workspace), db: sqlite3.Connection = Depends(get_db)):
    """Change one record; `expected` is what the owner saw, and Cloudflare must still hold exactly that."""
    _write(actor)
    return service.update(db, ws, actor.user_id, cid, zone_id, record_id, body.expected.model_dump(), body.record)


@router.delete("/{cid}/zones/{zone_id}/records/{record_id}", status_code=204, operation_id="cloudflare_delete_record")
def delete_record(cid: int, zone_id: str, record_id: str, body: CfDeleteIn, actor: Actor = Depends(owner),
                  ws: int = Depends(current_workspace), db: sqlite3.Connection = Depends(get_db)):
    _write(actor)
    service.delete(db, ws, actor.user_id, cid, zone_id, record_id, body.expected.model_dump())


@router.get("/log", response_model=List[CfLogEntry], operation_id="cloudflare_log")
def log(before: Optional[int] = None, limit: int = Query(default=30, ge=1, le=100), _: Actor = Depends(owner),
        ws: int = Depends(current_workspace), db: sqlite3.Connection = Depends(get_db)):
    """The dashboard's own changes, newest first, each with the record before and after."""
    return service.log(db, ws, before, limit)


@router.post("/log/{log_id}/rollback", status_code=204, operation_id="cloudflare_rollback")
def rollback(log_id: int, actor: Actor = Depends(owner), ws: int = Depends(current_workspace), db: sqlite3.Connection = Depends(get_db)):
    """Put back the before-state of one logged change (itself logged, so it can be undone too)."""
    _write(actor)
    service.rollback(db, ws, actor.user_id, log_id)
