"""Per-address connection quality for servers that serve failover records from several IPs.

An Iranian operator can drop packets toward one busy address of a server while the server's other addresses stay clean:
the server, its tunnels and the probes from datacenters all look healthy, and only that operator's users suffer. Every
round a short capture on the server counts the new TCP connections per address and per client network (/16), and how many
of them had to send their first SYN again. A network that resends often on one address but stays clean on another
address of the same server points at that address. Two rounds in a row and, with the owner's `ip_switch` on, the group
serving from it moves to the least busy clean address of the same server; with the switch off the owner only gets a
message. The capture is read-only and runs only on servers with `ipcheck_on` and a working SSH operator.
"""
import ipaddress
import json
import logging
import re
import sqlite3
import time
from html import escape
from typing import Any, Dict, List, Optional, Tuple

from ... import failover
from ...automation import name_lock, recipients
from ...db import connect
from ...errors import DLError
from ...workspaces import member_role
from ..credentials import service as credentials
from ..settings.router import thresholds
from ..ssh import client as ssh_client
from ..ssh import service as ssh
from . import service as groups

log = logging.getLogger("dl.ip_health")

INTERVAL_S = 600  # one capture per server
CAPTURE_S = 20
MAX_PACKETS = 60000
MIN_CONNS = 80  # a client network needs this many new connections on an address in one round to be judged there
MIN_CLIENTS = 10  # ... from this many client addresses: one busy client or scanner never moves a name
CONTROL_CONNS = 30  # ... and this many on another address of the same server to compare with
BAD_RATIO = 0.30  # resent first SYNs on the address
CLEAN_RATIO = 0.15  # ... while the other address stays under this
ROUNDS = 2  # rounds in a row an address must look bad before anything moves
COOLDOWN_S = 1800  # after a move the server's names stay put this long, so load that follows a name cannot ping-pong it
FOLLOW_S = 6 * 3600  # a name we moved whose new address turns bad within this time carries the problem with it: it stays
TELL_EVERY_S = 3600
KEEP_S = 3 * 86400
LINE = re.compile(r"^(\d{1,3}(?:\.\d{1,3}){3}) (\d{1,3}\.\d{1,3}) (\d+) (\d+) (\d+)$")

# Counts SYNs without ACK to the given addresses; a client ip:port seen twice resent its first SYN.
SCRIPT = r"""set -u
command -v tcpdump >/dev/null 2>&1 || { echo no_tcpdump; exit 3; }
IF=$(ip -4 -o route get 1.1.1.1 2>/dev/null | sed -n 's/.* dev \([^ ]*\).*/\1/p')
[ -n "$IF" ] || { echo no_route; exit 3; }
F=$(mktemp --suffix=.pcap /tmp/dl-ipq.XXXXXX)  # AppArmor lets tcpdump read back only *.pcap files
timeout @SECS@ tcpdump -nn -i "$IF" -c @MAX@ -w "$F" 'tcp[tcpflags] & (tcp-syn|tcp-ack) == tcp-syn and not dst port 22 and (@HOSTS@)' >/dev/null 2>&1
tcpdump -nn -r "$F" 2>/dev/null | awk '
  $2 == "IP" { split($3, s, "."); split($5, d, ".");
    k = d[1] "." d[2] "." d[3] "." d[4] " " s[1] "." s[2]; c = $3;
    h = s[1] "." s[2] "." s[3] "." s[4]; if (!((k, h) in who)) { who[k, h] = 1; u[k]++ }
    if (!(c in seen)) { seen[c] = 1; n[k]++ } else if (seen[c] == 1) { seen[c] = 2; r[k]++ } }
  END { for (k in n) if (n[k] >= 5) print k, n[k], r[k] + 0, u[k] }'
rm -f "$F"
echo done
"""

_told: Dict[Tuple[int, str], int] = {}  # (server, address) -> when the owner last heard about it without a move
_tried: Dict[int, int] = {}  # server -> last capture attempt, so a quiet server or a failed SSH waits a full interval


def script_for(addresses: List[str]) -> str:
    hosts = []
    for a in addresses:
        ip = ipaddress.ip_address(a)  # only addresses the panel holds, checked again before they reach a shell
        if ip.version == 4:
            hosts.append("dst host %s" % ip)
    return SCRIPT.replace("@SECS@", str(CAPTURE_S)).replace("@MAX@", str(MAX_PACKETS)).replace("@HOSTS@", " or ".join(hosts))


