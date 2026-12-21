"""What the model may do: read the fleet, run read-only checks, read the skill, and propose changes. It never runs a change itself."""
import json
import sqlite3
import time
from typing import Any, Callable, Dict, List, Optional

from ...deps import Actor
from ...errors import DLError
from ..overview.service import issues
from ..reports import briefing as briefing_svc
from ..reports import guides_fa, playbooks, render
from ..servers import service as svc
from ..servers.router import create_job
from ..servers.schemas import JobCreate
from . import kb

CHECK_KINDS = sorted(svc.SAFE_KINDS | svc.DIAG_KINDS)
# a change the model may propose; nothing outside this list can even be asked for
ACTION_KINDS = ("service_restart", "tunnel_restart", "nft_reload", "sysctl_apply", "ipset_sync", "vacuum_logs",
                "apt_upgrade_safe", "reboot")
# what the owner may put in the auto list: reversible or harmless, with the agent's pre-check and backup where it changes state
AUTO_OK = ("vacuum_logs", "tunnel_restart", "service_restart", "nft_reload", "sysctl_apply")
# panel settings the model may propose; never in the auto list, they run only after an approve click
CONFIG_KINDS = ("dns_failover_group",)
SPEED_KINDS = ("speedtest_down", "speedtest_up")
MAX_SPEED_SERVERS = 6
SPEED_WAIT_S = 170
QUALITY_WINDOW_S = 1800
CHECK_WAIT_S = 100
TEXT_CAP = 14000


class Ctx:
    def __init__(self, db: sqlite3.Connection, ws: int, actor: Actor, conversation_id: int,
                 progress: Callable[[str], None], propose: Callable[[Dict[str, Any]], str]):
        self.db, self.ws, self.actor, self.conversation_id = db, ws, actor, conversation_id
        self.progress, self.propose = progress, propose


def managed(db: sqlite3.Connection, ws: int) -> List[sqlite3.Row]:
    return db.execute("SELECT * FROM servers WHERE workspace_id=? AND agent_managed=1 ORDER BY id", (ws,)).fetchall()


def excluded_names(db: sqlite3.Connection, ws: int) -> List[str]:
    return [r["alias"] or r["name"] for r in db.execute("SELECT name, alias FROM servers WHERE workspace_id=? AND agent_managed=0", (ws,))]


def _server(ctx: Ctx, sid: Any) -> sqlite3.Row:
    if not isinstance(sid, int):
        raise ToolError("server_id must be a number from list_servers")
    row = ctx.db.execute("SELECT * FROM servers WHERE id=? AND workspace_id=?", (sid, ctx.ws)).fetchone()
    if not row:
        raise ToolError("no server %s in this fleet" % sid)
    if not row["agent_managed"]:
        raise ToolError("server %s is excluded from the agent by the owner; do not check or change it" % sid)
    return row


class ToolError(Exception):
    pass


def _json(data: Any) -> str:
    text = json.dumps(data, ensure_ascii=False, default=str)
    return text if len(text) <= TEXT_CAP else text[:TEXT_CAP] + " ...[cut]"


def _categories(ctx: Ctx) -> Dict[int, str]:
    return {r["id"]: r["name"] for r in ctx.db.execute("SELECT id, name FROM categories WHERE workspace_id=?", (ctx.ws,))}


def fleet_briefing(ctx: Ctx, detail: str = "brief") -> str:
    text = render.briefing_md(briefing_svc.build(ctx.db, ctx.ws, "full" if detail == "full" else "brief"))
    skip = excluded_names(ctx.db, ctx.ws)
    if skip:
        text += "\n\nExcluded by the owner (never check or change): " + ", ".join(skip)
    return text[:40000]


def list_servers(ctx: Ctx) -> str:
    cats, open_by = _categories(ctx), {}
    for i in issues(ctx.db, ctx.ws):
        if not i.get("acked"):
            open_by[i["server_id"]] = open_by.get(i["server_id"], 0) + 1
    rows = []
    for r in managed(ctx.db, ctx.ws):
        s = svc.server_out(r)
        rows.append({"id": s["id"], "name": s["alias"] or s["name"], "category": cats.get(s["category_id"] or 0, ""),
                     "role": s["role"], "status": s["status"], "ip": s["public_ip"], "country": s["country"], "city": s["city"],
                     "org": s["org"], "agent": s["agent_version"], "permission": s["permission"], "open_issues": open_by.get(s["id"], 0)})
    return _json(rows)


