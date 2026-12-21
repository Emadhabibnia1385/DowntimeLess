"""The owner's Cloudflare DNS dashboard: read any zone of a stored token, and change one record at a time.

Every write is compared with what Cloudflare holds right before it runs (the confirm dialog's "before" must still be true),
refuses names an automation DNS rule manages and the last A/AAAA of a name that reaches one of the workspace's servers,
and lands in the automation log with the record before and after, so it can be rolled back. The token never does."""
import ipaddress
import json
import re
import sqlite3
import threading
import time
from typing import Any, Dict, List, Optional, Set, Tuple

from ... import audit
from ...automation import name_lock
from ...errors import DLError
from ..bgp import service as bgp
from ..credentials import service as credentials
from . import client
from .client import CfError

EDITABLE = ("A", "AAAA", "CNAME", "TXT", "MX")
PROXIABLE = ("A", "AAAA", "CNAME")
ADDRESS = ("A", "AAAA")
LOG_KINDS = ("cf_create", "cf_update", "cf_delete", "cf_rollback")
ID = re.compile(r"[a-f0-9]{32}")
LABEL = r"[a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9_])?"
NAME = re.compile(r"(\*|%s)(\.%s)*" % (LABEL, LABEL))
TARGET = re.compile(r"%s(\.%s)+" % (LABEL, LABEL))
COMPARED = ("type", "name", "content", "proxied", "ttl", "priority")
CODES = {"rejected": "rejected", "permission": "permission", "forbidden": "permission", "limited": "limited",
         "not_found": "not_found", "duplicate": "duplicate", "conflict": "conflict", "refused": "refused"}

_write = threading.Lock()  # one dashboard write at a time: the live check and the write must not interleave


def _norm(value: Any) -> str:
    return value.strip().rstrip(".").lower() if isinstance(value, str) else ""


def ids_ok(*values: str) -> None:
    if not all(ID.fullmatch(v or "") for v in values):
        raise DLError("cloudflare.id_invalid")


def token_of(db: sqlite3.Connection, ws: int, cid: int) -> str:
    return credentials.secret(db, ws, cid, ("cloudflare",))[1]


def failure(db: sqlite3.Connection, ws: int, cid: int, token: str, err: CfError) -> DLError:
    """The error the owner sees; a refused token also marks the credential, so its card says the same."""
    err = client.resolve(token, err)
    if err.kind in ("rejected", "permission"):
        db.execute("UPDATE credentials SET status=?, checked=? WHERE id=? AND workspace_id=?", (err.kind, int(time.time()), cid, ws))
    return DLError("cloudflare." + CODES.get(err.kind, "unreachable"))


def snap(r: Dict[str, Any]) -> Dict[str, Any]:
    kind = str(r.get("type") or "")
    ttl, prio = r.get("ttl"), r.get("priority")
    return {"type": kind, "name": _norm(r.get("name")), "content": str(r.get("content") or ""), "proxied": bool(r.get("proxied")),
            "ttl": ttl if isinstance(ttl, int) and 0 < ttl <= 86400 else 1,
            "priority": prio if kind == "MX" and isinstance(prio, int) else None, "comment": str(r.get("comment") or "")[:500]}


def same(a: Dict[str, Any], b: Dict[str, Any]) -> bool:
    return all(a.get(k) == b.get(k) for k in COMPARED)


def managed(db: sqlite3.Connection, ws: int) -> Tuple[Set[str], Set[str]]:
    """Names and record ids that automation DNS rules own."""
    names: Set[str] = set()
    records: Set[str] = set()
    for r in db.execute("SELECT config, state FROM automation_rules WHERE workspace_id=? AND kind='dns'", (ws,)):
        cfg, state = json.loads(r["config"]), json.loads(r["state"] or "{}")
        names.update(n for n in (_norm(cfg.get("domain")), _norm(cfg.get("fallback"))) if n)
        if isinstance(state.get("record"), str):
            records.add(state["record"])
    return names, records


def owners(db: sqlite3.Connection, ws: int) -> Dict[str, Any]:
    servers = db.execute("SELECT id, name, alias, public_ip FROM servers WHERE workspace_id=?", (ws,)).fetchall()
    return bgp.owners_of(servers, bgp.extra_rows(db, ws))


def _server(row: Optional[Dict[str, Any]], own: Dict[str, Any]) -> Optional[int]:
    if row and row["type"] in ADDRESS and row["content"] in own:
        return own[row["content"]][0]
    return None


