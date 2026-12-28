"""Real data-path tests from the Iran relays through every server of every failover group.

A TCP connect proves that a port answers, not that users get data: a relay whose path to an exit is throttled still accepts
the connection and then moves almost nothing. Relays with `datapath_on` run a test client (Xray, fetched from this master)
with the owner's own test configs, pointed at each group server in turn, and report whether an HTTPS answer came back
through it and, on speed rounds, how fast. Failover prefers a backup whose data path works, and an issue is raised when the
server that serves a record, or a backup, does not carry data.

Stable contract (called by other features, do not rename): plan_for, record, health, issues, run.
"""
import hashlib
import json
import logging
import socket
import sqlite3
import statistics
import threading
import time
import zlib
from typing import Any, Dict, List, Optional, Tuple

import httpx

from ... import vault
from ...db import connect
from ...errors import DLError
from ...settings import get_settings
from ..overview.detectors import make
from . import links

log = logging.getLogger("dl.datapath")

INTERVAL_S = 300  # one test round per relay
SPEED_EVERY_S = 1800  # one download per item this often
SPEED_BYTES = 1_000_000
WINDOW_S = 900  # health looks at the last three rounds
SPEED_WINDOW_S = 2 * SPEED_EVERY_S + 300
VOTERS = 2  # relays that test one group server
MAX_ITEMS = 40
KEEP_S = 7 * 86400
REFRESH_S = 1800
FETCH_TIMEOUT_S = 10
FETCH_MAX = 2 << 20
ONLINE_S = 180
SOURCES_MAX = 10
SECRET_MAX = 2048
ERRORS = ("timeout", "refused", "tls", "proxy", "http", "client", "arch", "error")
CHECK_HOST = "speed.cloudflare.com"  # anycast: the exit reaches a near address, and every round trip is one HTTPS answer
# Cloudflare at times answers some exits' downloads with a bot challenge (403) or a rate limit (429); the agent then
# measures the download from these instead, in order, until one sends the whole body
SPEED_ALT = ({"host": "cachefly.cachefly.net", "path": "/100mb.test"},
             {"host": "proof.ovh.net", "path": "/files/100Mb.dat"},
             {"host": "fsn1-speed.hetzner.com", "path": "/100MB.bin"})

XRAY_VERSION = "26.11.9"
XRAY_URL = "https://github.com/XTLS/Xray-core/releases/download/v%s/Xray-linux-64.zip" % XRAY_VERSION
XRAY_SHA256 = "b651f7e1d9966ee2c1b1ee1bf8b52c72771824d3065dce96bbc8bcc19ed95f82"

_cache: Dict[Tuple[int, int], Dict[str, Any]] = {}  # (workspace, source) -> {"at", "configs", "error"}
_lock = threading.Lock()


# ---- sources -----------------------------------------------------------------------------------------------------

def valid_secret(value: str) -> bool:
    value = value.strip()
    return (8 <= len(value) <= SECRET_MAX and value.isascii() and value.isprintable() and " " not in value
            and (value.startswith(("https://", "http://")) or value.split("://", 1)[0].lower() in links.SCHEMES))


def source_out(row: sqlite3.Row) -> Dict[str, Any]:
    with _lock:
        c = _cache.get((row["workspace_id"], row["id"]), {})
    return {"id": row["id"], "label": row["label"], "hint": row["hint"], "created": row["created"], "updated": row["updated"],
            "configs": len(c.get("configs", [])), "fetched": c.get("at", 0), "error": c.get("error", "")}


def list_sources(db: sqlite3.Connection, ws: int) -> List[Dict[str, Any]]:
    return [source_out(r) for r in db.execute("SELECT * FROM datapath_sources WHERE workspace_id=? ORDER BY id", (ws,))]


def add_source(db: sqlite3.Connection, ws: int, user_id: Optional[int], label: str, secret: str) -> Dict[str, Any]:
    label, secret = label.strip()[:64], secret.strip()
    if not label or not valid_secret(secret):
        raise DLError("datapath.invalid")
    if db.execute("SELECT COUNT(*) FROM datapath_sources WHERE workspace_id=?", (ws,)).fetchone()[0] >= SOURCES_MAX:
        raise DLError("datapath.limit")
    now = int(time.time())
    sid = db.execute("INSERT INTO datapath_sources (workspace_id, label, secret, hint, created_by, created, updated) VALUES (?,?,?,?,?,?,?)",
                     (ws, label, b"", vault.hint(secret), user_id, now, now)).lastrowid
    try:
        sealed = vault.seal(ws, -sid, secret, create=True)
    except vault.VaultError:
        db.execute("DELETE FROM datapath_sources WHERE id=?", (sid,))
        raise DLError("vault.unavailable") from None
    db.execute("UPDATE datapath_sources SET secret=? WHERE id=? AND workspace_id=?", (sealed, sid, ws))
    refresh_source(ws, sid, secret)
    return source_out(db.execute("SELECT * FROM datapath_sources WHERE id=?", (sid,)).fetchone())


