"""Tunnels that fail at the same moment are one network event.

A short cross-border blip breaks several BackPack tunnels together (2026-11-14, 04:48). Listing each as its own warning
hides the one fact that matters: the cause is shared. When two or more `tunnel_unhealthy` issues open together they are
replaced by a single `tunnel_network_event` that names the time and every tunnel. Tunnels that start failing more than
JOIN_WINDOW_S after the event began stay separate issues, and a tunnel already in the event stays in it until it heals."""
import json
import sqlite3
import time
from typing import Any, Dict, List

from ..checks import memory as m

KEY = "tunnel_network_event"
JOIN_WINDOW_S = 600
SEVERITY = {"info": 0, "warning": 1, "critical": 2}


def _member(issue: Dict[str, Any]) -> str:
    return "%s:%s" % (issue["server_name"], issue["code"].split(":", 1)[1])


def group(db: sqlite3.Connection, ws: int, th: Dict[str, float], found: List[Dict[str, Any]], now: int) -> List[Dict[str, Any]]:
    if not th["on_tunnel_network_event"]:
        return found
    singles = [i for i in found if i["code"].startswith("tunnel_unhealthy:")]
    if len(singles) < 2:
        return found
    prior = db.execute("SELECT opened_at, evidence FROM incidents WHERE workspace_id=? AND key=? AND closed_at IS NULL ORDER BY id DESC LIMIT 1",
                       (ws, KEY)).fetchone()
    onset, before = now, set()
    if prior is not None:
        try:
            before = {x for x in json.loads(prior["evidence"]).get("members") or [] if isinstance(x, str)}
        except (ValueError, AttributeError):
            before = set()
        onset = prior["opened_at"] or now
    joined = [i for i in singles if _member(i) in before or now - onset <= JOIN_WINDOW_S]
    if len(joined) < 2:
        return found
    gone = {id(i) for i in joined}
    ev = [i["evidence"] for i in joined]
    names = [i["code"].split(":", 1)[1] for i in joined]
    at = time.strftime("%H:%M UTC", time.gmtime(onset))
    event = {
        "id": KEY, "server_id": None, "server_name": "%d تانل" % len(joined), "code": "tunnel_network_event",
        "severity": max((i["severity"] for i in joined), key=lambda x: SEVERITY[x]),
        "title": "رویداد شبکه ساعت %s: %d تانل با هم خراب شدند" % (at[:5], len(joined)),
        "suggestion": ("چند تانل هم‌زمان خراب شده‌اند، پس علت مشترک است (قطعی کوتاه مرزی یا مسیر ایران به خارج) و هر کدام خرابی جدا نیست. "
                       "نخست ماتریس مسیر رله‌ها (relay_path_matrix) را ببینید: تانلی که واحدش active است ولی اتصال تازه را نمی‌گیرد گیر کرده. "
                       "برای هر تانل گیرکرده فقط یک بار و با تأیید مالک: ابتدا کلاینت سمت خروجی، بعد سرور سمت رله را ری‌استارت کنید."),
        "evidence": {
            "count": len(joined), "at": at, "since": onset, "tunnels": names, "servers": sorted({i["server_name"] for i in joined}),
            "members": [_member(i) for i in joined],
            "handshake_fails_10m": {n: e["handshake_fails_10m"] for n, e in zip(names, ev) if "handshake_fails_10m" in e},
            "rx_flat_s": {n: e["rx_flat_s"] for n, e in zip(names, ev) if "rx_flat_s" in e},
            "units": sorted({e["unit"] for e in ev if e.get("unit")}),
        },
    }
    return [i for i in found if id(i) not in gone] + [event]
