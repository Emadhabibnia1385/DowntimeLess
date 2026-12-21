import sqlite3
from typing import Any, Dict, Tuple

from ... import vault
from ...errors import DLError

AI_KINDS = ("openai", "anthropic", "gemini")
KINDS = AI_KINDS + ("cloudflare",)
LIMIT = 20


def row(db: sqlite3.Connection, ws: int, cid: int, kinds=KINDS) -> sqlite3.Row:
    """A credential of this workspace; one of another workspace does not exist here."""
    found = db.execute("SELECT * FROM credentials WHERE id=? AND workspace_id=?", (cid, ws)).fetchone()
    if not found:
        raise DLError("credential.not_found")
    if found["kind"] not in kinds:
        raise DLError("credential.wrong_kind")
    return found


def secret(db: sqlite3.Connection, ws: int, cid: int, kinds=KINDS) -> Tuple[sqlite3.Row, str]:
    found = row(db, ws, cid, kinds)
    try:
        return found, vault.unseal(found["secret"], ws, cid)
    except vault.VaultError:
        raise DLError("vault.unavailable") from None


def usage(db: sqlite3.Connection, ws: int, cid: int) -> int:
    return (db.execute("SELECT COUNT(*) FROM automation_rules WHERE workspace_id=? AND (credential_id=? OR ai_id=?)",
                       (ws, cid, cid)).fetchone()[0]
            + db.execute("SELECT COUNT(*) FROM failover_groups WHERE workspace_id=? AND credential_id=?", (ws, cid)).fetchone()[0])


def out(db: sqlite3.Connection, found: sqlite3.Row) -> Dict[str, Any]:
    keys = ("id", "kind", "label", "model", "hint", "created", "updated", "checked", "status")
    return {**{k: found[k] for k in keys}, "in_use": usage(db, found["workspace_id"], found["id"])}