def server_detail(ctx: Ctx, server_id: int) -> str:
    row = _server(ctx, server_id)
    s = svc.server_out(row)
    found = [i for i in issues(ctx.db, ctx.ws) if i["server_id"] == row["id"]]
    jobs = [dict(j) for j in ctx.db.execute(  # ws: server_row - checked by _server
        "SELECT id, kind, status, created_at, done_at, substr(result,1,600) AS result, error FROM jobs WHERE server_id=? "
        "ORDER BY id DESC LIMIT 8", (row["id"],))]
    keep = ("id", "name", "alias", "role", "status", "permission", "public_ip", "country", "city", "org", "agent_version",
            "agent_outdated", "last_seen", "latest", "system")
    return _json({"server": {k: s[k] for k in keep}, "issues": found[:30], "recent_jobs": jobs})


def open_issues(ctx: Ctx, server_id: Optional[int] = None) -> str:
    ok = {r["id"] for r in managed(ctx.db, ctx.ws)}
    found = [i for i in issues(ctx.db, ctx.ws) if i["server_id"] in ok and (server_id is None or i["server_id"] == server_id)]
    return _json(found[:80])


def playbook(ctx: Ctx, code: str) -> str:
    pb, matched = playbooks.find(str(code)[:120])
    g = guides_fa.guide(pb["code"]) or guides_fa.GENERIC
    return ("matched: %s\n\n" % matched) + render.playbook_md(pb) + "\n\n" + render.guide_fa_md(g)


def recent_changes(ctx: Ctx, hours: int = 24) -> str:
    since = int(time.time()) - max(1, min(int(hours), 24 * 30)) * 3600
    rows = [dict(r) for r in ctx.db.execute(
        "SELECT ts, kind, title, server_id FROM events WHERE workspace_id=? AND ts>=? ORDER BY ts DESC LIMIT 150", (ctx.ws, since))]
    return _json(rows)


def run_check(ctx: Ctx, server_id: int, kind: str, args: Optional[Dict[str, Any]] = None) -> str:
    """A read-only job on one server; waits for the agent's answer."""
    row = _server(ctx, server_id)
    if kind not in CHECK_KINDS:
        raise ToolError("kind must be one of %s; changes go through propose_action" % ", ".join(CHECK_KINDS))
    if (row["last_seen"] or 0) < time.time() - 120:
        raise ToolError("the server's agent is not reporting, so it cannot run a check")
    try:
        job = create_job(row["id"], JobCreate(kind=kind, args=args or {}), ctx.actor, ctx.ws, ctx.db)
    except DLError as exc:
        raise ToolError("refused: %s" % exc.code) from None
    except ValueError:
        raise ToolError("invalid arguments") from None
    ctx.progress("بررسی %s روی «%s»" % (kind, row["alias"] or row["name"]))
    deadline = time.time() + CHECK_WAIT_S
    while time.time() < deadline:
        j = ctx.db.execute("SELECT status, result, error FROM jobs WHERE id=? AND server_id=?",  # ws: server_row - checked by _server
                           (job["id"], row["id"])).fetchone()
        if j and j["status"] not in ("queued", "sent"):
            return _json({"status": j["status"], "result": json.loads(j["result"]) if j["result"] else None, "error": j["error"]})
        time.sleep(3)
    return _json({"status": "timeout", "note": "no answer from the agent in %d s; the job stays queued" % CHECK_WAIT_S})


def propose_action(ctx: Ctx, server_id: int, kind: str, args: Optional[Dict[str, Any]] = None, reason: str = "",
                   rollback: str = "") -> str:
    row = _server(ctx, server_id)
    args = args or {}
    if kind not in ACTION_KINDS:
        raise ToolError("kind must be one of %s" % ", ".join(ACTION_KINDS))
    if not svc.job_args_valid(kind, args):
        raise ToolError("invalid arguments for %s" % kind)
    if row["permission"] not in ("safe", "full"):
        raise ToolError("server permission is 'read': no change can run there. Tell the owner the fix to do by hand instead.")
    if not reason.strip() or not rollback.strip():
        raise ToolError("give a reason and a rollback")
    return ctx.propose({"server": row, "kind": kind, "args": args, "reason": reason.strip()[:600], "rollback": rollback.strip()[:600]})


