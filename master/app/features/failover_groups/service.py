"""DNS failover groups: one Cloudflare record served by a main server, with up to three ordered backups.

Same safety as the per-server DNS rule (`app/failover.py`): a server is down or up only when two online relays agree, every
write is preceded by a saved intent and read back on the next tick, a record changed by someone else is left alone, and the
number of switches per window is capped. A group only ever PATCHes the content of the one record it enrolled, and only to an
address of one of its own servers; it never creates or deletes a record.

Stable contract (called by other features, do not rename): list_groups, save_group, delete_group.
"""
import ipaddress
import json
import logging
import re
import sqlite3
import time
from html import escape
from typing import Any, Callable, Dict, List, Optional, Tuple

import httpx
from pydantic import BaseModel, Field, ValidationError, field_validator

from ... import audit, failover
from ...automation import name_lock, recipients
from ...errors import DLError
from ...workspaces import member_role, server_row
from ..credentials import service as credentials
from ..datapath import service as datapath
from ..settings.router import thresholds

log = logging.getLogger("dl.groups")
MAX_GROUPS = 20
MAX_BACKUPS = 3
DOWN_CHOICES = (60, 120, 180, 300, 600)
BACK_CHOICES = (60, 120, 300, 600, 900, 1800)
MAX_SWITCHES = 4  # per window: a group that switches more often than this is flapping and waits for a person
WINDOW_S = failover.REMOVAL_WINDOW_S
RETRY_S = failover.RETRY_S
ZONE = re.compile(r"[a-f0-9]{32}")
DOMAIN = re.compile(r"[a-z0-9_]([a-z0-9-_]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+")
CLOUD_FAILURES = (httpx.HTTPError, failover.CloudError, KeyError, TypeError, ValueError)
LOG_KIND = "auto_group"


class GroupIn(BaseModel):
    credential_id: int = Field(gt=0)
    zone_id: str = Field(max_length=64)
    name: str = Field(max_length=253)
    record_type: str = "A"
    main_server_id: int = Field(gt=0)
    backup_server_ids: List[int] = Field(min_length=1, max_length=MAX_BACKUPS)
    down_after_s: int = 120
    back_after_s: int = 300
    switch_back: bool = True
    enabled: bool = True
    port: int = Field(default=443, ge=1, le=65535)

    @field_validator("name")
    @classmethod
    def _name(cls, v: str) -> str:
        v = v.strip().lower().rstrip(".")
        if not DOMAIN.fullmatch(v):
            raise ValueError("name")
        return v

    @field_validator("zone_id")
    @classmethod
    def _zone(cls, v: str) -> str:
        v = v.strip()
        if not ZONE.fullmatch(v):
            raise ValueError("zone")
        return v


def parse(data: Dict[str, Any]) -> GroupIn:
    try:
        g = GroupIn(**{k: v for k, v in data.items() if k in GroupIn.model_fields})
    except (ValidationError, TypeError):
        raise DLError("group.invalid") from None
    ids = [g.main_server_id, *g.backup_server_ids]
    if (g.record_type not in ("A", "AAAA") or len(set(ids)) != len(ids) or g.down_after_s not in DOWN_CHOICES
            or g.back_after_s not in BACK_CHOICES or not all(isinstance(i, int) and i > 0 for i in ids)):
        raise DLError("group.invalid")
    return g


def spacing(down_after_s: int) -> int:
    """How far apart a relay's three probes must be. The 1-minute choice shortens it; two relays must still agree."""
    return 20 if down_after_s < 120 else 40


# ---- reading -----------------------------------------------------------------------------------------------------

def addresses_of(db: sqlite3.Connection, ws: int, server: sqlite3.Row, record_type: str) -> List[str]:
    """Every public address of the record's family: the main IP first, then the server's added addresses."""
    family = 6 if record_type == "AAAA" else 4
    extra = [r["ip"] for r in db.execute("SELECT ip FROM server_ips WHERE workspace_id=? AND server_id=? ORDER BY id",
                                         (ws, server["id"]))]
    out: List[str] = []
    for raw in [server["public_ip"], *extra]:
        try:
            ip = ipaddress.ip_address((raw or "").strip())
        except ValueError:
            continue
        if ip.version == family and ip.is_global and not ip.is_multicast and str(ip) not in out:
            out.append(str(ip))
    return out