def zone_list(db: sqlite3.Connection, ws: int, cid: int) -> List[Dict[str, Any]]:
    token = token_of(db, ws, cid)
    try:
        return client.zones(token)
    except CfError as err:
        raise failure(db, ws, cid, token, err) from None


def _zone(db: sqlite3.Connection, ws: int, cid: int, token: str, zone_id: str) -> str:
    try:
        found, _ = client.call(token, "GET", "/zones/%s" % zone_id)
    except CfError as err:
        raise failure(db, ws, cid, token, err) from None
    name = _norm(found.get("name") if isinstance(found, dict) else None)
    if not name:
        raise DLError("cloudflare.unreachable")
    return name


def record_out(r: Dict[str, Any], names: Set[str], records: Set[str], own: Dict[str, Any]) -> Dict[str, Any]:
    s = snap(r)
    return {**s, "id": r["id"], "proxiable": bool(r.get("proxiable")), "editable": s["type"] in EDITABLE,
            "managed": s["name"] in names or r["id"] in records, "server_id": _server(s, own)}


def records(db: sqlite3.Connection, ws: int, cid: int, zone_id: str, page: int, per_page: int, name: str,
            kind: Optional[str]) -> Dict[str, Any]:
    ids_ok(zone_id)
    token = token_of(db, ws, cid)
    zone = _zone(db, ws, cid, token, zone_id)
    params: Dict[str, Any] = {"page": page, "per_page": per_page, "order": "name", "direction": "asc"}
    if name.strip():
        params["name.contains"] = name.strip().lower()
    if kind:
        params["type"] = kind
    try:
        result, info = client.call(token, "GET", "/zones/%s/dns_records" % zone_id, params)
    except CfError as err:
        raise failure(db, ws, cid, token, err) from None
    names, recs = managed(db, ws)
    own = owners(db, ws)
    rows = [record_out(r, names, recs, own) for r in result or []
            if isinstance(r, dict) and isinstance(r.get("id"), str) and isinstance(r.get("name"), str)]
    total = info.get("total_count")
    pages = info.get("total_pages")
    return {"zone_id": zone_id, "zone": zone, "records": rows, "page": page, "per_page": per_page,
            "total": total if isinstance(total, int) else len(rows), "total_pages": max(1, pages if isinstance(pages, int) else 1)}


def full_name(name: str, zone: str) -> str:
    n = _norm(name)
    if n in ("", "@"):
        return zone
    if n != zone and not n.endswith("." + zone):
        n = n + "." + zone
    if len(n) > 253 or not NAME.fullmatch(n):
        raise DLError("cloudflare.record_invalid")
    return n


def clean(rec: Any, zone: str) -> Dict[str, Any]:
    """The body Cloudflare gets: a canonical name inside the zone and content checked for its type."""
    name, kind, content = full_name(rec.name, zone), rec.type, rec.content.strip()
    try:
        if kind == "A":
            content = str(ipaddress.IPv4Address(content))
        elif kind == "AAAA":
            content = ipaddress.IPv6Address(content).compressed
        elif kind in ("CNAME", "MX"):
            content = _norm(content)
            if not TARGET.fullmatch(content) or len(content) > 253 or (kind == "CNAME" and content == name):
                raise ValueError(content)
        elif not content.isprintable():
            raise ValueError("text")
    except ValueError:
        raise DLError("cloudflare.record_invalid") from None
    if (kind == "MX") != (rec.priority is not None) or not (rec.ttl == 1 or 60 <= rec.ttl <= 86400):
        raise DLError("cloudflare.record_invalid")
    proxied = bool(rec.proxied) and kind in PROXIABLE
    body = {"type": kind, "name": name, "content": content, "ttl": 1 if proxied else rec.ttl, "proxied": proxied}
    if kind == "MX":
        body["priority"] = rec.priority
    return body


def _guard_managed(db: sqlite3.Connection, ws: int, *rows: Optional[Dict[str, Any]], record_id: str = "") -> None:
    names, recs = managed(db, ws)
    if record_id in recs or any(r and r["name"] in names for r in rows):
        raise DLError("cloudflare.managed")


def _guard_last(db: sqlite3.Connection, ws: int, cid: int, token: str, zone_id: str, row: Dict[str, Any], record_id: str) -> None:
    """Refuse taking away the last A/AAAA of a name that reaches one of our servers (as on the BGP page)."""
    if row["type"] not in ADDRESS:
        return
    try:
        found, _ = client.call(token, "GET", "/zones/%s/dns_records" % zone_id, {"name.exact": row["name"], "per_page": 100})
    except CfError as err:
        raise failure(db, ws, cid, token, err) from None
    lines = [r for r in found or [] if isinstance(r, dict) and r.get("type") in ADDRESS]
    own = owners(db, ws)
    if any(r.get("content") in own for r in lines) and not [r for r in lines if r.get("id") != record_id]:
        raise DLError("cloudflare.last_line")