def routes_map(ctx: Ctx) -> str:
    """Which Iran relay is joined to which foreign server, with state, loss, ports and, where the agents report it, traffic share."""
    from ..bgp import service as bgp
    data = bgp.build(ctx.db, ctx.ws)
    ok = {s["id"] for s in managed(ctx.db, ctx.ws)}
    names = {n["id"]: n["name"] for n in data["relays"] + data["exits"]}
    relays: Dict[int, Dict[str, Any]] = {}
    for e in data["edges"]:
        if e["relay_id"] not in ok or e["exit_id"] not in ok:
            continue
        r = relays.setdefault(e["relay_id"], {"relay": names.get(e["relay_id"], "#%d" % e["relay_id"]), "relay_id": e["relay_id"], "exits": []})
        r["exits"].append({k: v for k, v in e.items() if k not in ("relay_id", "ips")} | {"exit": names.get(e["exit_id"], "")})
    extra = {k: data[k] for k in ("summary", "relay_totals", "exit_totals") if k in data}
    return _json({"relays": list(relays.values()), **extra,
                  "note": "state comes from relay probes; traffic fields appear only where agents report byte counters"})


def connection_quality(ctx: Ctx, server_id: Optional[int] = None) -> str:
    """Last 30 minutes: ICMP loss/RTT and real TCP connect success seen from the relays, per target server."""
    since = int(time.time()) - QUALITY_WINDOW_S
    rows = [s for s in managed(ctx.db, ctx.ws) if s["public_ip"] and (server_id is None or s["id"] == int(server_id))]
    out = []
    for s in rows:
        p = ctx.db.execute(
            "SELECT COUNT(*) n, AVG(pg.loss) loss, AVG(pg.rtt) rtt, COUNT(DISTINCT pg.server_id) relays FROM pings pg "
            "JOIN servers r ON r.id=pg.server_id WHERE r.workspace_id=? AND pg.target=? AND pg.ts>=?",
            (ctx.ws, s["public_ip"], since)).fetchone()
        t = ctx.db.execute(
            "SELECT COUNT(*) n, SUM(pr.ok) ok, AVG(CASE WHEN pr.ok=1 THEN pr.rtt END) rtt FROM probes pr "
            "JOIN servers r ON r.id=pr.server_id WHERE r.workspace_id=? AND pr.target=? AND pr.ts>=?",
            (ctx.ws, s["public_ip"], since)).fetchone()
        out.append({"id": s["id"], "name": s["alias"] or s["name"], "role": s["role"],
                    "icmp": {"samples": p["n"], "loss_pct": round(p["loss"], 1) if p["loss"] is not None else None,
                             "rtt_ms": round(p["rtt"]) if p["rtt"] is not None else None, "from_relays": p["relays"]},
                    "tcp": {"samples": t["n"], "ok_pct": round(100.0 * (t["ok"] or 0) / t["n"], 1) if t["n"] else None,
                            "rtt_ms": round(t["rtt"]) if t["rtt"] is not None else None}})
    return _json({"window_s": QUALITY_WINDOW_S, "servers": out,
                  "note": "ICMP alone can be rate-limited; TCP ok% is what customers feel. No samples = not measured."})


def speed_test(ctx: Ctx, server_ids: List[int], direction: str = "down") -> str:
    """A speed test on up to six servers at once (read-only jobs), waiting for all answers."""
    kind = "speedtest_up" if direction == "up" else "speedtest_down"
    ids = list(dict.fromkeys(int(i) for i in server_ids))[:MAX_SPEED_SERVERS]
    if not ids:
        raise ToolError("give one to six server ids")
    jobs: Dict[int, Any] = {}
    out: Dict[str, Any] = {}
    for sid in ids:
        try:
            row = _server(ctx, sid)
        except ToolError as exc:
            out[str(sid)] = {"error": str(exc)}
            continue
        name = row["alias"] or row["name"]
        if (row["last_seen"] or 0) < time.time() - 120:
            out[name] = {"error": "agent not reporting"}
            continue
        try:
            jobs[row["id"]] = (name, create_job(row["id"], JobCreate(kind=kind, args={}), ctx.actor, ctx.ws, ctx.db)["id"])
        except DLError as exc:
            out[name] = {"error": "refused: %s" % exc.code}
    ctx.progress("تست سرعت روی %d سرور" % len(jobs))
    deadline = time.time() + SPEED_WAIT_S
    while jobs and time.time() < deadline:
        for sid, (name, jid) in list(jobs.items()):
            j = ctx.db.execute("SELECT status, result, error FROM jobs WHERE id=? AND server_id=?",  # ws: server_row - checked by _server
                               (jid, sid)).fetchone()
            if j and j["status"] not in ("queued", "sent"):
                out[name] = {"status": j["status"], "result": json.loads(j["result"]) if j["result"] else None, "error": j["error"]}
                del jobs[sid]
        if jobs:
            time.sleep(3)
    for name, _ in jobs.values():
        out[name] = {"status": "timeout"}
    return _json({"kind": kind, "results": out})


