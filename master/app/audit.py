"""The automation audit trail: one line per observation, decision or action of the incident agent."""
import json
import sqlite3
import time
from typing import Any, Dict, Optional

KEEP_S = 180 * 86400
MAX_TITLE = 200


def record(db: sqlite3.Connection, ws: int, kind: str, title: str, server_id: Optional[int] = None,
           rule_id: Optional[int] = None, detail: Optional[Dict[str, Any]] = None) -> None:
    """Never put a token, key or password in `detail`."""
    db.execute(
        "INSERT INTO automation_log (workspace_id, server_id, rule_id, ts, kind, title, detail) VALUES (?,?,?,?,?,?,?)",
        (ws, server_id, rule_id, int(time.time()), kind, title[:MAX_TITLE], json.dumps(detail or {}, ensure_ascii=False)),
    )


def prune(db: sqlite3.Connection, now: int) -> None:
    db.execute("DELETE FROM automation_log WHERE ts<?", (now - KEEP_S,))  # ws: retention - by age, every workspace alike