def _live(db: sqlite3.Connection, ws: int, cid: int, token: str, zone_id: str, record_id: str,
          expected: Dict[str, Any]) -> Dict[str, Any]:
    """The record as Cloudflare holds it now; it must still be what the owner saw."""
    try:
        found, _ = client.call(token, "GET", "/zones/%s/dns_records/%s" % (zone_id, record_id))
    except CfError as err:
        if err.kind == "not_found":
            raise DLError("cloudflare.stale") from None
        raise failure(db, ws, cid, token, err) from None
    if not isinstance(found, dict) or not same(snap(found), expected):
        raise DLError("cloudflare.stale")
    return found


def _send(db, ws, cid, token, method, path, body=None) -> Dict[str, Any]:
    try:
        result, _ = client.call(token, method, path, body=body)
    except CfError as err:
        if err.kind == "not_found":
            raise DLError("cloudflare.stale") from None
        raise failure(db, ws, cid, token, err) from None
    return result if isinstance(result, dict) else {}


def _log(db: sqlite3.Connection, ws: int, kind: str, user_id: int, cid: int, zone_id: str, zone: str, record_id: str,
         before: Optional[Dict[str, Any]], after: Optional[Dict[str, Any]], of: Optional[int] = None) -> None:
    row = after or before or {}
    own = owners(db, ws)
    detail = {"credential_id": cid, "zone_id": zone_id, "zone": zone, "record_id": record_id, "before": before, "after": after,
              "by": user_id}
    if of is not None:
        detail["of"] = of
    verb = {"cf_create": "created", "cf_update": "changed", "cf_delete": "deleted", "cf_rollback": "rolled back"}[kind]
    audit.record(db, ws, kind, "cloudflare: %s %s %s" % (verb, row.get("type", ""), row.get("name", "")),
                 server_id=_server(after, own) or _server(before, own), detail=detail)


def create(db: sqlite3.Connection, ws: int, user_id: int, cid: int, zone_id: str, rec: Any) -> Dict[str, Any]:
    ids_ok(zone_id)
    token = token_of(db, ws, cid)
    zone = _zone(db, ws, cid, token, zone_id)
    body = clean(rec, zone)
    _guard_managed(db, ws, body)
    with name_lock(body["name"]), _write:
        made = _send(db, ws, cid, token, "POST", "/zones/%s/dns_records" % zone_id, body)
        if not isinstance(made.get("id"), str):
            raise DLError("cloudflare.unreachable")
        _log(db, ws, "cf_create", user_id, cid, zone_id, zone, made["id"], None, snap(made))
    names, recs = managed(db, ws)
    return record_out(made, names, recs, owners(db, ws))


def update(db: sqlite3.Connection, ws: int, user_id: int, cid: int, zone_id: str, record_id: str, expected: Dict[str, Any],
           rec: Any) -> Dict[str, Any]:
    ids_ok(zone_id, record_id)
    token = token_of(db, ws, cid)
    zone = _zone(db, ws, cid, token, zone_id)
    body = clean(rec, zone)
    _guard_managed(db, ws, {"name": _norm(expected.get("name"))}, body, record_id=record_id)
    if expected.get("type") not in EDITABLE:
        raise DLError("cloudflare.type_locked")
    with name_lock(_norm(expected.get("name"))), _write:
        before = snap(_live(db, ws, cid, token, zone_id, record_id, expected))
        if body["name"] != before["name"] or body["type"] not in ADDRESS:
            _guard_last(db, ws, cid, token, zone_id, before, record_id)
        made = _send(db, ws, cid, token, "PATCH", "/zones/%s/dns_records/%s" % (zone_id, record_id), body)
        _log(db, ws, "cf_update", user_id, cid, zone_id, zone, record_id, before, snap(made))
    names, recs = managed(db, ws)
    return record_out({**made, "id": record_id}, names, recs, owners(db, ws))