Row = Tuple[str, str, int, int, int]  # (address, client /16, connections, resent, client addresses)


def parse(out: str) -> Optional[List[Row]]:
    """Rows of one capture, or None when it did not finish."""
    lines = [x.strip() for x in out.strip().splitlines()]
    if not lines or lines[-1] != "done":
        return None
    rows = []
    for line in lines[:-1]:
        m = LINE.match(line)
        if m:
            n = int(m[3])
            rows.append((m[1], m[2], n, min(int(m[4]), n), int(m[5])))
    return rows


def judge(rows: List[Row]) -> Dict[str, Dict[str, Any]]:
    """Per address: its connections, and the client networks that resend there but not on another address of the server."""
    by: Dict[str, Dict[str, Tuple[int, int]]] = {}
    clients: Dict[Tuple[str, str], int] = {}
    for ip, prefix, n, r, u in rows:
        by.setdefault(ip, {})[prefix] = (n, r)
        clients[(ip, prefix)] = u
    out = {}
    for ip, nets in by.items():
        bad = []
        for prefix, (n, r) in nets.items():
            if n < MIN_CONNS or clients[(ip, prefix)] < MIN_CLIENTS or r / n < BAD_RATIO:
                continue
            # the same network fine on another address: the loss is toward this address, not in that network itself
            if any(o != ip and prefix in other and other[prefix][0] >= CONTROL_CONNS and other[prefix][1] / other[prefix][0] < CLEAN_RATIO
                   for o, other in by.items()):
                bad.append({"prefix": prefix, "conns": n, "ratio": round(r / n, 3)})
        out[ip] = {"conns": sum(n for n, _ in nets.values()), "bad": sorted(bad, key=lambda b: -b["conns"])}
    return out


def store(db: sqlite3.Connection, sid: int, now: int, rows: List[Row]) -> None:
    db.executemany("INSERT INTO ip_samples (server_id, ts, ip, prefix, conns, retried, clients) VALUES (?,?,?,?,?,?,?)",  # ws: server_row - the server just read
                   [(sid, now, *row) for row in rows])


def rounds(db: sqlite3.Connection, sid: int, now: int) -> List[Dict[str, Dict[str, Any]]]:
    """The judgements of the server's recent rounds, newest first; a gap in the rounds starts the count again."""
    since = now - ROUNDS * INTERVAL_S - 300
    stamps = [r["ts"] for r in db.execute("SELECT DISTINCT ts FROM ip_samples WHERE server_id=? AND ts>? ORDER BY ts DESC LIMIT ?",  # ws: server_row - the server just read
                                          (sid, since, ROUNDS))]
    return [judge([(r["ip"], r["prefix"], r["conns"], r["retried"], r["clients"]) for r in db.execute(
        "SELECT ip, prefix, conns, retried, clients FROM ip_samples WHERE server_id=? AND ts=?", (sid, t))])  # ws: server_row - the server just read
        for t in stamps]


def measure(db: sqlite3.Connection, server: sqlite3.Row, now: int) -> Optional[int]:
    """One capture on the server; returns how many rows it stored, or None when it could not run."""
    ws = server["workspace_id"]
    addresses = groups.addresses_of(db, ws, server, "A")
    if len(addresses) < 2:
        return None
    try:
        res = ssh.run_on(db, ws, server["id"], script_for(addresses), CAPTURE_S + 30)
    except ssh_client.SshError as exc:
        log.warning("ip check on server %d: %s", server["id"], exc)
        return None
    rows = parse(res.output)
    if rows is None:
        log.warning("ip check on server %d did not finish", server["id"])
        return None
    store(db, server["id"], now, rows)
    return len(rows)


def _groups_on(db: sqlite3.Connection, ws: int, sid: int, address: str) -> List[sqlite3.Row]:
    """Enabled groups whose main is the server and whose record serves from the address."""
    out = []
    for g in db.execute("SELECT * FROM failover_groups WHERE workspace_id=? AND enabled=1 ORDER BY id", (ws,)):
        ids = groups._member_ids(db, ws, g["id"])
        if ids and ids[0] == sid and json.loads(g["state"] or "{}").get("current") == address:
            out.append(g)
    return out


def _moved_lately(db: sqlite3.Connection, ws: int, sid: int, now: int) -> bool:
    for g in db.execute("SELECT state FROM failover_groups WHERE workspace_id=?", (ws,)):
        last = json.loads(g["state"] or "{}").get("last_switch") or {}
        if last.get("reason") == "ip_bad" and last.get("to_server_id") == sid and now - last.get("at", 0) < COOLDOWN_S:
            return True
    return False


