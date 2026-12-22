"""Getting the panel's key onto servers through their agents, testing it, and finding a jump server when one is closed from here."""
import json
import logging
import sqlite3
import threading
import time
from typing import Any, Dict, List, Optional

from ... import audit
from ...db import connect
from ...errors import DLError
from ..servers import service as servers
from . import client

log = logging.getLogger("dl.ssh")
MIN_AGENT = (0, 3, 7)
STALE_S = 900  # a key job with no answer after this long counts as failed
RETRY_S = 900  # a server that did not answer is tried again by itself
UPDATE_WAIT_S = 300  # a finished update needs a restart and a report before its new version shows
RETEST_S = 6 * 3600
MAX_JUMPS = 4
JOB_KINDS = ("ssh_key_install", "ssh_key_remove")


def _version(row: sqlite3.Row) -> tuple:
    try:
        return tuple(int(x) for x in (row["agent_version"] or "0").split("."))
    except ValueError:
        return (0,)


def state_out(row: sqlite3.Row, names: Dict[int, str]) -> Dict[str, Any]:
    blocked = "excluded" if not row["agent_managed"] else "level" if row["permission"] != "full" else ""
    return {"server_id": row["id"], "server_name": row["alias"] or row["name"], "state": row["ssh_state"], "blocked": blocked,
            "error": row["ssh_error"], "via": names.get(row["ssh_via"] or 0, ""), "port": row["ssh_port"], "checked": row["ssh_checked"]}


def overview(db: sqlite3.Connection, ws: int) -> Dict[str, Any]:
    rows = db.execute("SELECT * FROM servers WHERE workspace_id=? ORDER BY role DESC, name", (ws,)).fetchall()
    names = {r["id"]: r["alias"] or r["name"] for r in rows}
    key = db.execute("SELECT public_key FROM ssh_keys WHERE workspace_id=?", (ws,)).fetchone()
    return {"public_key": key["public_key"] if key else "", "servers": [state_out(r, names) for r in rows]}


def _set(db: sqlite3.Connection, ws: int, sid: int, state: str, error: str = "") -> None:
    db.execute("UPDATE servers SET ssh_state=?, ssh_error=?, ssh_checked=? WHERE id=? AND workspace_id=?",
               (state, error, int(time.time()), sid, ws))


def request(db: sqlite3.Connection, ws: int, user_id: int, ids: Optional[List[int]]) -> int:
    """Ask for the key on these servers (all allowed ones when `ids` is None). Excluded and read-level servers are never touched."""
    rows = db.execute("SELECT * FROM servers WHERE workspace_id=?", (ws,)).fetchall()
    if ids is not None:
        by_id = {r["id"]: r for r in rows}
        if any(i not in by_id for i in ids):
            raise DLError("server.not_found")
        rows = [by_id[i] for i in dict.fromkeys(ids)]
    ready = [r for r in rows if r["agent_managed"] and r["permission"] == "full"]
    if ids is not None and len(ready) != len(rows):
        raise DLError("ssh.not_allowed")
    client.public_key(db, ws, int(time.time()))
    wanted = [r for r in ready if ids is not None or r["ssh_state"] in ("", "failed")]
    for r in wanted:
        _set(db, ws, r["id"], "wanted")
        audit.record(db, ws, "ssh_key", "SSH key requested", server_id=r["id"], detail={"by": user_id})
    return len(wanted)


def remove(db: sqlite3.Connection, ws: int, user_id: int, sid: int) -> None:
    row = db.execute("SELECT * FROM servers WHERE id=? AND workspace_id=?", (sid, ws)).fetchone()
    if not row:
        raise DLError("server.not_found")
    if row["ssh_state"] in ("", "wanted"):
        _set(db, ws, sid, "")
        return
    _job(db, sid, "ssh_key_remove", {}, user_id)
    _set(db, ws, sid, "removing")
    audit.record(db, ws, "ssh_key", "SSH key removal requested", server_id=sid, detail={"by": user_id})


def retest(db: sqlite3.Connection, ws: int, sid: int) -> None:
    row = db.execute("SELECT * FROM servers WHERE id=? AND workspace_id=?", (sid, ws)).fetchone()
    if not row:
        raise DLError("server.not_found")
    if row["ssh_state"] not in ("ok", "failed") or row["ssh_host_keys"] == "[]":
        raise DLError("ssh.not_ready")
    _set(db, ws, sid, "testing")


def _job(db: sqlite3.Connection, sid: int, kind: str, args: Dict[str, Any], user_id: Optional[int]) -> None:
    if not db.execute("SELECT 1 FROM jobs WHERE server_id=? AND kind=? AND status IN ('queued','sent')", (sid, kind)).fetchone():  # ws: server_row - checked by the caller
        db.execute("INSERT INTO jobs (server_id, kind, args, created_by, created_at) VALUES (?,?,?,?,?)",  # ws: server_row - checked by the caller
                   (sid, kind, json.dumps(args), user_id, int(time.time())))