def delete(db: sqlite3.Connection, ws: int, user_id: int, cid: int, zone_id: str, record_id: str, expected: Dict[str, Any]) -> None:
    ids_ok(zone_id, record_id)
    token = token_of(db, ws, cid)
    zone = _zone(db, ws, cid, token, zone_id)
    _guard_managed(db, ws, {"name": _norm(expected.get("name"))}, record_id=record_id)
    if expected.get("type") not in EDITABLE:
        raise DLError("cloudflare.type_locked")
    with name_lock(_norm(expected.get("name"))), _write:
        before = snap(_live(db, ws, cid, token, zone_id, record_id, expected))
        _guard_last(db, ws, cid, token, zone_id, before, record_id)
        _send(db, ws, cid, token, "DELETE", "/zones/%s/dns_records/%s" % (zone_id, record_id))
        _log(db, ws, "cf_delete", user_id, cid, zone_id, zone, record_id, before, None)


def _rolled(db: sqlite3.Connection, ws: int) -> Set[int]:
    return {r[0] for r in db.execute("SELECT json_extract(detail, '$.of') FROM automation_log WHERE workspace_id=? AND kind='cf_rollback'",
                                     (ws,)) if isinstance(r[0], int)}


def log(db: sqlite3.Connection, ws: int, before: Optional[int], limit: int) -> List[Dict[str, Any]]:
    rows = db.execute("SELECT id, ts, kind, detail FROM automation_log WHERE workspace_id=? AND kind IN (?,?,?,?) "
                      "AND (? IS NULL OR id<?) ORDER BY id DESC LIMIT ?", (ws, *LOG_KINDS, before, before, limit)).fetchall()
    done = _rolled(db, ws)
    out = []
    for r in rows:
        d = json.loads(r["detail"])
        out.append({"id": r["id"], "ts": r["ts"], "kind": r["kind"], "credential_id": d.get("credential_id", 0),
                    "zone_id": d.get("zone_id", ""), "zone": d.get("zone", ""), "record_id": d.get("record_id", ""),
                    "before": d.get("before"), "after": d.get("after"), "of": d.get("of"), "rolled_back": r["id"] in done})
    return out


def rollback(db: sqlite3.Connection, ws: int, user_id: int, log_id: int) -> None:
    """Put back the before-state of one logged change, after checking Cloudflare still holds its after-state."""
    row = db.execute("SELECT detail FROM automation_log WHERE workspace_id=? AND id=? AND kind IN (?,?,?,?)",
                     (ws, log_id, *LOG_KINDS)).fetchone()
    if not row:
        raise DLError("cloudflare.log_not_found")
    d = json.loads(row["detail"])
    cid, zone_id, zone, record_id = d.get("credential_id"), d.get("zone_id", ""), d.get("zone", ""), d.get("record_id", "")
    before, after = d.get("before"), d.get("after")
    if not isinstance(cid, int) or (before is None and after is None):
        raise DLError("cloudflare.log_not_found")
    ids_ok(zone_id, record_id)
    token = token_of(db, ws, cid)
    _guard_managed(db, ws, before, after, record_id=record_id)
    with name_lock(_norm((after or before)["name"])), _write:
        if log_id in _rolled(db, ws):
            raise DLError("cloudflare.rolled_back")
        path = "/zones/%s/dns_records" % zone_id
        if after is not None:
            _live(db, ws, cid, token, zone_id, record_id, after)
            if before is None or before["name"] != after["name"] or before["type"] not in ADDRESS:
                _guard_last(db, ws, cid, token, zone_id, after, record_id)
            if before is None:
                _send(db, ws, cid, token, "DELETE", "%s/%s" % (path, record_id))
                _log(db, ws, "cf_rollback", user_id, cid, zone_id, zone, record_id, after, None, log_id)
                return
            body = {k: before[k] for k in ("type", "name", "content", "ttl", "proxied")}
            if before["type"] == "MX":
                body["priority"] = before["priority"]
            made = _send(db, ws, cid, token, "PATCH", "%s/%s" % (path, record_id), body)
            _log(db, ws, "cf_rollback", user_id, cid, zone_id, zone, record_id, after, snap(made), log_id)
            return
        try:
            twins, _ = client.call(token, "GET", path, {"name.exact": before["name"], "type": before["type"], "per_page": 100})
        except CfError as err:
            raise failure(db, ws, cid, token, err) from None
        if any(isinstance(r, dict) and same(snap(r), before) for r in twins or []):
            raise DLError("cloudflare.duplicate")
        body = {k: before[k] for k in ("type", "name", "content", "ttl", "proxied")}
        if before["type"] == "MX":
            body["priority"] = before["priority"]
        if before.get("comment"):
            body["comment"] = before["comment"]
        made = _send(db, ws, cid, token, "POST", path, body)
        if not isinstance(made.get("id"), str):
            raise DLError("cloudflare.unreachable")
        _log(db, ws, "cf_rollback", user_id, cid, zone_id, zone, made["id"], None, snap(made), log_id)