def address_of(db: sqlite3.Connection, ws: int, server: sqlite3.Row, record_type: str) -> Optional[str]:
    """The first public address of the record's family."""
    found = addresses_of(db, ws, server, record_type)
    return found[0] if found else None


def _pick(addresses: List[str], home: str, main: bool) -> str:
    """The address a member serves this group from: the main server keeps the address its record had when the group was
    saved (one of its added IPs, to spread names over a server's addresses), every other server its first address."""
    if main and home in addresses:
        return home
    return addresses[0] if addresses else ""


def _row(db: sqlite3.Connection, ws: int, gid: int) -> sqlite3.Row:
    row = db.execute("SELECT * FROM failover_groups WHERE id=? AND workspace_id=?", (gid, ws)).fetchone()
    if not row:
        raise DLError("group.not_found")
    return row


def _member_ids(db: sqlite3.Connection, ws: int, gid: int) -> List[int]:
    return [r["server_id"] for r in db.execute(
        "SELECT server_id FROM failover_group_servers WHERE workspace_id=? AND group_id=? ORDER BY position", (ws, gid))]


def _members(db: sqlite3.Connection, ws: int, ids: List[int], record_type: str, state: Dict[str, Any]) -> List[Dict[str, Any]]:
    out = []
    for pos, sid in enumerate(ids):
        s = server_row(db, ws, sid)
        addresses = addresses_of(db, ws, s, record_type)
        out.append({"server_id": sid, "name": s["alias"] or s["name"], "position": pos, "role": s["role"],
                    "address": _pick(addresses, state.get("home", ""), pos == 0), "addresses": addresses,
                    "health": state.get("health", {}).get(str(sid), "unknown"),
                    "data": state.get("data", {}).get(str(sid), "unknown")})
    return out


def _by_address(members: List[Dict[str, Any]]) -> Dict[str, Dict[str, Any]]:
    """Any address of a member names that member, so a record on a server's added IP is still that server's."""
    out: Dict[str, Dict[str, Any]] = {}
    for m in members:
        for a in m.get("addresses") or [m["address"]]:
            if a:
                out.setdefault(a, m)
    return out


def group_out(db: sqlite3.Connection, ws: int, row: sqlite3.Row) -> Dict[str, Any]:
    state = json.loads(row["state"])
    ids = _member_ids(db, ws, row["id"])
    members = _members(db, ws, ids, row["record_type"], state)
    current = state.get("current", "")
    by_addr = {a: m["server_id"] for a, m in _by_address(members).items()}
    return {
        "id": row["id"], "credential_id": row["credential_id"], "zone_id": row["zone_id"], "name": row["name"],
        "record_type": row["record_type"], "port": row["port"], "main_server_id": ids[0] if ids else 0,
        "backup_server_ids": ids[1:], "down_after_s": row["down_after_s"], "back_after_s": row["back_after_s"],
        "switch_back": bool(row["switch_back"]), "enabled": bool(row["enabled"]),
        "status": state.get("status", "ready") if row["enabled"] else "paused",
        "current_address": current, "current_server_id": by_addr.get(current), "members": members,
        "last_switch": state.get("last_switch"), "switches": len([t for t in state.get("changes", []) if t > time.time() - WINDOW_S]),
        "created": row["created"], "updated": row["updated"],
    }


def list_groups(db: sqlite3.Connection, ws: int) -> List[Dict[str, Any]]:
    rows = db.execute("SELECT * FROM failover_groups WHERE workspace_id=? ORDER BY id", (ws,)).fetchall()
    return [group_out(db, ws, r) for r in rows]


# ---- enrolling ---------------------------------------------------------------------------------------------------