def follows(g: sqlite3.Row, address: str, now: int) -> bool:
    """The group was moved to this address for a bad address lately and this one went bad too: the loss follows its users
    (an operator limiting by volume per address, or the users' own side), so another move only shuffles it."""
    last = json.loads(g["state"] or "{}").get("last_switch") or {}
    return last.get("reason") == "ip_bad" and last.get("to_address") == address and now - last.get("at", 0) < FOLLOW_S


def decide(db: sqlite3.Connection, tg: Any, now: int) -> List[str]:
    """Acts on every checked server's last rounds; returns what it did, for the log and the tests."""
    done = []
    for server in db.execute("SELECT * FROM servers WHERE ipcheck_on=1 ORDER BY id").fetchall():  # ws: retention - every workspace's queue
        ws, sid = server["workspace_id"], server["id"]
        seen = rounds(db, sid, now)
        if len(seen) < ROUNDS:
            continue
        latest = seen[0]
        addresses = groups.addresses_of(db, ws, server, "A")
        bad = [a for a in addresses if all(r.get(a, {}).get("bad") for r in seen)]
        if not bad or _moved_lately(db, ws, sid, now):
            continue
        clean = sorted((a for a in addresses if a not in bad and not latest.get(a, {}).get("bad")),
                       key=lambda a: latest.get(a, {}).get("conns", 0))
        name = server["alias"] or server["name"]

        def notify(text: str, ws: int = ws) -> None:
            for person in recipients(db, ws):
                if tg:
                    tg.send(person["tg_id"], text)

        th = thresholds(db, ws)
        for address in bad:
            nets = latest[address]["bad"]
            why = "، ".join("%s.x.x %d٪" % (b["prefix"], round(100 * b["ratio"])) for b in nets[:3])
            moved, followed = False, []
            if th["ip_switch"]:
                for g in _groups_on(db, ws, sid, address):
                    if member_role(db, ws, g["owner_id"]) != "owner":
                        continue
                    if follows(g, address, now):
                        followed.append(g["name"])
                        continue
                    target = next((a for a in clean if failover.verdict(db, ws, a, g["port"], now, groups.spacing(g["down_after_s"])) == "up"), None)
                    if not target:
                        continue
                    try:
                        _, token = credentials.secret(db, ws, g["credential_id"], ("cloudflare",))
                        with name_lock(g["name"]):
                            moved = groups.move_home(db, ws, g["id"], token, target, now, why, notify)
                    except (DLError, *groups.CLOUD_FAILURES):
                        log.error("ip check: moving group %d failed", g["id"])
                    if moved:
                        done.append("moved %s %s->%s" % (g["name"], address, target))
                        break  # one name per round: the next rounds show where the load went
            if moved:
                break
            if now - _told.get((sid, address), 0) >= TELL_EVERY_S:
                _told[(sid, address)] = now
                if followed:
                    tail = "\n%s پیش‌تر به همین IP منتقل شده بود و مشکل با کاربرهایش آمد؛ دوباره منتقل نمی‌شود." % escape("، ".join(followed))
                else:
                    tail = "" if th["ip_switch"] else "\nجابه‌جایی خودکار خاموش است."
                notify("⚠️ <b>%s</b> · <code>%s</code>\n%s: %s%s" % (escape(name), address, groups.WORDS["ip_bad"], escape(why), tail))
                done.append("told %s %s%s" % (name, address, " (follows %s)" % ",".join(followed) if followed else ""))
    return done


def run(app, stop) -> None:
    """Capture on each checked server every INTERVAL_S, then act on the rounds."""
    while not stop.wait(60):
        db = connect()
        try:
            now = int(time.time())
            for server in db.execute("SELECT * FROM servers WHERE ipcheck_on=1 AND ssh_state='ok' ORDER BY id").fetchall():  # ws: retention - every workspace's queue
                if now - _tried.get(server["id"], 0) >= INTERVAL_S - 30:
                    _tried[server["id"]] = now
                    measure(db, server, int(time.time()))
            for line in decide(db, getattr(app.state, "tg", None), int(time.time())):
                log.info("ip check: %s", line)
            db.execute("DELETE FROM ip_samples WHERE ts<?", (now - KEEP_S,))  # ws: retention - every workspace's old rows
        except Exception:
            log.exception("ip check round failed")
        finally:
            db.close()
