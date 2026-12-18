"""What the owner can trust about availability.

Two different things are kept apart and never mixed:
- heartbeat: the agent on the server reported (the server and its agent are alive). Kept 90 days.
- service: relays opened real TCP connections to the server's public address (the VPN port answers). Kept only 2 days.
A window that is longer than what is stored is reported as covered only in part; nothing is guessed to fill it."""
import sqlite3
from typing import Any, Dict, List, Optional, Tuple

from ...settings import get_settings
from ..overview.probes import PROBE_KEEP_S

RANGES = {"24h": (86400, 1800), "7d": (7 * 86400, 7200), "30d": (30 * 86400, 28800)}
PING_KEEP_S = 7 * 86400
MAX_SAMPLES = 100000
MAX_OUTAGES = 20
MAX_INCIDENTS = 50

Interval = Tuple[int, int]


def merge(spans: List[Interval]) -> List[Interval]:
    out: List[Interval] = []
    for a, b in sorted(s for s in spans if s[1] > s[0]):
        if out and a <= out[-1][1]:
            out[-1] = (out[-1][0], max(out[-1][1], b))
        else:
            out.append((a, b))
    return out


def overlap(a: int, b: int, lo: int, hi: int) -> int:
    return max(0, min(b, hi) - max(a, lo))