def delete_source(db: sqlite3.Connection, ws: int, sid: int) -> None:
    if not db.execute("DELETE FROM datapath_sources WHERE id=? AND workspace_id=?", (sid, ws)).rowcount:
        raise DLError("datapath.not_found")
    with _lock:
        _cache.pop((ws, sid), None)


def _fetch(url: str) -> str:
    with httpx.stream("GET", url, timeout=FETCH_TIMEOUT_S, follow_redirects=False, headers={"User-Agent": "v2rayNG/1.9.5"}) as r:
        r.raise_for_status()
        body = b""
        for chunk in r.iter_bytes():
            body += chunk
            if len(body) > FETCH_MAX:
                raise ValueError("subscription too large")
    return body.decode("utf-8", "replace")


def refresh_source(ws: int, sid: int, secret: str) -> None:
    """Read the source again; a failed read keeps the configs of the last good one."""
    now = int(time.time())
    try:
        lines = links.split(_fetch(secret)) if secret.startswith(("https://", "http://")) else [secret]
        configs = [c for c in (links.parse(x) for x in lines) if c]
        entry = {"at": now, "configs": configs, "error": "" if configs else "empty"}
    except (httpx.HTTPError, ValueError, OSError):
        with _lock:
            old = _cache.get((ws, sid), {})
        entry = {"at": now, "configs": old.get("configs", []), "error": "fetch"}
        log.warning("datapath source %d: read failed", sid)  # never the URL: it carries a user's token
    with _lock:
        _cache[(ws, sid)] = entry


def configs(ws: int) -> List[Dict[str, Any]]:
    with _lock:
        return [c for (w, _), e in sorted(_cache.items()) if w == ws for c in e.get("configs", [])]


def refresh_due(db: sqlite3.Connection, now: int) -> None:
    for r in db.execute("SELECT id, workspace_id, secret FROM datapath_sources ORDER BY id").fetchall():  # ws: retention - every workspace's own sources
        with _lock:
            at = _cache.get((r["workspace_id"], r["id"]), {}).get("at", 0)
        if now - at < REFRESH_S:
            continue
        try:
            secret = vault.unseal(r["secret"], r["workspace_id"], -r["id"])
        except vault.VaultError:
            continue
        refresh_source(r["workspace_id"], r["id"], secret)


_resolved: Dict[str, Any] = {"at": 0, "ip": ""}


def check_ip(now: int) -> str:
    """The test host's IPv4 as this master (abroad) sees it, so a relay's own DNS answer never decides the destination."""
    if now - _resolved["at"] >= 3600:
        try:
            ips = [a[4][0] for a in socket.getaddrinfo(CHECK_HOST, 443, socket.AF_INET, socket.SOCK_STREAM)]
            _resolved.update(at=now, ip=ips[0] if ips else "")
        except OSError:
            _resolved.update(at=now - 3000, ip=_resolved["ip"])  # try again in ten minutes, keep the last answer
    return _resolved["ip"]


# ---- the plan ----------------------------------------------------------------------------------------------------

def _groups(db: sqlite3.Connection, ws: int) -> List[sqlite3.Row]:
    return db.execute("SELECT id, name, port, record_type FROM failover_groups WHERE workspace_id=? AND enabled=1 ORDER BY id", (ws,)).fetchall()


def match(groups: List[sqlite3.Row], found: List[Dict[str, Any]]) -> Dict[int, Dict[str, Any]]:
    """group id -> the config that tests it: a link with the record's name and port, else with its name (WireGuard has its
    own port), else a link on the group's port that is not another group's, when no other group uses that port or that
    link is the port's only one (two records of one reseller port, such as a main name and a backup name, share it)."""
    out: Dict[int, Dict[str, Any]] = {}
    by_port: Dict[int, List[int]] = {}
    for g in groups:
        by_port.setdefault(g["port"], []).append(g["id"])
    exact = {(g["name"], g["port"]) for g in groups}
    for g in groups:
        hit = (next((c for c in found if c["host"] == g["name"] and c["port"] == g["port"]), None)
               or next((c for c in found if c["host"] == g["name"]), None))
        if not hit:
            free = [c for c in found if c["port"] == g["port"] and (c["host"], c["port"]) not in exact]
            if free and (len(by_port[g["port"]]) == 1 or len({c["host"] for c in free}) == 1):
                hit = free[0]
        if hit:
            out[g["id"]] = hit
    return out


