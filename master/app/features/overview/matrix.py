"""Relay x location path matrix: can every relay reach the public location ports of every other relay?

A BackPack server on a relay can wedge after a short cross-border blip: its unit stays `active`, the panel node stays
`connected`, the tunnel interface still answers, but connections to its public port stall. Clients that already hold a
connection notice nothing; new ones fail. Only a real connection through the relay shows it, and only repeated:
one pair can be at 0% while another is at 30% and every single-shot probe says "fine".

Each relay probes the location ports of the other relays (`probes.py` plans them: DNAT forwards, `numgen` pools and the
listening side of tunnels) with a TCP connect and a TLS handshake. The newest 6 samples of a pair (20 for a port behind
`numgen`, where a broken exit is only a share of the connections) decide:

- every sample failed (6 or more): critical, the pair is dead;
- at least two failed and the full sample count is there: warning, the pair is flaky.

A refused or timed-out connect fails; so does an accepted connect without a completed TLS handshake, but only on a port
that completed TLS for some relay in the last two days (a plain TCP port never would). Any TLS completion counts as
reachable, so a Reality fallback answering 503 is fine. A port counts only once it answered before (`probe_ports`).
"""
import sqlite3
from collections import Counter
from typing import Any, Dict, List, Optional, Tuple

from ..checks import memory as m
from ..servers.service import status_of
from . import locations, probes
from .detectors import make

MIN_SAMPLES = 6
NUMGEN_SAMPLES = 20
MAX_AGE_S = 1800
WARN_MIN_FAILS = 2  # one lost SYN across the border is not a wedge
LOG_LINES = 3


def _host(peer: Any) -> Optional[str]:
    if not isinstance(peer, str):
        return None
    head, _, tail = peer.rpartition(":")
    return (head if head and tail.isdigit() else peer).strip("[]") or None


def _pair(rows: List[sqlite3.Row], limit: int, tls_works: bool) -> Optional[Dict[str, Any]]:
    rows = rows[:limit]
    if len(rows) < MIN_SAMPLES:
        return None
    errors: Counter = Counter()
    for r in rows:
        if not r["ok"]:
            errors[r["error"] or "error"] += 1
        elif r["tls"] == 0 and tls_works:
            errors["tls"] += 1
    n, fails = len(rows), sum(errors.values())
    state = "dead" if fails == n else "flaky" if n >= limit and fails >= WARN_MIN_FAILS else "ok"
    return {"n": n, "ok": n - fails, "errors": errors, "state": state}


def _lines(entry: Optional[Dict[str, Any]]) -> Tuple[List[str], Dict[str, int]]:
    last = [m.text(x, 200) for x in (entry or {}).get("last") or [] if isinstance(x, str)]
    counts = {k: m.num((entry or {}).get(k)) or 0 for k in ("control_channel", "dial_canceled", "io_timeout")}
    return [x for x in last if x][:LOG_LINES], counts


def _logs(rep: Dict[str, Any], unit: Optional[str]) -> Optional[Dict[str, Any]]:
    for r in m.dicts(m.checks_of(rep) and m.checks_of(rep).get("tunnel_logs")) or []:
        if unit and r.get("unit") == unit:
            return r
    return None


def _tunnel(rep: Dict[str, Any], port: int) -> Optional[Dict[str, Any]]:
    servers = [c for c in locations.tunnel_configs(rep) if c.get("mode") == "server"]
    return next((c for c in servers if port in [m.num(p) for p in c.get("ports") or []]), None)


def _client(servers: List[Any], relay_ip: str, cfg: Dict[str, Any]) -> Optional[Tuple[Any, Dict[str, Any]]]:
    """The exit-side client of a relay-side tunnel server: the same tunnel name, or any client that dials this relay."""
    found: List[Tuple[Any, Dict[str, Any]]] = []
    for s in servers:
        for c in locations.tunnel_configs(m.report_of(s)):
            if c.get("mode") == "client" and (_host(c.get("peer")) == relay_ip or (c.get("name") == cfg.get("name") and not c.get("peer"))):
                found.append((s, c))
    return next((f for f in found if f[1].get("name") == cfg.get("name")), found[0] if len(found) == 1 else None)