def job_done(db: sqlite3.Connection, server: sqlite3.Row, kind: str, status: str, result: Any, error: Optional[str]) -> None:
    """The agent's answer to a key job."""
    ws, sid = server["workspace_id"], server["id"]
    if error == "agent restarting":  # it was updating itself and never looked at the job
        if kind == "ssh_key_install":
            _set(db, ws, sid, "wanted")
        else:
            _set(db, ws, sid, "failed", "agent_silent")
        return
    if kind == "ssh_key_remove":
        if status == "ok":
            db.execute("UPDATE servers SET ssh_host_keys='[]', ssh_via=NULL, ssh_port=NULL WHERE id=? AND workspace_id=?", (sid, ws))
        _set(db, ws, sid, "" if status == "ok" else "failed", "" if status == "ok" else (error or "")[:200])
        return
    result = result if isinstance(result, dict) else {}
    ports = [p for p in result.get("ports") or [] if isinstance(p, int) and 0 < p < 65536]
    keys = [k for k in result.get("host_keys") or [] if isinstance(k, str) and "\n" not in k and len(k) < 2100][:6]
    if status != "ok" or not ports or not keys:
        _set(db, ws, sid, "failed", (error or "no host keys")[:200])
        return
    db.execute("UPDATE servers SET ssh_port=?, ssh_host_keys=?, ssh_via=NULL WHERE id=? AND workspace_id=?",
               (ports[0], json.dumps(keys), sid, ws))
    _set(db, ws, sid, "testing")


def _jumps(db: sqlite3.Connection, ws: int, row: sqlite3.Row) -> List[sqlite3.Row]:
    """Servers already reachable directly, the same country first: a relay closed from abroad usually answers its neighbours."""
    found = db.execute("SELECT * FROM servers WHERE workspace_id=? AND ssh_state='ok' AND ssh_via IS NULL AND agent_managed=1 AND id<>?",
                       (ws, row["id"])).fetchall()
    found.sort(key=lambda r: (r["country"] != row["country"], r["role"] != row["role"], r["id"]))
    return found[:MAX_JUMPS]


def test(db: sqlite3.Connection, ws: int, row: sqlite3.Row) -> bool:
    """Connect directly, then through a neighbour; remember what worked."""
    error = ""
    for jump in [None] + _jumps(db, ws, row):
        try:
            res = client.run(db, ws, row, "id -u", 20, jump)
        except client.SshError as exc:
            error = error or str(exc)
            if str(exc) in ("denied", "host_key", "no_key", "no_host_key", "no_address", "no_client") and jump is None:
                break  # it answered (or cannot be tried at all): another way in would not change that
            continue
        if res.code == 0 and res.output.strip().splitlines()[-1:] == ["0"]:
            db.execute("UPDATE servers SET ssh_via=? WHERE id=? AND workspace_id=?", (jump["id"] if jump is not None else None, row["id"], ws))
            _set(db, ws, row["id"], "ok")
            return True
        error = error or "not_root"
    _set(db, ws, row["id"], "failed", error or "unreachable")
    return False


def run_on(db: sqlite3.Connection, ws: int, sid: int, script: str, timeout: int) -> client.Result:
    """A script on a server whose SSH is ready, the way that worked in its last test."""
    row = db.execute("SELECT * FROM servers WHERE id=? AND workspace_id=?", (sid, ws)).fetchone()
    if not row or row["ssh_state"] != "ok":
        raise client.SshError("not_ready")
    jump = db.execute("SELECT * FROM servers WHERE id=? AND workspace_id=?", (row["ssh_via"], ws)).fetchone() if row["ssh_via"] else None
    return client.run(db, ws, row, script, timeout, jump)


def tick(now: Optional[int] = None) -> None:
    now = int(now or time.time())
    db = connect()
    try:
        for row in db.execute("SELECT * FROM servers WHERE ssh_state='wanted'").fetchall():  # ws: retention - every workspace's queue
            if not row["last_seen"] or not row["agent_managed"] or row["permission"] != "full":
                continue  # not enrolled yet, or the owner closed it meanwhile
            if _version(row) < MIN_AGENT:
                recent = db.execute("SELECT 1 FROM jobs WHERE server_id=? AND kind='self_update' AND done_at>?", (row["id"], now - UPDATE_WAIT_S)).fetchone()  # ws: server_row - the server just read
                if servers.agent_outdated(row["agent_version"]) and not recent:
                    _job(db, row["id"], "self_update", {}, None)
                continue
            _job(db, row["id"], "ssh_key_install", {"public_key": client.public_key(db, row["workspace_id"], now)}, None)
            _set(db, row["workspace_id"], row["id"], "installing")
        for row in db.execute("SELECT * FROM servers WHERE ssh_state IN ('installing','removing') AND ssh_checked<?", (now - STALE_S,)).fetchall():  # ws: retention - every workspace's queue
            db.execute("UPDATE jobs SET status='error', error='no result from the agent', done_at=? WHERE server_id=? AND kind IN (?,?) "  # ws: caller_row - the server just read
                       "AND status IN ('queued','sent')", (now, row["id"], *JOB_KINDS))
            _set(db, row["workspace_id"], row["id"], "failed", "agent_silent")
        due = db.execute("SELECT * FROM servers WHERE ssh_state='testing' OR (ssh_state='ok' AND ssh_checked<?) "  # ws: retention - every workspace's queue
                         "OR (ssh_state='failed' AND ssh_error IN ('unreachable','timeout') AND ssh_checked<?) ORDER BY ssh_state DESC, id",  # ws: retention - every workspace's queue
                         (now - RETEST_S, now - RETRY_S)).fetchall()
        direct_failed = []
        for row in due:
            if not test(db, row["workspace_id"], row):
                direct_failed.append(row)
        for row in direct_failed:  # neighbours tested in this round may now serve as a jump
            fresh = db.execute("SELECT * FROM servers WHERE id=? AND workspace_id=?", (row["id"], row["workspace_id"])).fetchone()
            if fresh and fresh["ssh_error"] in ("unreachable", "timeout"):
                test(db, fresh["workspace_id"], fresh)
    finally:
        db.close()


def run_forever(app, stop: threading.Event) -> None:
    while not stop.wait(10):
        try:
            tick()
        except Exception:
            log.exception("ssh tick failed")