def testers(db: sqlite3.Connection, ws: int, now: int) -> Dict[int, set]:
    """Relays of the workspace that run tests now -> their own addresses."""
    own: Dict[int, set] = {r["id"]: {r["public_ip"]} for r in db.execute(
        "SELECT id, public_ip FROM servers WHERE workspace_id=? AND role='relay' AND datapath_on=1 AND last_seen>=?", (ws, now - ONLINE_S))}
    for r in db.execute("SELECT server_id, ip FROM server_ips WHERE workspace_id=?", (ws,)):
        if r["server_id"] in own:
            own[r["server_id"]].add(r["ip"])
    return own


def item_id(gid: int, member: int) -> str:
    return "g%ds%d" % (gid, member)


def plan_for(db: sqlite3.Connection, ws: int, server: sqlite3.Row, now: int) -> Dict[str, Any]:
    """What one relay tests this round; empty unless it has `datapath_on`. Secrets travel only to the workspace's own relays."""
    empty = {"items": []}
    if server["role"] != "relay" or not server["datapath_on"]:
        return empty
    from ..failover_groups.service import member_addresses  # late: failover_groups imports this module

    found = configs(ws)
    groups = _groups(db, ws)
    chosen = match(groups, found)
    own = testers(db, ws, now)
    own.setdefault(server["id"], {server["public_ip"]})
    items = []
    for g in groups:
        cfg = chosen.get(g["id"])
        if not cfg:
            continue
        for sid, ip in member_addresses(db, ws, g["id"]):
            able = sorted((r for r, ips in own.items() if ip not in ips), key=lambda r: zlib.crc32(("%d %s %d" % (r, ip, g["id"])).encode()))
            if server["id"] not in able[:VOTERS]:
                continue
            ob = links.retarget(cfg["outbound"], ip, cfg["port"])
            if cfg["host"] != g["name"]:
                ob = links.rename(ob, cfg["host"], g["name"])  # tested as its users reach it: by the record's name
            items.append({"id": item_id(g["id"], sid), "label": "%s via %s" % (g["name"], ip), "outbound": ob})
    # each relay its own slot in the interval: the test user's one WireGuard key, used by two relays at once, would make
    # the exit's peer address jump between them
    order = sorted(own)
    phase = order.index(server["id"]) * INTERVAL_S // len(order)
    return {"items": items[:MAX_ITEMS], "interval_s": INTERVAL_S, "phase_s": phase, "speed_every_s": SPEED_EVERY_S,
            "speed_bytes": SPEED_BYTES, "speed_alt": list(SPEED_ALT), "check_host": CHECK_HOST, "check_ip": check_ip(now), "xray": {"version": XRAY_VERSION, "sha256": XRAY_SHA256}}


# ---- results -----------------------------------------------------------------------------------------------------

def _num(v: Any) -> Optional[float]:
    return float(v) if isinstance(v, (int, float)) and not isinstance(v, bool) and 0 <= v < 1e7 else None


def record(db: sqlite3.Connection, server: sqlite3.Row, items: Any, now: int) -> int:
    """Store one relay's results; only for groups and members of its own workspace."""
    if server["role"] != "relay" or not isinstance(items, list):
        return 0
    ws = server["workspace_id"]
    members = {(r["group_id"], r["server_id"]) for r in db.execute(
        "SELECT group_id, server_id FROM failover_group_servers WHERE workspace_id=?", (ws,))}
    n = 0
    for raw in items[:MAX_ITEMS * 2]:
        if not isinstance(raw, dict) or not isinstance(raw.get("id"), str) or not isinstance(raw.get("ok"), bool):
            continue
        try:
            gid, member = (int(x) for x in raw["id"][1:].split("s", 1))
        except ValueError:
            continue
        if (gid, member) not in members:
            continue
        ts = raw.get("ts") if isinstance(raw.get("ts"), int) and now - 1800 <= raw.get("ts") <= now + 60 else now
        error = None if raw["ok"] else (raw.get("error") if raw.get("error") in ERRORS else "error")
        db.execute(  # ws: agent_server - the relay's own results, about groups of its own workspace
            "INSERT INTO datapath_results (server_id, ts, group_id, member_id, ok, ttfb_ms, mbps, error) VALUES (?,?,?,?,?,?,?,?)",
            (server["id"], ts, gid, member, int(raw["ok"]), _num(raw.get("ttfb_ms")), _num(raw.get("mbps")), error))
        n += 1
    return n


