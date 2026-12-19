import ipaddress
import sqlite3
from typing import List

MAX_PEERS = 64


def workspace_peers(db: sqlite3.Connection, server: sqlite3.Row) -> List[str]:
    """Every other server of the server's workspace with a known IPv4 (at most MAX_PEERS), so path quality rows can name them."""
    rows = db.execute(
        "SELECT public_ip FROM servers WHERE workspace_id=? AND id<>? AND public_ip IS NOT NULL AND public_ip NOT LIKE '%:%' ORDER BY id",
        (server["workspace_id"], server["id"]),
    ).fetchall()
    out: List[str] = []
    for r in rows:
        try:
            ip = str(ipaddress.IPv4Address(r["public_ip"]))
        except ValueError:
            continue
        if ip not in out:
            out.append(ip)
    return out[:MAX_PEERS]
