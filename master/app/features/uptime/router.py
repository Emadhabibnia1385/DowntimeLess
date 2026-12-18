import sqlite3
import time
from typing import List, Literal, Optional

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel

from ...db import get_db
from ...deps import Actor, current_workspace, require
from ...workspaces import server_row
from ..servers.service import status_of
from . import service as svc

router = APIRouter(tags=["uptime"])
Range = Literal["24h", "7d", "30d"]


class Bucket(BaseModel):
    ts: int
    state: Literal["up", "degraded", "down", "nodata"]
    pct: Optional[float] = None


class Outage(BaseModel):
    start: int
    end: int
    duration_s: int
    open: bool


class Heartbeat(BaseModel):
    observed_s: int
    availability_pct: Optional[float] = None
    down_s: int
    outages: int
    longest_outage_s: int
    samples: int
    streak_s: int
    streak_kind: Literal["up", "down", "none"]
    streak_full: bool
    last_seen: Optional[int] = None
    buckets: List[Bucket]
    recent_outages: List[Outage]


class Latency(BaseModel):
    samples: int
    avg: Optional[float] = None
    min: Optional[float] = None
    p50: Optional[float] = None
    p95: Optional[float] = None
    p99: Optional[float] = None
    max: Optional[float] = None


class Point(BaseModel):
    ts: int
    avg: Optional[float] = None
    loss: Optional[float] = None


class Service(BaseModel):
    available: bool
    covered_s: int
    complete: bool
    availability_pct: Optional[float] = None
    samples: int
    retention_s: int
    buckets: List[Bucket]
    latency: Latency
    points: List[Point]


class Ping(BaseModel):
    available: bool
    covered_s: int
    complete: bool
    loss_pct: Optional[float] = None
    retention_s: int
    latency: Latency
    points: List[Point]


class IncidentRow(BaseModel):
    code: Optional[str] = None
    severity: Optional[str] = None
    title: Optional[str] = None
    opened_at: int
    closed_at: Optional[int] = None
    duration_s: int
    open: bool


class UptimeOut(BaseModel):
    server_id: int
    status: str
    range: Range
    since: int
    until: int
    bucket_s: int
    heartbeat: Heartbeat
    service: Service
    ping: Ping
    incidents: List[IncidentRow]


class FleetRow(BaseModel):
    server_id: int
    status: str
    availability_pct: Optional[float] = None
    outages: int
    down_s: int
    observed_s: int
    bars: str


class FleetOut(BaseModel):
    range: Range
    since: int
    until: int
    bucket_s: int
    fleet_availability_pct: Optional[float] = None
    servers: List[FleetRow]


@router.get("/servers/{server_id}/uptime", response_model=UptimeOut, operation_id="uptime_server")
def server_uptime(server_id: int, range: Range = "24h", _: Actor = Depends(require("viewer")),
                  ws: int = Depends(current_workspace), db: sqlite3.Connection = Depends(get_db)):
    row = server_row(db, ws, server_id)
    span, bucket = svc.RANGES[range]
    until = int(time.time())
    since = until - span
    return {"server_id": server_id, "status": status_of(row), "range": range, "since": since, "until": until, "bucket_s": bucket,
            "heartbeat": svc.heartbeat(db, ws, row, since, until, bucket), "service": svc.service(db, ws, row, since, until, bucket),
            "ping": svc.ping(db, ws, row, since, until, bucket), "incidents": svc.incidents(db, ws, server_id, since, until)}


@router.get("/uptime", response_model=FleetOut, operation_id="uptime_fleet")
def fleet_uptime(range: Range = Query("24h"), _: Actor = Depends(require("viewer")), ws: int = Depends(current_workspace),
                 db: sqlite3.Connection = Depends(get_db)):
    """One row per server with a compact bar string; only heartbeat availability, the cheap and always-complete one."""
    span, bucket = svc.RANGES[range]
    until = int(time.time())
    since = until - span
    rows, observed, down = [], 0, 0
    for server in db.execute("SELECT * FROM servers WHERE workspace_id=? ORDER BY id", (ws,)).fetchall():
        data = svc.bars(db, ws, server, since, until, bucket)
        observed += data["observed_s"]
        down += data["down_s"]
        rows.append({"server_id": server["id"], "status": status_of(server), **data})
    return {"range": range, "since": since, "until": until, "bucket_s": bucket,
            "fleet_availability_pct": round((observed - down) * 100.0 / observed, 2) if observed else None, "servers": rows}
