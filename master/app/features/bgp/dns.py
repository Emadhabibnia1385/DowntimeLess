"""The Cloudflare records behind the fleet's domains: a snapshot kept fresh in the background and read by every role.

The owner picks one stored Cloudflare credential as the source. Every ten minutes (and on demand) its zones are read, read-only,
into `dns_records`; the BGP map then shows which relay sits behind which domain. A zone that fails keeps its last snapshot."""
import logging
import time
from concurrent.futures import ThreadPoolExecutor
from typing import Any, Dict, List, Optional, Tuple

from ... import failover
from ...db import connect
from ...errors import DLError
from ..credentials import service as credentials
from . import domains

log = logging.getLogger("downtimeless.bgp")

INTERVAL_S = 600
MAX_RECORDS = 3000
MAX_DOMAINS = 400
Owners = Dict[str, Tuple[int, str, str, Optional[int]]]


def status(db, ws: int) -> Dict[str, Any]:
    src = db.execute(
        "SELECT s.credential_id, s.synced_at, s.error, s.zones, s.failed_zones, c.label FROM dns_source s "
        "JOIN credentials c ON c.id=s.credential_id WHERE s.workspace_id=? AND c.workspace_id=s.workspace_id", (ws,)).fetchone()
    records = db.execute("SELECT COUNT(*) FROM dns_records WHERE workspace_id=?", (ws,)).fetchone()[0]
    if not src:
        return {"credential_id": None, "label": "", "synced_at": 0, "error": "", "zones": 0, "failed_zones": 0, "records": records}
    return {"credential_id": src["credential_id"], "label": src["label"], "synced_at": src["synced_at"], "error": src["error"],
            "zones": src["zones"], "failed_zones": src["failed_zones"], "records": records}


def _name(value: str) -> str:
    return value.strip().rstrip(".").lower()


def _keep(db, ws: int, cid: int, zone: Dict[str, str], recs: List[Dict[str, Any]], room: int) -> int:
    """Replace one zone's rows by what Cloudflare answered; returns how many were stored."""
    db.execute("DELETE FROM dns_records WHERE workspace_id=? AND zone_id=?", (ws, zone["id"]))
    stored = 0
    for r in recs:
        if stored >= room:
            break
        rid, name, content = r.get("id"), r.get("name"), r.get("content")
        if not (isinstance(rid, str) and isinstance(name, str) and isinstance(content, str)) or r.get("type") not in domains.TYPES:
            continue
        ttl = r.get("ttl")
        db.execute(
            "INSERT INTO dns_records (workspace_id, credential_id, zone_id, zone, record_id, name, type, content, proxied, ttl) "
            "VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT (workspace_id, record_id) DO UPDATE SET credential_id=excluded.credential_id, "
            "zone_id=excluded.zone_id, zone=excluded.zone, name=excluded.name, type=excluded.type, content=excluded.content, "
            "proxied=excluded.proxied, ttl=excluded.ttl",
            (ws, cid, zone["id"], zone["name"], rid, _name(name), r["type"], content.strip(), 1 if r.get("proxied") else 0,
             ttl if isinstance(ttl, int) and ttl > 0 else 1))
        stored += 1
    return stored


def sync(db, ws: int, now: Optional[int] = None) -> Dict[str, Any]:
    """Read the source account once. Cloudflare trouble is recorded in the status (never raised, never with the token)."""
    now = now or int(time.time())
    src = db.execute("SELECT credential_id FROM dns_source WHERE workspace_id=?", (ws,)).fetchone()
    if not src:
        raise DLError("bgp.no_source")
    cid = src["credential_id"]
    _, token = credentials.secret(db, ws, cid, ("cloudflare",))
    try:
        zlist = failover.zones(token)[:domains.MAX_ZONES]
    except domains.FAILURES as exc:
        db.execute("UPDATE dns_source SET error=? WHERE workspace_id=?", (domains.classify(exc), ws))
        return status(db, ws)
    with ThreadPoolExecutor(max_workers=domains.WORKERS) as pool:
        done = list(pool.map(lambda z: domains.read_zone(token, z), zlist))
    errors: Dict[str, int] = {}
    db.execute("BEGIN IMMEDIATE")
    try:
        room = MAX_RECORDS
        for zone, recs, err in done:
            if recs is None:
                errors[err] = errors.get(err, 0) + 1  # keeps the zone's older rows
            else:
                room -= _keep(db, ws, cid, zone, recs, room)
        gone = {r[0] for r in db.execute("SELECT DISTINCT zone_id FROM dns_records WHERE workspace_id=?", (ws,))} - {z["id"] for z in zlist}
        for zone_id in gone:
            db.execute("DELETE FROM dns_records WHERE workspace_id=? AND zone_id=?", (ws, zone_id))
        worst = max(errors, key=errors.get) if errors else ""
        db.execute("UPDATE dns_source SET synced_at=?, error=?, zones=?, failed_zones=? WHERE workspace_id=?",
                   (now, worst, len(zlist), sum(errors.values()), ws))
        db.execute("COMMIT")
    except Exception:
        db.execute("ROLLBACK")
        raise
    return status(db, ws)


def rows(db, ws: int) -> List[Any]:
    return db.execute("SELECT id, zone, name, type, content, proxied, ttl FROM dns_records WHERE workspace_id=? ORDER BY name, type, content, id",
                      (ws,)).fetchall()


def _target(content: str, owners: Owners, addr: Dict[str, str]) -> Optional[str]:
    """The address a record finally points at when a server owns it: its own content, or through aliases (three hops at most)."""
    for _ in range(3):
        if content in owners:
            return content
        nxt = addr.get(_name(content))
        if not nxt or nxt == content:
            return None
        content = nxt
    return content if content in owners else None


def domains_of(found: List[Any], owners: Owners) -> List[Dict[str, Any]]:
    """The fleet's domains: every name with at least one line that ends at one of the workspace's servers."""
    addr = {r["name"]: r["content"] for r in found if r["type"] in ("A", "AAAA")}
    groups: Dict[str, List[Any]] = {}
    for r in found:
        groups.setdefault(r["name"], []).append(r)
    out = []
    for name, group in sorted(groups.items()):
        lines = []
        for r in group:
            ip = _target(r["content"], owners, addr)
            lines.append({"id": r["id"], "type": r["type"], "content": r["content"], "proxied": bool(r["proxied"]), "ttl": r["ttl"],
                          "server_id": owners[ip][0] if ip else None, "ip": ip})
        if any(line["server_id"] is not None for line in lines):
            out.append({"name": name, "zone": group[0]["zone"], "proxied": any(line["proxied"] for line in lines), "lines": lines})
    return out[:MAX_DOMAINS]


def sync_due(now: Optional[int] = None) -> int:
    """Refresh every workspace whose snapshot is older than the interval; returns how many were read."""
    now = now or int(time.time())
    db = connect()
    try:
        due = db.execute(  # ws: probe_queue - the scheduler's own queue; each sync then runs inside its workspace
            "SELECT workspace_id FROM dns_source WHERE synced_at<?", (now - INTERVAL_S,)).fetchall()
        done = 0
        for (ws,) in due:
            try:
                sync(db, ws, now)
                done += 1
            except Exception:
                log.error("dns sync failed for workspace %s", ws)
        return done
    finally:
        db.close()


def run(app, stop) -> None:
    while not stop.wait(60):
        try:
            sync_due()
        except Exception:
            log.error("dns sync scheduling failed")
