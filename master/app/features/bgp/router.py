import sqlite3
import time

from fastapi import APIRouter, Depends

from ... import ratelimit
from ...db import get_db
from ...deps import Actor, current_workspace, require
from ...errors import DLError
from ...workspaces import server_row
from ..credentials import service as credentials
from ..credentials.router import owner
from . import dns, lines, service
from .schemas import BgpDns, BgpMap, IpIn, IpOut, LineIn, LineOut, SourceIn

router = APIRouter(prefix="/bgp", tags=["bgp"])


@router.get("", response_model=BgpMap, operation_id="bgp_map")
def read_map(_: Actor = Depends(require("viewer")), ws: int = Depends(current_workspace), db: sqlite3.Connection = Depends(get_db)):
    """Iran relays against foreign servers: every address, and which relay is joined to which foreign server right now."""
    return service.build(db, ws)


@router.post("/ips", response_model=IpOut, status_code=201, operation_id="bgp_add_ip")
def add_ip(body: IpIn, actor: Actor = Depends(require("admin")), ws: int = Depends(current_workspace),
           db: sqlite3.Connection = Depends(get_db)):
    """Declare one more public address of a server, so DNAT targets, tunnel peers and DNS records of it map to that server."""
    server = server_row(db, ws, body.server_id)
    ip = service.clean_ip(body.ip)
    if ip is None:
        raise DLError("bgp.ip_invalid")
    taken = db.execute("SELECT 1 FROM servers WHERE workspace_id=? AND public_ip=? UNION SELECT 1 FROM server_ips WHERE workspace_id=? AND ip=?",
                       (ws, ip, ws, ip)).fetchone()
    if taken:
        raise DLError("bgp.ip_exists")
    mine = db.execute("SELECT COUNT(*) FROM server_ips WHERE workspace_id=? AND server_id=?", (ws, server["id"])).fetchone()[0]
    total = db.execute("SELECT COUNT(*) FROM server_ips WHERE workspace_id=?", (ws,)).fetchone()[0]
    if mine >= service.MAX_IPS_PER_SERVER or total >= service.MAX_IPS:
        raise DLError("bgp.ip_limit")
    cur = db.execute("INSERT INTO server_ips (workspace_id, server_id, ip, label, created) VALUES (?,?,?,?,?)",
                     (ws, server["id"], ip, body.label.strip(), int(time.time())))
    return {"id": cur.lastrowid, "server_id": server["id"], "ip": ip, "label": body.label.strip()}


@router.delete("/ips/{ip_id}", status_code=204, operation_id="bgp_delete_ip")
def delete_ip(ip_id: int, _: Actor = Depends(require("admin")), ws: int = Depends(current_workspace),
              db: sqlite3.Connection = Depends(get_db)):
    if not db.execute("DELETE FROM server_ips WHERE id=? AND workspace_id=?", (ip_id, ws)).rowcount:
        raise DLError("bgp.ip_not_found")


@router.put("/dns/source", response_model=BgpDns, operation_id="bgp_dns_source")
def set_source(body: SourceIn, actor: Actor = Depends(owner), ws: int = Depends(current_workspace),
               db: sqlite3.Connection = Depends(get_db)):
    """Follow the records of one stored Cloudflare account (or none); the first read happens now, the next ones every ten minutes."""
    ratelimit.hit("bgp-dns:%s" % actor.user_id, 10, 60)
    old = db.execute("SELECT credential_id FROM dns_source WHERE workspace_id=?", (ws,)).fetchone()
    if body.credential_id is None:
        db.execute("DELETE FROM dns_records WHERE workspace_id=?", (ws,))
        db.execute("DELETE FROM dns_source WHERE workspace_id=?", (ws,))
        return dns.status(db, ws)
    credentials.row(db, ws, body.credential_id, ("cloudflare",))
    if old and old["credential_id"] != body.credential_id:
        db.execute("DELETE FROM dns_records WHERE workspace_id=?", (ws,))
    db.execute("INSERT INTO dns_source (workspace_id, credential_id) VALUES (?,?) ON CONFLICT (workspace_id) DO UPDATE SET "
               "credential_id=excluded.credential_id, synced_at=0, error='', zones=0, failed_zones=0", (ws, body.credential_id))
    return dns.sync(db, ws)


@router.post("/dns/sync", response_model=BgpDns, operation_id="bgp_dns_sync")
def sync_now(actor: Actor = Depends(owner), ws: int = Depends(current_workspace), db: sqlite3.Connection = Depends(get_db)):
    """Read the followed Cloudflare account again now (read-only)."""
    ratelimit.hit("bgp-dns:%s" % actor.user_id, 10, 60)
    return dns.sync(db, ws)


@router.post("/dns/lines", response_model=LineOut, status_code=201, operation_id="bgp_add_line")
def add_line(body: LineIn, actor: Actor = Depends(owner), ws: int = Depends(current_workspace),
             db: sqlite3.Connection = Depends(get_db)):
    """Point a fleet domain at one more address of the workspace's servers: creates one A or AAAA record in Cloudflare."""
    ratelimit.hit("bgp-line:%s" % actor.user_id, 20, 60)
    return lines.add(db, ws, actor.user_id, body.name, body.ip)


@router.delete("/dns/lines/{line_id}", status_code=204, operation_id="bgp_delete_line")
def delete_line(line_id: int, actor: Actor = Depends(owner), ws: int = Depends(current_workspace),
                db: sqlite3.Connection = Depends(get_db)):
    """Remove one line of a fleet domain from Cloudflare. Never the last line of a name, never one an automatic rule manages."""
    ratelimit.hit("bgp-line:%s" % actor.user_id, 20, 60)
    lines.remove(db, ws, actor.user_id, line_id)