def _servers(db: sqlite3.Connection, ws: int, g: GroupIn) -> List[Dict[str, Any]]:
    out = []
    for sid in [g.main_server_id, *g.backup_server_ids]:
        s = server_row(db, ws, sid)
        addresses = addresses_of(db, ws, s, g.record_type)
        if not addresses:
            raise DLError("group.no_ip")
        out.append({"server_id": sid, "name": s["alias"] or s["name"], "address": addresses[0], "addresses": addresses})
    if len({m["server_id"] for m in out}) != len(out):
        raise DLError("group.invalid")
    return out


def _record(g: GroupIn, token: str, addresses: List[str]) -> Dict[str, Any]:
    """The one record this group may change, read from Cloudflare now."""
    try:
        names = failover.inventory(g.zone_id, token)
    except CLOUD_FAILURES:
        raise DLError("cloud.unavailable") from None
    rows = names.get(g.name, [])
    same = [r for r in rows if r["type"] == g.record_type]
    if len(same) != 1 or any(r["type"] == "CNAME" for r in rows):
        raise DLError("group.record_unsafe")
    if same[0]["content"] not in addresses:
        raise DLError("group.record_foreign")
    return same[0]


def _check_free(db: sqlite3.Connection, ws: int, record_id: str, exclude: int) -> None:
    for other in db.execute("SELECT state FROM automation_rules WHERE workspace_id=? AND kind='dns'", (ws,)):
        if json.loads(other["state"]).get("record") == record_id:
            raise DLError("rule.dns_managed")
    if db.execute("SELECT 1 FROM failover_groups WHERE workspace_id=? AND record_id=? AND id<>?", (ws, record_id, exclude)).fetchone():
        raise DLError("rule.dns_managed")


def _prepare(db: sqlite3.Connection, ws: int, data: Dict[str, Any], exclude: int = 0):
    g = parse(data)
    members = _servers(db, ws, g)
    _, token = credentials.secret(db, ws, g.credential_id, ("cloudflare",))
    rec = _record(g, token, [a for m in members for a in m["addresses"]])
    _check_free(db, ws, rec["id"], exclude)
    if rec["content"] in members[0]["addresses"]:
        members[0]["address"] = rec["content"]  # the main serves this name from the address its record has now
    return g, members, rec


def preview(db: sqlite3.Connection, ws: int, data: Dict[str, Any], now: Optional[int] = None) -> Dict[str, Any]:
    """Dry run: the record as Cloudflare has it, and the content it would get if the server it points at went down now."""
    now = now or int(time.time())
    gid = int(data.get("id") or 0)
    if gid:
        _row(db, ws, gid)
    g, members, rec = _prepare(db, ws, data, gid)
    for m in members:
        m["health"] = failover.verdict(db, ws, m["address"], g.port, now, spacing(g.down_after_s))
    current = rec["content"]
    nxt = next((m for m in members[1:] if m["address"] != current and m["health"] == "up"), None)
    if current != members[0]["address"]:
        nxt = members[0] if g.switch_back else nxt
    return {"record": {"name": g.name, "type": rec["type"], "content": current, "ttl": rec.get("ttl"), "proxied": bool(rec.get("proxied")),
                       "zone_id": g.zone_id},
            "current_server_id": next((m["server_id"] for m in members if m["address"] == current), None),
            "members": [{**m, "position": i, "role": ""} for i, m in enumerate(members)],
            "next_server_id": nxt["server_id"] if nxt else None, "next_address": nxt["address"] if nxt else "",
            "writes": [] if not nxt else [{"op": "PATCH", "record_id": rec["id"], "field": "content", "from": current, "to": nxt["address"]}]}