def _groups():
    try:
        from ..failover_groups import service as groups
    except ImportError:
        raise ToolError("DNS failover groups are not available in this panel version") from None
    return groups


def failover_groups(ctx: Ctx) -> str:
    """The DNS failover groups: a domain, its main server and ordered backups, and where the record points now."""
    return _json(_groups().list_groups(ctx.db, ctx.ws))


def propose_failover_group(ctx: Ctx, credential_id: int, zone_id: str, name: str, main_server_id: int,
                           backup_server_ids: List[int], record_type: str = "A", down_after_s: int = 120,
                           back_after_s: int = 300, switch_back: bool = True, reason: str = "") -> str:
    """Stored as a proposal: the group is saved only after the owner approves it; nothing in Cloudflare changes now."""
    _groups()
    main = _server(ctx, main_server_id)
    backups = [int(b) for b in backup_server_ids][:3]
    if not backups:
        raise ToolError("give one to three backup servers, best first")
    for b in backups:
        _server(ctx, b)
    if int(main_server_id) in backups:
        raise ToolError("the main server cannot also be a backup")
    data = {"credential_id": int(credential_id), "zone_id": str(zone_id)[:64], "name": str(name).strip().lower()[:253],
            "record_type": record_type if record_type in ("A", "AAAA", "CNAME") else "A",
            "main_server_id": main["id"], "backup_server_ids": backups, "down_after_s": int(down_after_s),
            "back_after_s": int(back_after_s), "switch_back": bool(switch_back), "enabled": True}
    if not reason.strip():
        raise ToolError("give a reason")
    return ctx.propose({"server": main, "kind": "dns_failover_group", "args": data, "reason": reason.strip()[:600],
                        "rollback": "delete the group on the automation page; the record stays where it points"})


def knowledge_search(ctx: Ctx, query: str) -> str:
    kb.refresh()
    return _json(kb.search(str(query)[:200]))


def knowledge_read(ctx: Ctx, path: str, offset: int = 0) -> str:
    kb.refresh()
    text = kb.read(str(path)[:300], int(offset or 0))
    return text or "not found; use knowledge_search first (paths look like guides/tunnels/backhaul.md)"


def report_progress(ctx: Ctx, text: str) -> str:
    ctx.progress(str(text)[:400])
    return "ok"


def _obj(props: Dict[str, Any], required: List[str]) -> Dict[str, Any]:
    return {"type": "object", "properties": props, "required": required, "additionalProperties": False}


