"""Running an approved or ordered change: over SSH with a rollback that is armed on the server first, or in Cloudflare."""
import base64
import json
import logging
import re
import sqlite3
import threading
import time
from typing import Any, Dict, Tuple

from ... import audit, vault
from ...errors import DLError
from ..ssh import client as ssh
from ..ssh import service as ssh_service
from . import commands

log = logging.getLogger("dl.ai.operate")
RUN_KINDS = ("server_change", "dns_change")
READ_TIMEOUT_S = 60
VERIFY_TIMEOUT_S = 60
VERIFY_TRIES = 3
ROLLBACK_MARGIN_S = 420  # longer than every verify try together, so the timer never fires under a change that passed
RESULT_MAX = 6000
SECRET = re.compile(r"\{\{secret:([a-z0-9][a-z0-9-]{0,39})\}\}")
SSH_WORDS = {
    "not_ready": "the panel has no SSH access to this server yet", "unreachable": "SSH did not connect", "timeout": "SSH timed out",
    "denied": "the server refused the panel's key", "host_key": "the server's host key changed; the owner must check it",
}
_locks: Dict[int, threading.Lock] = {}
_guard = threading.Lock()


def _lock(sid: int) -> threading.Lock:
    with _guard:
        return _locks.setdefault(sid, threading.Lock())


def fill(ws: int, text: str) -> Tuple[str, list]:
    """Puts the real value where the model wrote {{secret:name}}; the model and the stored action only ever hold the name."""
    used = []

    def put(m):
        used.append(vault.derive(ws, m.group(1)))
        return used[-1]
    return SECRET.sub(put, text), used


def clean(text: str, used: list) -> str:
    for value in used:
        text = text.replace(value, "[secret]")
    return commands.redact(text)


def read(db: sqlite3.Connection, ws: int, sid: int, command: str) -> str:
    res = ssh_service.run_on(db, ws, sid, command, READ_TIMEOUT_S)
    return "exit %d\n%s" % (res.code, commands.redact(res.output))


def _b64(text: str) -> str:
    return base64.b64encode(text.encode()).decode()


