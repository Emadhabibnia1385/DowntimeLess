import sqlite3
import time

import httpx
from fastapi import APIRouter, Depends

from ... import failover, ratelimit
from ...db import get_db
from ...deps import Actor, current_workspace, require
from ...errors import DLError
from ...workspaces import server_row
from ..credentials import service as credentials
from ..credentials.router import owner
from . import domains, service
from .schemas import BgpMap, DomainsOut, IpIn, IpOut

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


@router.get("/domains/{credential_id}", response_model=DomainsOut, operation_id="bgp_domains")
def read_domains(credential_id: int, actor: Actor = Depends(owner), ws: int = Depends(current_workspace),
                 db: sqlite3.Connection = Depends(get_db)):
    """The Cloudflare records of one stored token, each matched to the server behind it. Read-only; cached for two minutes."""
    ratelimit.hit("bgp-domains:%s" % actor.user_id, 10, 60)
    _, secret = credentials.secret(db, ws, credential_id, ("cloudflare",))
    servers = db.execute("SELECT id, name, alias, public_ip FROM servers WHERE workspace_id=?", (ws,)).fetchall()
    owners = service.owners_of(servers, service.extra_rows(db, ws))
    names = {s["id"]: s["alias"] or s["name"] for s in servers}
    try:
        return domains.fetch(secret, ws, credential_id, owners, names)
    except (httpx.HTTPError, failover.CloudError, KeyError, TypeError, ValueError):
        raise DLError("cloud.unavailable") from None