TOOLS: List[Dict[str, Any]] = [
    {"name": "fleet_briefing", "fn": fleet_briefing, "description": "Read FIRST. One dense Markdown document: fleet status, open issues "
     "with evidence, health, recent changes and an ordered 'check first' list.",
     "schema": _obj({"detail": {"type": "string", "enum": ["brief", "full"]}}, [])},
    {"name": "list_servers", "fn": list_servers, "description": "Every server the agent may work on: id, name, category, role, status, "
     "IP, location, agent version, permission level (read = no changes), open issue count.", "schema": _obj({}, [])},
    {"name": "server_detail", "fn": server_detail, "description": "Latest metrics, system facts, open issues with evidence and recent jobs "
     "of one server.", "schema": _obj({"server_id": {"type": "integer"}}, ["server_id"])},
    {"name": "open_issues", "fn": open_issues, "description": "Current problems with evidence and the detector's suggested next step, "
     "optionally for one server.", "schema": _obj({"server_id": {"type": "integer"}}, [])},
    {"name": "playbook", "fn": playbook, "description": "The fix guide for an issue code (e.g. tunnel_unhealthy, ping:1.2.3.4): likely "
     "causes, read-only checks, safe fixes, never-do rules.", "schema": _obj({"code": {"type": "string"}}, ["code"])},
    {"name": "recent_changes", "fn": recent_changes, "description": "Change log of the last N hours (jobs, reboots, IP changes, issues).",
     "schema": _obj({"hours": {"type": "integer", "minimum": 1, "maximum": 720}}, [])},
    {"name": "run_check", "fn": run_check, "description": "Run a READ-ONLY check on one server through its agent and wait for the result. "
     "Kinds: ping {target}, tcp_check {host, port}, speedtest_down/up, processes, ports, disk_usage, journal {unit?, lines 10-300}, "
     "traceroute {target}, http_check {url}, dns_check {target}.",
     "schema": _obj({"server_id": {"type": "integer"}, "kind": {"type": "string", "enum": CHECK_KINDS},
                     "args": {"type": "object"}}, ["server_id", "kind"])},
    {"name": "propose_action", "fn": propose_action, "description": "Propose ONE change on a server. It does not run now: the owner approves "
     "it in the panel or Telegram (or it runs at once only if its kind is in the owner's auto list). Kinds: service_restart {unit}, "
     "tunnel_restart {unit} (a tunnel unit the server reported), nft_reload, sysctl_apply, ipset_sync, vacuum_logs, apt_upgrade_safe, "
     "reboot. Always give the reason (evidence) and the rollback.",
     "schema": _obj({"server_id": {"type": "integer"}, "kind": {"type": "string", "enum": list(ACTION_KINDS)}, "args": {"type": "object"},
                     "reason": {"type": "string"}, "rollback": {"type": "string"}}, ["server_id", "kind", "reason", "rollback"])},
    {"name": "routes_map", "fn": routes_map, "description": "Which Iran relay feeds which foreign server: per relay its exits with state, "
     "loss, ports, how (dnat/tunnel) and, where reported, traffic share in % and Mbit/s. Use for 'which Iran goes to which abroad' "
     "and 'how much traffic goes where'.", "schema": _obj({}, [])},
    {"name": "connection_quality", "fn": connection_quality, "description": "Connection quality of the last 30 minutes seen from the "
     "relays: ICMP loss/RTT and real TCP connect success, per server (or one).",
     "schema": _obj({"server_id": {"type": "integer"}}, [])},
    {"name": "speed_test", "fn": speed_test, "description": "Speed test (download or upload) on up to 6 servers at once; read-only, "
     "takes up to 3 minutes.", "schema": _obj({"server_ids": {"type": "array", "items": {"type": "integer"}, "minItems": 1, "maxItems": 6},
                                               "direction": {"type": "string", "enum": ["down", "up"]}}, ["server_ids"])},
    {"name": "failover_groups", "fn": failover_groups, "description": "The DNS failover groups: domain, main server, ordered backups, "
     "switch times and where the record points now.", "schema": _obj({}, [])},
    {"name": "propose_failover_group", "fn": propose_failover_group, "description": "Propose a DNS failover group (a domain with a main "
     "server and 1-3 ordered backups; if the main is down for down_after_s the record moves to the first healthy backup). Saved only "
     "after the owner approves; it never runs automatically. Get credential_id and zone_id from the owner's Cloudflare page data or "
     "an existing group; down_after_s one of 60,120,180,300,600 (60 risks flapping).",
     "schema": _obj({"credential_id": {"type": "integer"}, "zone_id": {"type": "string"}, "name": {"type": "string"},
                     "main_server_id": {"type": "integer"}, "backup_server_ids": {"type": "array", "items": {"type": "integer"},
                                                                                  "minItems": 1, "maxItems": 3},
                     "record_type": {"type": "string", "enum": ["A", "AAAA", "CNAME"]},
                     "down_after_s": {"type": "integer", "enum": [60, 120, 180, 300, 600]},
                     "back_after_s": {"type": "integer", "minimum": 60, "maximum": 3600}, "switch_back": {"type": "boolean"},
                     "reason": {"type": "string"}},
                    ["credential_id", "zone_id", "name", "main_server_id", "backup_server_ids", "reason"])},
    {"name": "knowledge_search", "fn": knowledge_search, "description": "Search the vpnopsnyx operations skill (guides and references for "
     "tunnels, relays, panels, DNS, Iran filtering, servers). Returns files with matching lines.",
     "schema": _obj({"query": {"type": "string"}}, ["query"])},
    {"name": "knowledge_read", "fn": knowledge_read, "description": "Read a file of the vpnopsnyx skill found with knowledge_search.",
     "schema": _obj({"path": {"type": "string"}, "offset": {"type": "integer", "minimum": 0}}, ["path"])},
    {"name": "report_progress", "fn": report_progress, "description": "Tell the owner in one short Persian line what you are doing now; "
     "use it during long investigations.", "schema": _obj({"text": {"type": "string"}}, ["text"])},
]
BY_NAME = {t["name"]: t for t in TOOLS}


def call(ctx: Ctx, name: str, args: Dict[str, Any]) -> str:
    tool = BY_NAME.get(name)
    if not tool:
        raise ToolError("unknown tool")
    if args.get("_invalid"):
        raise ToolError("arguments were not valid JSON")
    allowed = set(tool["schema"]["properties"])
    try:
        return tool["fn"](ctx, **{k: v for k, v in args.items() if k in allowed})
    except TypeError:
        raise ToolError("missing or wrong arguments") from None