def _suggestion(relay: str, port: int, cfg: Optional[Dict[str, Any]], client: Optional[Tuple[Any, Dict[str, Any]]]) -> str:
    head = ("اتصال تازه به این پورت لوکیشن از رله‌ای دیگر شکست می‌خورد در حالی که واحدها active و نودها connected‌اند؛ "
            "معمولاً سرور تانل سمت رله پس از یک قطعی کوتاه مرزی گیر کرده است (اتصال‌های قدیمی هنوز کار می‌کنند و کسی متوجه نمی‌شود). ")
    if cfg and cfg.get("unit"):
        server_unit = cfg["unit"]
        if client and client[1].get("unit"):
            first = "ابتدا کلاینت سمت خروجی (%s) را با تأیید مالک ری‌استارت کنید: systemctl restart %s؛ " % (
                client[0]["alias"] or client[0]["name"], client[1]["unit"])
        else:
            first = "ابتدا کلاینت همین تانل را روی سرور خروجی ری‌استارت کنید؛ "
        return (head + first + "اگر درست نشد، سرور سمت رله (%s) را: systemctl restart %s. فقط همین یک تانل، هر بار یکی؛ "
                "سپس دست‌کم ۶ نمونهٔ تازه از رله‌های دیگر بگیرید (scripts/relay/data_matrix.sh)." % (relay, server_unit))
    return (head + "واحد تانل پشت tcp/%d را روی رله %s پیدا کنید (ss -ltnp | grep :%d)؛ ابتدا کلاینت خروجی همان تانل و اگر درست نشد "
            "سرور سمت رله را، یکی‌یکی و با تأیید مالک، ری‌استارت کنید." % (port, relay, port))


def issues(db: sqlite3.Connection, ws: int, th: Dict[str, float], servers: List[Any], now: int) -> List[Dict[str, Any]]:
    if not th["on_relay_path_matrix"]:
        return []
    relays = [s for s in servers if s["role"] == "relay" and s["public_ip"] and ":" not in s["public_ip"]]
    online = [s for s in relays if status_of(s) == "online"]
    if len(online) < 2:
        return []
    proven = probes.proven_ports(db, ws, now)
    names = {s["id"]: s["alias"] or s["name"] for s in servers}
    out: List[Dict[str, Any]] = []
    for y in online:
        rep = m.report_of(y)
        ip = y["public_ip"]
        by_ip = {s["public_ip"]: s for s in servers if s["public_ip"]}
        for port, pooled in sorted(locations.served_ports(rep, ip).items()):
            if (ip, port) not in proven:
                continue
            limit = NUMGEN_SAMPLES if pooled else MIN_SAMPLES
            tls_works = db.execute(
                "SELECT 1 FROM probes p JOIN servers s ON s.id=p.server_id WHERE s.workspace_id=? AND p.target=? AND p.port=? AND p.tls=1 AND p.ts>=? LIMIT 1",
                (ws, ip, port, now - 2 * 86400)).fetchone() is not None
            rows = db.execute(
                "SELECT p.server_id, p.ok, p.error, p.tls FROM probes p JOIN servers s ON s.id=p.server_id "
                "WHERE s.workspace_id=? AND s.role='relay' AND p.target=? AND p.port=? AND p.ts>=? ORDER BY p.ts DESC, p.rowid DESC",
                (ws, ip, port, now - MAX_AGE_S)).fetchall()
            pairs: Dict[int, Dict[str, Any]] = {}
            for x in online:
                if x["id"] == y["id"]:
                    continue
                p = _pair([r for r in rows if r["server_id"] == x["id"]], limit, tls_works)
                if p:
                    pairs[x["id"]] = p
            bad = {i: p for i, p in pairs.items() if p["state"] != "ok"}
            if not bad:
                continue
            errors: Counter = Counter()
            for p in pairs.values():
                errors.update(p["errors"])
            cfg = _tunnel(rep, port)
            client = _client([s for s in servers if s["id"] != y["id"]], ip, cfg) if cfg else None
            rule = next((r for r in m.dnat_rules(rep) if r["port"] == port and r["proto"] == "tcp"), None)
            target = by_ip.get(rule["to"]) if rule else None
            where = names[target["id"]] if target else names[client[0]["id"]] if client else cfg["name"] if cfg else "tcp/%d" % port
            relay_log, relay_counts = _lines(_logs(rep, cfg.get("unit") if cfg else None))
            exit_log, _ = _lines(_logs(m.report_of(client[0]), client[1].get("unit")) if client else None)
            dead = any(p["state"] == "dead" for p in bad.values())
            ev: Dict[str, Any] = dict(
                relay=names[y["id"]], location=where, ports=["tcp/%d" % port], numgen=pooled,
                ok=sum(p["ok"] for p in pairs.values()), n=sum(p["n"] for p in pairs.values()),
                pairs=[{"from": names[i], "ok": p["ok"], "n": p["n"]} for i, p in sorted(pairs.items(), key=lambda kv: names[kv[0]])],
                failed_from=sorted(names[i] for i in bad), errors=dict(errors),
                tunnel=cfg.get("name") if cfg else None, unit=cfg.get("unit") if cfg else None, iface=cfg.get("iface") if cfg else None,
                exit_client={"server": names[client[0]["id"]], "unit": client[1].get("unit")} if client else None,
                relay_log=relay_log, relay_log_counts=relay_counts, exit_log=exit_log)
            out.append(make(y, "relay_path_matrix:%d:%d" % (y["id"], port), "critical" if dead else "warning",
                            "مسیر لوکیشن %s روی رلهٔ %s از رله‌های دیگر %s" % (where, names[y["id"]], "قطع است" if dead else "ناپایدار است"),
                            _suggestion(names[y["id"]], port, cfg, client), **ev))
    return out