def save_group(db: sqlite3.Connection, ws: int, actor: Any, data: Dict[str, Any]) -> Dict[str, Any]:
    """Create a group, or update the group named by data['id']. The record is enrolled again from Cloudflare every time."""
    if getattr(actor, "role", "") != "owner" or not getattr(actor, "user_id", None):
        raise DLError("auth.forbidden")
    gid = int(data.get("id") or 0)
    old = _row(db, ws, gid) if gid else None
    if not old and db.execute("SELECT COUNT(*) FROM failover_groups WHERE workspace_id=?", (ws,)).fetchone()[0] >= MAX_GROUPS:
        raise DLError("group.limit")
    g, members, rec = _prepare(db, ws, data, gid)
    now = int(time.time())
    keep = json.loads(old["state"]) if old else {}
    if keep.get("intent"):
        raise DLError("group.busy")
    state = {"record": rec["id"], "original": failover.payload(rec), "current": rec["content"], "home": members[0]["address"],
             "changes": keep.get("changes", []), "last_switch": keep.get("last_switch"), "status": "ready"}
    values = (actor.user_id, g.credential_id, g.zone_id, g.name, g.record_type, rec["id"], g.port, g.down_after_s, g.back_after_s,
              int(g.switch_back), int(g.enabled), json.dumps(state))
    if old:
        db.execute("UPDATE failover_groups SET owner_id=?, credential_id=?, zone_id=?, name=?, record_type=?, record_id=?, port=?, "
                   "down_after_s=?, back_after_s=?, switch_back=?, enabled=?, state=?, updated=? WHERE id=? AND workspace_id=?",
                   (*values, now, gid, ws))
        db.execute("DELETE FROM failover_group_servers WHERE workspace_id=? AND group_id=?", (ws, gid))
    else:
        gid = db.execute(
            "INSERT INTO failover_groups (workspace_id, owner_id, credential_id, zone_id, name, record_type, record_id, port, "
            "down_after_s, back_after_s, switch_back, enabled, state, created, updated) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (ws, *values, now, now)).lastrowid
    for pos, m in enumerate(members):
        db.execute("INSERT INTO failover_group_servers (workspace_id, group_id, server_id, position) VALUES (?,?,?,?)",
                   (ws, gid, m["server_id"], pos))
    audit.record(db, ws, LOG_KIND, "failover group %s: %s %s" % ("updated" if old else "added", g.record_type, g.name),
                 g.main_server_id, None, {"group": gid, "record": rec["content"], "servers": [m["server_id"] for m in members],
                                          "down_after_s": g.down_after_s, "back_after_s": g.back_after_s,
                                          "switch_back": g.switch_back, "enabled": g.enabled})
    return group_out(db, ws, _row(db, ws, gid))


def delete_group(db: sqlite3.Connection, ws: int, actor: Any, gid: int) -> None:
    """Forget the group. The record stays exactly as it is now; the log says where it points."""
    if getattr(actor, "role", "") != "owner":
        raise DLError("auth.forbidden")
    row = _row(db, ws, gid)
    state = json.loads(row["state"])
    db.execute("DELETE FROM failover_groups WHERE id=? AND workspace_id=?", (gid, ws))
    audit.record(db, ws, LOG_KIND, "failover group removed: %s" % row["name"], None, None,
                 {"group": gid, "record_left_at": state.get("current", "")})


def member_addresses(db: sqlite3.Connection, ws: int, gid: int) -> List[Tuple[int, str]]:
    """(server id, address) of every server of the group, in order, each at the address it serves the group from."""
    g = db.execute("SELECT record_type, state FROM failover_groups WHERE id=? AND workspace_id=?", (gid, ws)).fetchone()
    if not g:
        return []
    home = json.loads(g["state"] or "{}").get("home", "")
    out = []
    for pos, sid in enumerate(_member_ids(db, ws, gid)):
        s = db.execute("SELECT * FROM servers WHERE id=? AND workspace_id=?", (sid, ws)).fetchone()
        ip = _pick(addresses_of(db, ws, s, g["record_type"]), home, pos == 0) if s else ""
        if ip:
            out.append((sid, ip))
    return out


def probe_targets(db: sqlite3.Connection, ws: int):
    """(address, port) of every server of an enabled group, so the relays probe them. A main server with the IP check on is
    probed on all its addresses: the IP check moves a name only to an address the relays see up."""
    for g in db.execute("SELECT id, port, record_type FROM failover_groups WHERE workspace_id=? AND enabled=1", (ws,)).fetchall():
        for _, ip in member_addresses(db, ws, g["id"]):
            yield ip, g["port"]
        main = db.execute("SELECT s.* FROM servers s JOIN failover_group_servers f ON f.server_id=s.id AND f.workspace_id=s.workspace_id "
                          "WHERE f.workspace_id=? AND f.group_id=? AND f.position=0 AND s.ipcheck_on=1", (ws, g["id"])).fetchone()
        for ip in addresses_of(db, ws, main, g["record_type"]) if main else []:
            yield ip, g["port"]


# ---- the engine --------------------------------------------------------------------------------------------------

def _spare(state: Dict[str, Any], now: int) -> bool:
    state["changes"] = [t for t in state.get("changes", []) if t > now - WINDOW_S]
    return len(state["changes"]) < MAX_SWITCHES


def _track(state: Dict[str, Any], sid: int, verdict: str, now: int) -> None:
    """Remember since when each server has been seen down or up by the relays; 'unknown' forgets both."""
    health, since = state.setdefault("health", {}), state.setdefault("since", {})
    key = str(sid)
    if health.get(key) != verdict:
        since[key] = now
    health[key] = verdict


def _held(state: Dict[str, Any], sid: int, verdict: str, seconds: int, now: int) -> bool:
    key = str(sid)
    return state.get("health", {}).get(key) == verdict and now - state.get("since", {}).get(key, now) >= seconds


WORDS = {
    "main_down": "سرور اصلی از دسترس خارج شد",
    "active_down": "سرور فعلی از دسترس خارج شد",
    "main_back": "سرور اصلی دوباره پایدار شد",
    "ip_bad": "یک اپراتور روی این IP بسته‌ها را دور می‌ریزد",
}


def evaluate(db: sqlite3.Connection, ws: int, g: sqlite3.Row, token: str, now: int,
             notify: Callable[[str], None] = lambda text: None) -> str:
    """One look at one group. Returns its status; changes the record at most once."""
    state = json.loads(g["state"])

    def save() -> None:
        db.execute("UPDATE failover_groups SET state=?, updated=? WHERE id=? AND workspace_id=?", (json.dumps(state), now, g["id"], ws))

    def done(code: str) -> str:
        state["status"] = code
        save()
        return code

    ids = _member_ids(db, ws, g["id"])
    members = _members(db, ws, ids, g["record_type"], state)
    by_addr = _by_address(members)
    names = failover.inventory(g["zone_id"], token)
    rows = [r for r in names.get(g["name"], []) if r["id"] == state.get("record") and r["type"] == g["record_type"]]
    if len(rows) != 1 or {**failover.payload(rows[0]), "content": state["original"]["content"]} != state["original"]:
        return done("conflict")
    content = rows[0]["content"]
    intent = state.get("intent")
    if intent:
        if content == intent["to"]:  # our write landed
            state.pop("intent")
            state["current"] = content
        elif content == intent["from"] and now - intent["at"] <= failover.INTENT_FRESH_S:
            state.pop("intent")  # the write did not take effect: nothing changed, try again later
            if intent.get("op") == "move":
                state["home"] = intent["from"]  # the main still serves from the address the record kept
            state["retry_after"] = now + RETRY_S
            audit.record(db, ws, LOG_KIND, "switch did not apply: %s" % g["name"], intent.get("to_id"), None,
                         {"group": g["id"], "record": state["record"], "content": content})
            return done("write_failed")
        else:
            state.pop("intent")
    if content != state.get("current") or content not in by_addr:
        return done("conflict")  # someone else changed the record: never fight a person
    th = thresholds(db, ws)
    data = state.setdefault("data", {})
    for m in members:
        tcp = failover.verdict(db, ws, m["address"], g["port"], now, spacing(g["down_after_s"]))
        h = datapath.health(db, g["id"], m["server_id"], now, th["dp_min_mbps"])
        data[str(m["server_id"])] = h["state"]
        if th["dp_switch"] and tcp == "up" and h["state"] == "bad" and h["relays"] >= 2:
            tcp = "down"  # the owner chose it: a server two relays see carrying no data is down for its record
        _track(state, m["server_id"], tcp, now)
    main, active = members[0], by_addr[content]

    def best(pool: List[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
        """The first healthy server by data path (working, untested, slow, dead), then by its place in the group."""
        up = [m for m in pool if state["health"].get(str(m["server_id"])) == "up"]
        return min(up, key=lambda m: (datapath.RANK.get(data.get(str(m["server_id"]), "unknown"), 1), m["position"]), default=None)

    target, why = None, ""
    if active is main:
        if _held(state, main["server_id"], "down", g["down_after_s"], now):
            target = best(members[1:])
            why = "main_down"
            if not target:
                return done("no_backup")
        elif state["health"].get(str(main["server_id"])) == "down":
            return done("main_down")
        else:
            return done("ready")
    else:
        if g["switch_back"] and _held(state, main["server_id"], "up", g["back_after_s"], now):
            target, why = main, "main_back"
        elif _held(state, active["server_id"], "down", g["down_after_s"], now):
            target = best([m for m in members if m is not active])
            why = "active_down"
            if not target:
                return done("no_backup")
        else:
            return done("returning" if g["switch_back"] and state["health"].get(str(main["server_id"])) == "up" else "switched")
    if now < state.get("retry_after", 0):
        return done("verifying")
    if not _spare(state, now):
        return done("flapping")
    state["changes"].append(now)
    state["retry_after"] = now + RETRY_S
    state["intent"] = {"op": "switch", "from": content, "to": target["address"], "to_id": target["server_id"], "at": now}
    state["last_switch"] = {"at": now, "from_server_id": active["server_id"], "to_server_id": target["server_id"],
                            "from_address": content, "to_address": target["address"], "reason": why}
    state["status"] = "verifying"
    save()  # the intent is stored first: after a crash or a failed call the next tick reads the record back
    audit.record(db, ws, LOG_KIND, "switching %s: %s -> %s" % (g["name"], active["name"], target["name"]), target["server_id"], None, {
        "group": g["id"], "record_id": state["record"], "zone_id": g["zone_id"], "reason": why,
        "before": {**state["original"], "content": content}, "after": {**state["original"], "content": target["address"]},
        "rollback": {"op": "PATCH", "record_id": state["record"], "content": content}})
    failover.cloud(token, g["zone_id"], "PATCH", "/" + state["record"], json={"content": target["address"]})
    notify("🔀 <b>%s</b> · %s\n%s؛ رکورد از <b>%s</b> (<code>%s</code>) به <b>%s</b> (<code>%s</code>) منتقل شد." % (
        escape(g["name"]), g["record_type"], WORDS[why], escape(active["name"]), content, escape(target["name"]), target["address"]))
    return "verifying"


def move_home(db: sqlite3.Connection, ws: int, gid: int, token: str, to: str, now: int, why: str,
              notify: Callable[[str], None] = lambda text: None) -> bool:
    """Moves a calm group, served by its main server, to another address of that same server. Returns whether it wrote.

    Only from `ready` and only while the record still holds what the group last wrote; the switch cap applies, and the next
    evaluate reads the record back exactly as after a switch."""
    g = _row(db, ws, gid)
    state = json.loads(g["state"])
    members = _members(db, ws, _member_ids(db, ws, gid), g["record_type"], state)
    main, current = members[0], state.get("current")
    if not g["enabled"] or state.get("status") != "ready" or state.get("intent") or current != main["address"]:
        return False
    if to == current or to not in main["addresses"] or now < state.get("retry_after", 0) or not _spare(state, now):
        return False
    rows = [r for r in failover.inventory(g["zone_id"], token).get(g["name"], [])
            if r["id"] == state.get("record") and r["type"] == g["record_type"]]
    if len(rows) != 1 or rows[0]["content"] != current:
        return False
    state["changes"].append(now)
    state["retry_after"] = now + RETRY_S
    state["intent"] = {"op": "move", "from": current, "to": to, "to_id": main["server_id"], "at": now}
    state["home"] = to
    state["last_switch"] = {"at": now, "from_server_id": main["server_id"], "to_server_id": main["server_id"],
                            "from_address": current, "to_address": to, "reason": "ip_bad"}
    state["status"] = "verifying"
    db.execute("UPDATE failover_groups SET state=?, updated=? WHERE id=? AND workspace_id=?", (json.dumps(state), now, gid, ws))
    audit.record(db, ws, LOG_KIND, "moving %s to another address of %s" % (g["name"], main["name"]), main["server_id"], None, {
        "group": gid, "record_id": state["record"], "zone_id": g["zone_id"], "reason": "ip_bad", "why": why,
        "before": {**state["original"], "content": current}, "after": {**state["original"], "content": to},
        "rollback": {"op": "PATCH", "record_id": state["record"], "content": current}})
    failover.cloud(token, g["zone_id"], "PATCH", "/" + state["record"], json={"content": to})
    notify("🔀 <b>%s</b> · %s\n%s (%s)؛ رکورد روی <b>%s</b> از <code>%s</code> به <code>%s</code> منتقل شد." % (
        escape(g["name"]), g["record_type"], WORDS["ip_bad"], escape(why), escape(main["name"]), current, to))
    return True


def tick(db: sqlite3.Connection, tg: Any, now: Optional[int] = None) -> Dict[int, str]:
    """Every enabled group of every workspace, once. Safe to call at any moment: each step reads its state back first."""
    now = now or int(time.time())
    out: Dict[int, str] = {}
    groups = db.execute(  # ws: probe_queue - the scheduler's own queue; every group is then handled inside its workspace
        "SELECT id, workspace_id FROM failover_groups WHERE enabled=1 ORDER BY id").fetchall()
    for item in groups:
        ws = item["workspace_id"]
        try:
            g = _row(db, ws, item["id"])
            if not g["enabled"] or member_role(db, ws, g["owner_id"]) != "owner":
                continue  # the person who set it up is no longer the owner: the group waits, it does not act

            def notify(text: str, ws: int = ws) -> None:
                for person in recipients(db, ws):
                    if tg:
                        tg.send(person["tg_id"], text)

            try:
                _, token = credentials.secret(db, ws, g["credential_id"], ("cloudflare",))
            except DLError:
                out[g["id"]] = "key_error"
                continue
            with name_lock(g["name"]):
                try:
                    out[g["id"]] = evaluate(db, ws, _row(db, ws, g["id"]), token, now, notify)
                except CLOUD_FAILURES:
                    log.error("failover group %d: Cloudflare check failed", g["id"])  # no URL or token in the log
                    state = json.loads(_row(db, ws, g["id"])["state"])
                    state["status"] = "cloud_error"
                    db.execute("UPDATE failover_groups SET state=? WHERE id=? AND workspace_id=?", (json.dumps(state), g["id"], ws))
                    out[g["id"]] = "cloud_error"
        except Exception:
            log.error("failover group %d failed", item["id"])
    return out


# ---- routes panel (read only) ------------------------------------------------------------------------------------

def routes(db: sqlite3.Connection, ws: int) -> Dict[str, Any]:
    """Which Iran relays feed which foreign exits, per group and per Cloudflare domain the panel knows."""
    from ..bgp import service as bgp

    m = bgp.build(db, ws)
    servers = {s["id"]: {"id": s["id"], "name": s["name"], "role": s["role"], "status": s["status"], "country": s["country"]}
               for s in m["relays"] + m["exits"]}
    edges = [{"relay_id": e["relay_id"], "exit_id": e["exit_id"], "state": e["state"]} for e in m["edges"]]

    def touching(ids: List[int]) -> List[Dict[str, Any]]:
        ids_set = set(ids)
        return [e for e in edges if e["relay_id"] in ids_set or e["exit_id"] in ids_set]

    groups = []
    for g in list_groups(db, ws):
        ids = [g["main_server_id"], *g["backup_server_ids"]]
        groups.append({"id": g["id"], "name": g["name"], "server_ids": ids, "current_server_id": g["current_server_id"],
                       "edges": touching(ids)})
    domains = []
    for d in m["domains"][:100]:
        ids = d["relay_ids"] + d["exit_ids"]
        domains.append({"name": d["name"], "relay_ids": d["relay_ids"], "exit_ids": d["exit_ids"],
                        "edges": [e for e in edges if e["relay_id"] in d["relay_ids"] and e["exit_id"] in set(ids)]})
    return {"servers": list(servers.values()), "groups": groups, "domains": domains, "edges": edges,
            "synced_at": m["dns"]["synced_at"]}