def health(db: sqlite3.Connection, gid: int, member: int, now: int, min_mbps: float = 5.0) -> Dict[str, Any]:
    """good / weak / bad / unknown for one group server, from the last rounds of every relay that tests it.

    bad: every relay with two or more results saw no answer; weak: answers come, but the median download is below
    min_mbps; good: the newest result of some relay is an answer. `relays` says how many relays agree."""
    rows = db.execute(  # ws: caller_row - the group of the caller's workspace
        "SELECT server_id, ts, ok, mbps, error FROM datapath_results WHERE group_id=? AND member_id=? AND ts>=? ORDER BY ts DESC",
        (gid, member, now - SPEED_WINDOW_S)).fetchall()
    recent = [r for r in rows if r["ts"] >= now - WINDOW_S]
    by_relay: Dict[int, List[sqlite3.Row]] = {}
    for r in recent:
        by_relay.setdefault(r["server_id"], []).append(r)
    speeds = [r["mbps"] for r in rows if r["ok"] and r["mbps"] is not None]
    mbps = round(statistics.median(speeds), 1) if speeds else None
    judged = {k: v for k, v in by_relay.items() if len(v) >= 2}
    dead = [k for k, v in judged.items() if not any(r["ok"] for r in v)]
    alive = [k for k, v in by_relay.items() if v[0]["ok"]]
    if judged and len(dead) == len(judged) and not alive:
        state, agree = "bad", len(dead)
    elif alive and mbps is not None and mbps < min_mbps:
        state, agree = "weak", len(alive)
    elif alive:
        state, agree = "good", len(alive)
    else:
        state, agree = "unknown", 0
    errors = sorted({r["error"] for r in recent if r["error"]})
    return {"state": state, "mbps": mbps, "relays": agree, "tests": len(recent), "errors": errors}


RANK = {"good": 0, "unknown": 1, "weak": 2, "bad": 3}


def prune(db: sqlite3.Connection, now: int) -> None:
    db.execute("DELETE FROM datapath_results WHERE ts<?", (now - KEEP_S,))  # ws: retention - by age, every workspace alike


# ---- issues ------------------------------------------------------------------------------------------------------

def issues(db: sqlite3.Connection, ws: int, th: Dict[str, float], servers: List[sqlite3.Row], now: int) -> List[Dict[str, Any]]:
    if not (th.get("on_datapath_bad") or th.get("on_datapath_weak")):
        return []
    from ..failover_groups.service import _member_ids

    names = {s["id"]: s for s in servers}
    out: List[Dict[str, Any]] = []
    for g in db.execute("SELECT id, name, state FROM failover_groups WHERE workspace_id=? AND enabled=1 ORDER BY id", (ws,)).fetchall():
        current = json.loads(g["state"]).get("current", "")
        for pos, sid in enumerate(_member_ids(db, ws, g["id"])):
            s = names.get(sid)
            if not s:
                continue
            h = health(db, g["id"], sid, now, th.get("dp_min_mbps", 5.0))
            serving = s["public_ip"] == current
            role = "سرور فعلی" if serving else ("سرور اصلی" if pos == 0 else "پشتیبان %d" % pos)
            ev = {"group": g["name"], "group_id": g["id"], "role": role, "mbps": h["mbps"], "relays": h["relays"], "tests": h["tests"],
                  "errors": h["errors"]}
            if h["state"] == "bad" and th.get("on_datapath_bad"):
                sev = "critical" if serving and h["relays"] >= 2 else "warning"
                out.append(make(s, "datapath_bad:%d" % g["id"], sev,
                                "داده از مسیر %s (%s) رد نمی‌شود" % (g["name"], role),
                                "اتصال TCP باز می‌شود ولی تست واقعی کانفیگ جوابی نگرفت؛ تانل یا مسیر رله تا خارج را بررسی کنید."
                                + (" اگر این سرور قطع شود کاربران روی این پشتیبان وصل نمی‌شوند." if not serving else ""), **ev))
            elif h["state"] == "weak" and th.get("on_datapath_weak"):
                out.append(make(s, "datapath_weak:%d" % g["id"], "warning",
                                "سرعت مسیر %s (%s) پایین است: %s مگابیت" % (g["name"], role, h["mbps"]),
                                "سایت‌ها باز می‌شوند ولی دانلود کند است؛ مسیر رله تا خارج را با تست حجمی مقایسه کنید.", **ev))
    return out


# ---- the test client, served to the relays ------------------------------------------------------------------------

def xray_file():
    """The pinned Xray release, downloaded once to the data directory and checked against its hash."""
    path = get_settings().data_dir / ("xray-%s-linux-64.zip" % XRAY_VERSION)
    if path.exists() and hashlib.sha256(path.read_bytes()).hexdigest() == XRAY_SHA256:
        return path
    body = httpx.get(XRAY_URL, timeout=60, follow_redirects=True).content
    if hashlib.sha256(body).hexdigest() != XRAY_SHA256:
        raise DLError("datapath.client_unavailable")
    tmp = path.with_suffix(".tmp")
    tmp.write_bytes(body)
    tmp.replace(path)
    return path


def run(app, stop) -> None:
    """Keep the test configs fresh and old results pruned."""
    while not stop.wait(60):
        db = connect()
        try:
            now = int(time.time())
            refresh_due(db, now)
            prune(db, now)
        except Exception:
            log.error("datapath refresh failed")
        finally:
            db.close()