def grid(since: int, until: int, bucket: int) -> List[int]:
    """Bucket starts aligned to `until`, so the newest bar always ends now."""
    n = max(1, (until - since) // bucket)
    return [until - (n - i) * bucket for i in range(n)]


def state_of(pct: Optional[float]) -> str:
    if pct is None:
        return "nodata"
    return "up" if pct >= 100 else ("down" if pct < 50 else "degraded")


def heartbeat(db: sqlite3.Connection, ws: int, row: sqlite3.Row, since: int, until: int, bucket: int) -> Dict[str, Any]:
    """Availability by the agent's own reports; a silence longer than the offline threshold is downtime."""
    s = get_settings()
    interval, gap = s.interval_s, s.interval_s * s.offline_after
    sid = row["id"]
    first = db.execute("SELECT MIN(ts) f FROM metrics WHERE server_id=?", (sid,)).fetchone()["f"]  # ws: server_row - the caller loaded this server for its workspace
    starts = grid(since, until, bucket)
    if first is None:
        return {"observed_s": 0, "availability_pct": None, "down_s": 0, "outages": 0, "longest_outage_s": 0, "samples": 0,
                "streak_s": 0, "streak_kind": "none", "streak_full": False, "last_seen": row["last_seen"],
                "buckets": [{"ts": t, "state": "nodata", "pct": None} for t in starts], "recent_outages": []}
    start = max(since, first)
    agg = db.execute("SELECT COUNT(*) n, MIN(ts) lo, MAX(ts) hi FROM metrics WHERE server_id=? AND ts>=? AND ts<?",  # ws: server_row - the caller loaded this server for its workspace
                     (sid, start, until)).fetchone()
    spans: List[Interval] = []
    if agg["n"] == 0:
        spans.append((start, until))
    else:
        before = db.execute("SELECT MAX(ts) p FROM metrics WHERE server_id=? AND ts<?", (sid, start)).fetchone()["p"]  # ws: server_row - the caller loaded this server for its workspace
        if before is not None and agg["lo"] - before > gap:
            spans.append((max(start, before + interval), agg["lo"]))
        for r in db.execute(  # ws: server_row - the caller loaded this server for its workspace
                "SELECT prev, ts FROM (SELECT ts, LAG(ts) OVER (ORDER BY ts) prev FROM metrics WHERE server_id=? AND ts>=? AND ts<?) "
                "WHERE prev IS NOT NULL AND ts-prev>?", (sid, start, until, gap)):
            spans.append((r["prev"] + interval, r["ts"]))
        if until - agg["hi"] > gap:
            spans.append((agg["hi"] + interval, until))
    for r in db.execute("SELECT opened_at, closed_at FROM incidents WHERE workspace_id=? AND server_id=? AND code='offline' "
                        "AND opened_at<? AND (closed_at IS NULL OR closed_at>=?)", (ws, sid, until, since)):
        spans.append((max(start, r["opened_at"]), min(until, r["closed_at"] if r["closed_at"] is not None else until)))
    downs = [(max(a, start), min(b, until)) for a, b in merge(spans)]
    downs = [d for d in downs if d[1] > d[0]]
    observed = until - start
    down_s = sum(b - a for a, b in downs)
    buckets = []
    for t in starts:
        seen = overlap(t, t + bucket, start, until)
        lost = sum(overlap(a, b, t, t + bucket) for a, b in downs)
        pct = None if seen <= 0 else round((seen - min(lost, seen)) * 100.0 / seen, 1)
        buckets.append({"ts": t, "state": state_of(pct), "pct": pct})
    online = bool(downs) is False or downs[-1][1] < until
    last_end = downs[-1][1] if downs else start
    return {
        "observed_s": observed, "availability_pct": round((observed - down_s) * 100.0 / observed, 2) if observed > 0 else None,
        "down_s": down_s, "outages": len(downs), "longest_outage_s": max((b - a for a, b in downs), default=0),
        "samples": agg["n"], "streak_s": (until - last_end) if online else (until - downs[-1][0]),
        "streak_kind": "up" if online else "down", "streak_full": online and not downs,
        "last_seen": row["last_seen"], "buckets": buckets,
        "recent_outages": [{"start": a, "end": b, "duration_s": b - a, "open": b >= until} for a, b in reversed(downs[-MAX_OUTAGES:])],
    }


def percentile(sorted_values: List[float], p: float) -> Optional[float]:
    if not sorted_values:
        return None
    return round(sorted_values[min(len(sorted_values) - 1, max(0, int(-(-p * len(sorted_values) // 100)) - 1))], 1)


def latency_of(values: List[float]) -> Dict[str, Any]:
    ordered = sorted(values)
    return {"samples": len(ordered), "avg": round(sum(ordered) / len(ordered), 1) if ordered else None,
            "min": round(ordered[0], 1) if ordered else None, "p50": percentile(ordered, 50), "p95": percentile(ordered, 95),
            "p99": percentile(ordered, 99), "max": round(ordered[-1], 1) if ordered else None}


def _coverage(first: Optional[int], since: int, until: int, keep: int) -> Tuple[int, bool]:
    """How much of the window the stored data covers; complete only when the table could hold the whole window."""
    covered = 0 if first is None else until - max(since, first)
    return max(0, covered), (until - since) <= keep and first is not None and first <= since + 3600


def service(db: sqlite3.Connection, ws: int, row: sqlite3.Row, since: int, until: int, bucket: int) -> Dict[str, Any]:
    """Real connections from the workspace's relays to this server's public address: the answer to 'does the VPN port work'."""
    starts = grid(since, until, bucket)
    empty = {"available": False, "covered_s": 0, "complete": False, "availability_pct": None, "samples": 0, "retention_s": PROBE_KEEP_S,
             "buckets": [{"ts": t, "state": "nodata", "pct": None} for t in starts], "latency": latency_of([]), "points": []}
    if not row["public_ip"]:
        return empty
    rows = db.execute(
        "SELECT p.ts, p.ok, p.tls, p.rtt FROM probes p JOIN servers s ON s.id=p.server_id "
        "WHERE s.workspace_id=? AND p.target=? AND p.ts>=? AND p.ts<? ORDER BY p.ts LIMIT ?",
        (ws, row["public_ip"], since, until, MAX_SAMPLES)).fetchall()
    if not rows:
        return empty
    seen: Dict[int, List[int]] = {}
    rtts: Dict[int, List[float]] = {}
    for r in rows:
        i = min(len(starts) - 1, max(0, (r["ts"] - starts[0]) // bucket))
        good = bool(r["ok"]) and r["tls"] != 0
        seen.setdefault(i, []).append(1 if good else 0)
        if good and r["rtt"] is not None:
            rtts.setdefault(i, []).append(r["rtt"])
    buckets, points = [], []
    for i, t in enumerate(starts):
        marks = seen.get(i)
        pct = None if not marks else round(sum(marks) * 100.0 / len(marks), 1)
        buckets.append({"ts": t, "state": state_of(pct), "pct": pct})
        values = rtts.get(i)
        points.append({"ts": t, "avg": round(sum(values) / len(values), 1) if values else None, "loss": None if not marks else round(100 - pct, 1)})
    all_ok = sum(sum(m) for m in seen.values())
    total = sum(len(m) for m in seen.values())
    covered, complete = _coverage(rows[0]["ts"], since, until, PROBE_KEEP_S)
    return {"available": True, "covered_s": covered, "complete": complete, "availability_pct": round(all_ok * 100.0 / total, 2),
            "samples": total, "retention_s": PROBE_KEEP_S, "buckets": buckets,
            "latency": latency_of([v for vs in rtts.values() for v in vs]), "points": points}


def ping(db: sqlite3.Connection, ws: int, row: sqlite3.Row, since: int, until: int, bucket: int) -> Dict[str, Any]:
    """ICMP round trips from the workspace's relays to this server; kept 7 days."""
    starts = grid(since, until, bucket)
    empty = {"available": False, "covered_s": 0, "complete": False, "loss_pct": None, "retention_s": PING_KEEP_S,
             "latency": latency_of([]), "points": []}
    if not row["public_ip"]:
        return empty
    rows = db.execute(
        "SELECT p.ts, p.loss, p.rtt FROM pings p JOIN servers s ON s.id=p.server_id "
        "WHERE s.workspace_id=? AND p.target=? AND p.ts>=? AND p.ts<? ORDER BY p.ts LIMIT ?",
        (ws, row["public_ip"], since, until, MAX_SAMPLES)).fetchall()
    if not rows:
        return empty
    values: Dict[int, List[float]] = {}
    losses: Dict[int, List[float]] = {}
    for r in rows:
        i = min(len(starts) - 1, max(0, (r["ts"] - starts[0]) // bucket))
        if r["loss"] is not None:
            losses.setdefault(i, []).append(r["loss"])
        if r["rtt"] is not None and (r["loss"] is None or r["loss"] < 100):
            values.setdefault(i, []).append(r["rtt"])
    points = []
    for i, t in enumerate(starts):
        v, l = values.get(i), losses.get(i)
        points.append({"ts": t, "avg": round(sum(v) / len(v), 1) if v else None, "loss": round(sum(l) / len(l), 1) if l else None})
    every = [x for vs in losses.values() for x in vs]
    covered, complete = _coverage(rows[0]["ts"], since, until, PING_KEEP_S)
    return {"available": True, "covered_s": covered, "complete": complete,
            "loss_pct": round(sum(every) / len(every), 2) if every else None, "retention_s": PING_KEEP_S,
            "latency": latency_of([x for vs in values.values() for x in vs]), "points": points}


def incidents(db: sqlite3.Connection, ws: int, sid: int, since: int, until: int) -> List[Dict[str, Any]]:
    rows = db.execute(
        "SELECT code, severity, title, opened_at, closed_at FROM incidents WHERE workspace_id=? AND server_id=? "
        "AND opened_at<? AND (closed_at IS NULL OR closed_at>=?) ORDER BY opened_at DESC LIMIT ?",
        (ws, sid, until, since, MAX_INCIDENTS)).fetchall()
    return [{"code": r["code"], "severity": r["severity"], "title": r["title"], "opened_at": r["opened_at"], "closed_at": r["closed_at"],
             "duration_s": (r["closed_at"] if r["closed_at"] is not None else until) - r["opened_at"], "open": r["closed_at"] is None}
            for r in rows]


def bars(db: sqlite3.Connection, ws: int, row: sqlite3.Row, since: int, until: int, bucket: int) -> Dict[str, Any]:
    """The compact form for lists: one letter per bar (u up, g degraded, d down, n no data)."""
    h = heartbeat(db, ws, row, since, until, bucket)
    letters = {"up": "u", "degraded": "g", "down": "d", "nodata": "n"}
    return {"availability_pct": h["availability_pct"], "outages": h["outages"], "down_s": h["down_s"], "observed_s": h["observed_s"],
            "bars": "".join(letters[b["state"]] for b in h["buckets"])}
