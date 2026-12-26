import sqlite3
from typing import Dict

from fastapi import APIRouter, Depends

from ...db import get_db
from ...deps import Actor, current_workspace, require
from ..reports import events as changelog

router = APIRouter(prefix="/settings", tags=["settings"])

DEFAULTS: Dict[str, float] = {
    "cpu_warn": 90, "steal_warn": 10, "ram_warn": 90, "disk_warn": 85, "disk_crit": 95,
    "retrans_warn": 5, "conntrack_crit": 85, "loss_warn": 10, "loss_crit": 50,
    "quota_basis": 0,  # 0 = count outgoing bytes only, 1 = outgoing plus incoming (some providers bill both)
    # host checks (agent 0.3): live conntrack limits below these mean they were reset after a reboot
    "ct_max_relay": 65536, "ct_max_exit": 262144, "ct_timeout_max": 43200,
    "inode_warn": 85, "journal_warn_mb": 1024, "ntp_unsynced_min": 10,
    # real-user path quality per relay and exit (agent 0.3.3 ss -Htin), and tunnel health
    # real data-path tests through the failover-group servers: below this median download a path is weak; dp_switch 1 lets a
    # main server whose data path is dead from two relays count as down for its groups (off: only TCP decides)
    "dp_min_mbps": 5, "dp_switch": 0,
    # ip_switch 1 lets a group served by its main server move to another address of it when an operator drops packets
    # toward the address it serves from (servers with ipcheck_on; off: only a Telegram message)
    "ip_switch": 0,
    "quality_min_conns": 10, "quality_mb_min": 0.1, "quality_retrans_max": 40, "tunnel_flat_min": 15, "tunnel_log_fails": 5,
}

# One on/off switch per kind of alert (1 = on); an alert that is off is neither listed as an issue nor sent to Telegram.
RULES = (
    "offline", "cpu", "ram", "disk", "steal", "retrans", "conntrack", "ping", "failed_units", "reboot",
    "rebooted", "ip_changed", "resized", "blacklisted", "relay_egress", "relay_filtered", "load_per_core", "quota", "quota_pair",
    "listener_missing", "unit_stopped", "unit_crashloop", "container_down", "container_restarting", "container_unhealthy",
    "container_revived", "dnat_missing", "ip_forward_off", "conntrack_limits_reset", "conntrack_drops", "oom_kill", "inode_high",
    "journal_big", "time_unsynced", "reboot_pending_pkgs", "dnat_dead_target", "dnat_unknown_target", "relay_forward_broken",
    "drift_ipset", "drift_dnat", "drift_sysctl", "path_quality_low", "tunnel_unhealthy", "relay_path_matrix", "tunnel_network_event",
    "reboot_preflight", "datapath_bad", "datapath_weak",
)
DEFAULTS.update({"on_" + r: 1 for r in RULES})


def thresholds(db: sqlite3.Connection, ws: int) -> Dict[str, float]:
    """The workspace's thresholds and switches; a key it never set keeps the default."""
    out = dict(DEFAULTS)
    for r in db.execute("SELECT key, value FROM settings WHERE workspace_id=?", (ws,)):
        if r["key"] in out:
            out[r["key"]] = float(r["value"])
    return out


@router.get("", response_model=Dict[str, float], operation_id="settings_get")
def get_settings_(_: Actor = Depends(require("viewer")), ws: int = Depends(current_workspace), db: sqlite3.Connection = Depends(get_db)):
    return thresholds(db, ws)


@router.put("", response_model=Dict[str, float], operation_id="settings_put")
def put_settings(body: Dict[str, float], _: Actor = Depends(require("admin")), ws: int = Depends(current_workspace),
                 db: sqlite3.Connection = Depends(get_db)):
    before = thresholds(db, ws)
    for k, v in body.items():
        if k in DEFAULTS:
            if k.startswith("on_") or k == "quota_basis":
                v = 1 if v else 0
            db.execute(
                "INSERT INTO settings (workspace_id, key, value) VALUES (?,?,?) "
                "ON CONFLICT(workspace_id, key) DO UPDATE SET value=excluded.value",
                (ws, k, str(v)),
            )
    after = thresholds(db, ws)
    changelog.settings_changed(db, ws, before, after)
    return after
