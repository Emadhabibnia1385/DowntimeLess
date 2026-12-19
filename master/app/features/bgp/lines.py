"""Adding and removing one line (one A or AAAA record) of a fleet domain, as a signed-in owner and nothing else.

Both edits are narrow on purpose: only names that already end at one of the workspace's servers, only addresses of those
servers, never the last line of a name, never a name an automatic DNS rule manages, and a removal is checked against what
Cloudflare holds right now. Every change lands in the automation log."""
import json
import sqlite3
from typing import Any, Dict, List, Optional

import httpx

from ... import audit, failover
from ...errors import DLError
from ..credentials import service as credentials
from . import dns, domains, service



def _norm(value: Any) -> str:
    return value.strip().rstrip(".").lower() if isinstance(value, str) else ""


def _managed(db: sqlite3.Connection, ws: int, name: str) -> bool:
    for r in db.execute("SELECT config FROM automation_rules WHERE workspace_id=? AND kind='dns'", (ws,)):
        cfg = json.loads(r["config"])
        if name in (_norm(cfg.get("domain")), _norm(cfg.get("fallback"))):
            return True
    return False


def _named(db: sqlite3.Connection, ws: int, name: str) -> List[sqlite3.Row]:
    return db.execute("SELECT id, credential_id, zone_id, zone, record_id, name, type, content, proxied, ttl FROM dns_records "
                      "WHERE workspace_id=? AND name=?", (ws, name)).fetchall()


def _one(db: sqlite3.Connection, ws: int, line_id: int) -> Optional[sqlite3.Row]:
    return db.execute("SELECT id, credential_id, zone_id, zone, record_id, name, type, content, proxied, ttl FROM dns_records "
                      "WHERE workspace_id=? AND id=?", (ws, line_id)).fetchone()


def _owners(db: sqlite3.Connection, ws: int) -> Dict[str, Any]:
    servers = db.execute("SELECT id, name, alias, public_ip FROM servers WHERE workspace_id=?", (ws,)).fetchall()
    return service.owners_of(servers, service.extra_rows(db, ws))


def _fleet(db: sqlite3.Connection, ws: int, name: str, owners: Dict[str, Any]) -> bool:
    return any(d["name"] == name for d in dns.domains_of(dns.rows(db, ws), owners))


def _line(row: sqlite3.Row, owners: Dict[str, Any]) -> Dict[str, Any]:
    owner = owners.get(row["content"])
    return {"id": row["id"], "name": row["name"], "zone": row["zone"], "type": row["type"], "content": row["content"],
            "proxied": bool(row["proxied"]), "ttl": row["ttl"], "server_id": owner[0] if owner else None,
            "ip": row["content"] if owner else None}


def add(db: sqlite3.Connection, ws: int, user_id: int, name: str, ip: str) -> Dict[str, Any]:
    src = db.execute("SELECT credential_id FROM dns_source WHERE workspace_id=?", (ws,)).fetchone()
    if not src:
        raise DLError("bgp.no_source")
    name, address = _norm(name), service.clean_ip(ip)
    owners = _owners(db, ws)
    if address is None or address not in owners or not _fleet(db, ws, name, owners):
        raise DLError("bgp.line_invalid")
    same = _named(db, ws, name)
    kind = "AAAA" if ":" in address else "A"
    if any(r["type"] == "CNAME" for r in same):
        raise DLError("bgp.line_invalid")  # Cloudflare refuses an address next to an alias
    if any(r["type"] == kind and r["content"] == address for r in same):
        raise DLError("bgp.line_exists")
    if _managed(db, ws, name):
        raise DLError("bgp.line_managed")
    model = next((r for r in same if r["type"] in ("A", "AAAA")), same[0])
    _, token = credentials.secret(db, ws, src["credential_id"], ("cloudflare",))
    body = {"type": kind, "name": name, "content": address, "proxied": bool(model["proxied"]), "ttl": model["ttl"]}
    try:
        made = failover.cloud(token, model["zone_id"], "POST", json=body)
        record_id = made["id"]
        if not isinstance(record_id, str) or made.get("content") != address:
            raise failover.CloudError("unexpected answer")
    except domains.FAILURES:
        raise DLError("cloud.unavailable") from None
    cur = db.execute(
        "INSERT INTO dns_records (workspace_id, credential_id, zone_id, zone, record_id, name, type, content, proxied, ttl) "
        "VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT (workspace_id, record_id) DO UPDATE SET content=excluded.content",
        (ws, src["credential_id"], model["zone_id"], model["zone"], record_id, name, kind, address, 1 if body["proxied"] else 0, body["ttl"]))
    audit.record(db, ws, "bgp_line_add", "added a DNS line", server_id=owners[address][0],
                 detail={"name": name, "type": kind, "content": address, "zone": model["zone"], "record": record_id, "by": user_id})
    return _line(_one(db, ws, cur.lastrowid), owners)


def remove(db: sqlite3.Connection, ws: int, user_id: int, line_id: int) -> None:
    row = _one(db, ws, line_id)
    if not row:
        raise DLError("bgp.line_not_found")
    owners = _owners(db, ws)
    if not _fleet(db, ws, row["name"], owners):
        raise DLError("bgp.line_foreign")
    if db.execute("SELECT COUNT(*) FROM dns_records WHERE workspace_id=? AND name=?", (ws, row["name"])).fetchone()[0] <= 1:
        raise DLError("bgp.line_last")
    if _managed(db, ws, row["name"]):
        raise DLError("bgp.line_managed")
    _, token = credentials.secret(db, ws, row["credential_id"], ("cloudflare",))
    try:
        try:
            live = failover.cloud(token, row["zone_id"], "GET", "/" + row["record_id"])
        except httpx.HTTPStatusError as exc:
            if exc.response.status_code != 404:
                raise
            db.execute("DELETE FROM dns_records WHERE workspace_id=? AND id=?", (ws, line_id))
            raise DLError("bgp.line_stale") from None
        if (_norm(live.get("name")), live.get("type"), live.get("content")) != (row["name"], row["type"], row["content"]):
            raise DLError("bgp.line_stale")
        failover.cloud(token, row["zone_id"], "DELETE", "/" + row["record_id"])
    except domains.FAILURES:
        raise DLError("cloud.unavailable") from None
    db.execute("DELETE FROM dns_records WHERE workspace_id=? AND id=?", (ws, line_id))
    owner = owners.get(row["content"])
    audit.record(db, ws, "bgp_line_remove", "removed a DNS line", server_id=owner[0] if owner else None,
                 detail={"name": row["name"], "type": row["type"], "content": row["content"], "zone": row["zone"],
                         "record": row["record_id"], "by": user_id})
