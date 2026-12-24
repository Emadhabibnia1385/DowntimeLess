import json
import re
import sqlite3
import time
from typing import Any, Dict, Optional

from ...errors import DLError
from ...settings import get_settings

RANGES = {"1h": (3600, 30), "6h": (21600, 60), "24h": (86400, 300), "7d": (7 * 86400, 1800), "30d": (30 * 86400, 7200)}
# read-only kinds any admin may queue; the rest also need the server permission level
SAFE_KINDS = {"ping", "tcp_check", "speedtest_down", "speedtest_up"}
# one-click fixes from an alert: fixed commands on the agent, a signed-in admin, never an API key
FIX_KINDS = {"nft_reload", "sysctl_apply", "ipset_sync", "tunnel_restart"}
MUTATING_KINDS = {"apt_upgrade_safe", "reboot", "self_update"} | FIX_KINDS
# diagnostics return text for the panel to show; actions change a service or free space; neither is for a read key
DIAG_KINDS = {"processes", "ports", "disk_usage", "journal", "traceroute", "http_check", "dns_check"}
ACTION_KINDS = {"service_restart", "vacuum_logs"}
# what an operator may queue: measurements and read-only diagnostics, nothing that changes the server
OPERATOR_KINDS = SAFE_KINDS | DIAG_KINDS
# the agent replacing its own file from this master changes nothing else on the server
ANY_LEVEL_KINDS = {"self_update"}


def status_of(row: sqlite3.Row, now: Optional[float] = None) -> str:
    if not row["last_seen"]:
        return "pending"
    s = get_settings()
    return "online" if (now or time.time()) - row["last_seen"] <= s.interval_s * s.offline_after else "offline"


def latest_of(row: sqlite3.Row) -> Dict[str, Any]:
    rep = json.loads(row["last_report"]) if row["last_report"] else {}
    net = rep.get("net") or {}
    total, avail = rep.get("ram_total_mb"), rep.get("ram_avail_mb")
    dt, du = rep.get("disk_total_gb"), rep.get("disk_used_gb")
    return {
        "cpu_pct": rep.get("cpu_pct"), "steal_pct": rep.get("steal_pct"),
        "ram_pct": round((total - avail) * 100 / total, 1) if total else None,
        "disk_pct": round(du * 100 / dt, 1) if dt else None,
        "rx_bps": net.get("rx_bps"), "tx_bps": net.get("tx_bps"),
        "uptime_s": rep.get("uptime_s"), "load1": rep.get("load1"),
        "tcp_retrans_pct": rep.get("tcp_retrans_pct"), "conntrack_pct": rep.get("conntrack_pct"),
        "cpu_cores": rep.get("cpu_cores"),
        "ram_total_mb": total,
        "ram_used_mb": round(total - avail, 1) if total and avail is not None else None,
        "disk_total_gb": dt, "disk_used_gb": du,
        "reboot_required": bool(rep.get("reboot_required")), "failed_units": rep.get("failed_units") or [],
        "load5": rep.get("load5"), "load15": rep.get("load15"),
        "swap_total_mb": rep.get("swap_total_mb"), "swap_used_mb": rep.get("swap_used_mb"),
        "swap_pct": swap_pct(rep), "tcp_established": rep.get("tcp_established"),
    }


def swap_pct(rep: Dict[str, Any]) -> Optional[float]:
    total, used = rep.get("swap_total_mb"), rep.get("swap_used_mb")
    return round(used * 100 / total, 1) if total and used is not None else None


def system_of(row: sqlite3.Row) -> Dict[str, Any]:
    """What the server is, from the agent's slow-changing facts."""
    rep = json.loads(row["last_report"]) if row["last_report"] else {}
    info = rep.get("info") or {}
    return {k: info.get(k) for k in ("os", "kernel", "cpu_model", "cpu_cores", "boot_ts", "ipv6")}


_agent_cache: Dict[str, Any] = {"mtime": None, "version": None}


def current_agent_version() -> Optional[str]:
    """The version of the agent file this master serves, re-read when the file changes."""
    path = get_settings().agent_dir / "agent.py"
    try:
        mtime = path.stat().st_mtime
    except OSError:
        return None
    if _agent_cache["mtime"] != mtime:
        m = re.search(r'^VERSION\s*=\s*"(\d+\.\d+\.\d+)"', path.read_text(encoding="utf-8"), re.M)
        _agent_cache.update(mtime=mtime, version=m.group(1) if m else None)
    return _agent_cache["version"]


def _version_key(v: str) -> tuple:
    return tuple(int(x) for x in v.split("."))


def agent_outdated(version: Optional[str]) -> bool:
    latest = current_agent_version()
    if not version or not latest or not re.fullmatch(r"\d+\.\d+\.\d+", version):
        return False
    return _version_key(version) < _version_key(latest)


def role_columns(role: str) -> Dict[str, Any]:
    """The stored columns for an API role: a panel-only server is 'panel' plus a flag."""
    if role == "panel_only":
        return {"role": "panel", "panel_only": 1}
    return {"role": role, "panel_only": 0}


def role_of(row: sqlite3.Row) -> str:
    return "panel_only" if row["role"] == "panel" and row["panel_only"] else row["role"]