def _change(db: sqlite3.Connection, ws: int, action: sqlite3.Row) -> Tuple[bool, str]:
    args, sid, rollback = json.loads(action["args"]), action["server_id"], action["rollback"].strip()
    timeout = min(max(int(args.get("timeout_s") or 120), 10), 900)
    command, used = fill(ws, args["command"])
    verify, more = fill(ws, args["verify"])
    undo, last = fill(ws, rollback)
    used += more + last
    folder, unit = "/root/.dl-changes/%d" % action["id"], "dl-rollback-%d" % action["id"]
    script = ["set -e", "umask 077", "mkdir -p %s" % folder, "echo %s | base64 -d > %s/apply.sh" % (_b64("set -e\n" + command + "\n"), folder)]
    if undo:
        script += ["echo %s | base64 -d > %s/rollback.sh" % (_b64(undo + "\n"), folder),
                   "systemd-run --quiet --collect --unit=%s --on-active=%d /bin/bash %s/rollback.sh || { echo 'the rollback timer could not be armed; nothing was changed'; exit 97; }"
                   % (unit, timeout + ROLLBACK_MARGIN_S, folder)]
    script += ["set +e", "timeout -k 5 %d bash %s/apply.sh; rc=$?" % (timeout, folder), "rm -f %s/apply.sh" % folder, "exit $rc"]
    try:
        res = ssh_service.run_on(db, ws, sid, "\n".join(script) + "\n", timeout + 30)
        code, out = res.code, clean(res.output, used)
    except ssh.SshError as exc:
        if str(exc) in ("not_ready", "denied", "host_key", "no_key", "no_host_key", "no_address"):
            return False, "nothing was changed: " + SSH_WORDS.get(str(exc), str(exc))
        code, out = -1, "the connection was lost while the change ran (%s)" % exc
    if code == 97:
        return False, out
    checked = ""
    if code == 0:
        for attempt in range(VERIFY_TRIES):  # a new connection each time: it also proves the server still lets us in
            time.sleep(4 if attempt == 0 else 10)
            try:
                res = ssh_service.run_on(db, ws, sid, verify, VERIFY_TIMEOUT_S)
                checked = clean(res.output, used)[-2000:]
                if res.code == 0:
                    if undo and not _disarm(db, ws, sid, unit):
                        return False, "the check passed but the rollback timer could not be stopped: the change will be undone by itself\n" + out
                    return True, "output:\n%s\ncheck passed:\n%s" % (out[-3500:], checked)
            except ssh.SshError as exc:
                checked = "SSH failed: %s" % exc
    head = "the command failed (exit %d)" % code if code else "the check did not pass"
    if not undo:
        return False, "%s; there is no rollback for this change\noutput:\n%s\ncheck:\n%s" % (head, out[-3500:], checked)
    try:
        back = ssh_service.run_on(db, ws, sid, "systemctl stop %s.timer 2>/dev/null; bash %s/rollback.sh" % (unit, folder), 120)
        tail = "rolled back (exit %d): %s" % (back.code, clean(back.output, used)[-800:])
    except ssh.SshError:
        tail = "the server does not answer now; its own timer runs the rollback within %d minutes" % ((timeout + ROLLBACK_MARGIN_S) // 60 + 1)
    return False, "%s; %s\noutput:\n%s\ncheck:\n%s" % (head, tail, out[-3000:], checked)


def _disarm(db: sqlite3.Connection, ws: int, sid: int, unit: str) -> bool:
    for _ in range(2):
        try:
            if ssh_service.run_on(db, ws, sid, "systemctl stop %s.timer; ! systemctl is-active --quiet %s.timer" % (unit, unit), 30).code == 0:
                return True
        except ssh.SshError:
            time.sleep(3)
    return False


def _dns(db: sqlite3.Connection, ws: int, action: sqlite3.Row, user_id: int) -> Tuple[bool, str]:
    from ..cloudflare import service as cf
    from ..cloudflare.schemas import CfRecordIn

    a = json.loads(action["args"])
    cid, zone = a["credential_id"], a["zone_id"]
    if a["op"] == "delete":
        cf.delete(db, ws, user_id, cid, zone, a["record_id"], a["expected"])
        return True, "deleted; it can be put back from the log on the Cloudflare page"
    rec = CfRecordIn(**a["record"])
    if a["op"] == "create":
        cf.create(db, ws, user_id, cid, zone, rec)
    else:
        cf.update(db, ws, user_id, cid, zone, a["record_id"], a["expected"], rec)
    return True, "saved in Cloudflare; it can be undone from the log on the Cloudflare page"


def run_action(db: sqlite3.Connection, ws: int, aid: int, user_id: int) -> Tuple[bool, str]:
    """Run one stored action that is already marked queued, exactly as stored, and record how it ended."""
    action = db.execute("SELECT * FROM ai_actions WHERE id=? AND workspace_id=?", (aid, ws)).fetchone()
    try:
        if action["kind"] == "dns_change":
            ok, text = _dns(db, ws, action, user_id)
        else:
            row = db.execute("SELECT agent_managed, permission FROM servers WHERE id=? AND workspace_id=?", (action["server_id"], ws)).fetchone()
            if not row or not row["agent_managed"] or row["permission"] != "full":
                ok, text = False, "nothing was changed: the owner closed this server to the assistant"
            else:
                with _lock(action["server_id"]):
                    ok, text = _change(db, ws, action)
    except DLError as exc:
        ok, text = False, "refused: " + exc.code
    except Exception:
        log.exception("action %d failed", aid)
        ok, text = False, "internal error; if a rollback timer was armed the server undoes the change by itself"
    db.execute("UPDATE ai_actions SET status=?, result=? WHERE id=? AND workspace_id=?", ("done" if ok else "failed", text[:RESULT_MAX], aid, ws))
    audit.record(db, ws, "ai_action", "%s %s" % (action["kind"], "done" if ok else "failed"), server_id=action["server_id"],
                 detail={"action_id": aid, "by": user_id, "auto": bool(action["auto"]), "title": json.loads(action["args"]).get("title", "")})
    return ok, text[:RESULT_MAX]