def server_out(row: sqlite3.Row) -> Dict[str, Any]:
    keys = ("id", "name", "alias", "category_id", "permission", "last_seen", "hostname", "public_ip", "country", "city", "org", "agent_version")
    return {
        **{k: row[k] for k in keys},
        "role": role_of(row),
        "status": status_of(row),
        "agent_outdated": agent_outdated(row["agent_version"]),
        "quota_gb": row["quota_gb"], "quota_reset_day": row["quota_reset_day"],
        "count_upload": bool(row["count_upload"]),
        "agent_managed": bool(row["agent_managed"]) if "agent_managed" in row.keys() else True,
        "datapath_on": bool(row["datapath_on"]) if "datapath_on" in row.keys() else False,
        "ports": row["ports"], "note": row["note"],
        "latest": latest_of(row),
        "system": system_of(row),
    }


def install_command(token: str) -> str:
    url = get_settings().public_url.rstrip("/")
    return "curl -fsSL %s/agent/install.sh | sudo bash -s -- --master %s --token %s" % (url, url, token)


_UNIT = re.compile(r"[A-Za-z0-9][A-Za-z0-9@._:-]{0,99}")
# restarted only through their fix job (pre-check and backup), never through service_restart
FIX_ONLY_UNIT = re.compile(r"(nyxon-access|.*dnat.*|(backpack-|backhaul|gre-|wattun@|rathole|frps@|frpc@|gost).*)(\.service)?")
FIX_STALE_S = 1800  # a fix with no result after this long no longer blocks the next one
_HOST = re.compile(r"^[A-Za-z0-9:][A-Za-z0-9.:_-]{0,252}$")


TUNNEL_UNIT = re.compile(r"(backpack-|backhaul|gre-|wattun@|rathole|frps@|frpc@|gost)[A-Za-z0-9@._-]{0,80}\.service")


def tunnel_units_of(row: sqlite3.Row) -> set:
    """The tunnel units the server reported: its tunnel configs' units and its enabled tunnel units (DNAT units excluded)."""
    try:
        rep = json.loads(row["last_report"]) if row["last_report"] else {}
    except ValueError:
        return set()
    checks = rep.get("checks") if isinstance(rep, dict) and isinstance(rep.get("checks"), dict) else {}
    tunnels = checks.get("tunnels") if isinstance(checks.get("tunnels"), dict) else {}
    names = [c.get("unit") for c in tunnels.get("configs") or [] if isinstance(c, dict)]
    names += [u.get("name") for u in checks.get("units") or [] if isinstance(u, dict) and u.get("enabled") is True]
    return {n for n in names if isinstance(n, str) and TUNNEL_UNIT.fullmatch(n)}


def job_args_valid(kind: str, args: Dict[str, Any]) -> bool:
    """The arguments each kind of job may carry; the agent checks them again before it runs anything."""
    if kind in ("nft_reload", "sysctl_apply", "ipset_sync"):
        return args == {}
    if kind == "tunnel_restart":
        return set(args) == {"unit"} and isinstance(args["unit"], str) and TUNNEL_UNIT.fullmatch(args["unit"]) is not None
    if kind == "service_restart":
        unit = args.get("unit")
        return isinstance(unit, str) and _UNIT.fullmatch(unit) is not None and FIX_ONLY_UNIT.fullmatch(unit) is None
    if kind == "journal":
        unit, lines = args.get("unit"), args.get("lines", 100)
        return (unit in (None, "") or (isinstance(unit, str) and _UNIT.fullmatch(unit) is not None)) and isinstance(lines, int) and 10 <= lines <= 300
    if kind in ("traceroute", "dns_check"):
        return isinstance(args.get("target"), str) and _HOST.match(args["target"]) is not None
    if kind == "http_check":
        url = args.get("url")
        return isinstance(url, str) and re.match(r"^https?://[^\s]{1,2000}$", url) is not None
    return True


MAX_PORTS = 10
NOTE_MAX = 200
# a note is shown in Telegram channels: anything that looks like a credential or a subscription link is refused
_SECRET_NOTE = re.compile(
    r"(vless|vmess|trojan|ss|ssr|hy2|hysteria2?|tuic|wireguard|wg)://|password|passwd|token|secret|key\s*=|sub/|"
    r"[A-Za-z0-9+/_=-]{32,}", re.I)


def clean_ports(raw: str) -> str:
    """«19444, 19447» -> «19444,19447»: at most ten ports, each 1-65535, no repeats; empty clears them."""
    parts = [p.strip() for p in re.split(r"[,\s،]+", raw or "") if p.strip()]
    out: list = []
    for p in parts:
        if not re.fullmatch(r"\d{1,5}", p) or not 1 <= int(p) <= 65535:
            raise DLError("server.ports_invalid")
        if int(p) not in out:
            out.append(int(p))
    if len(out) > MAX_PORTS:
        raise DLError("server.ports_invalid")
    return ",".join(str(p) for p in out)


def note_is_secret(text: str) -> bool:
    return bool(_SECRET_NOTE.search(text or ""))


def clean_note(raw: str) -> str:
    text = " ".join((raw or "").split())
    if len(text) > NOTE_MAX:
        raise DLError("server.note_invalid")
    if note_is_secret(text):
        raise DLError("server.note_secret")
    return text
