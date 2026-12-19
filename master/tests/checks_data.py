"""Agent 0.3.x `checks` blocks shaped like the real fleet's, for the phase 2 and 3 rule tests."""
import copy


LISTENERS = [
    {"proto": "tcp", "port": 22, "proc": "sshd"}, {"proto": "tcp", "port": 443, "proc": "xray"},
    {"proto": "tcp", "port": 8443, "proc": "xray"}, {"proto": "tcp", "port": 21001, "proc": "backhaul"},
    {"proto": "udp", "port": 51820, "proc": None}, {"proto": "udp", "port": 0, "proc": "xray", "count": 40},
]


def checks(**over):
    """A healthy relay's checks; override any block by name."""
    base = {
        "listeners": copy.deepcopy(LISTENERS),
        "units": [
            {"name": "backhaul-de.service", "enabled": True, "active": "active", "sub": "running", "restarts": 0},
            {"name": "relay-dnat.service", "enabled": True, "active": "active", "sub": "exited", "restarts": 0},
            {"name": "nginx.service", "enabled": True, "active": "active", "sub": "running", "restarts": 0},
        ],
        "conntrack": {"module_loaded": True, "count": 12000, "max": 1048576, "tcp_established_timeout": 10800,
                      "insert_failed": 0, "drop": 0, "early_drop": 0},
        "containers": [
            {"name": "pasarguard-node-1", "image": "pasarguard/node:latest", "state": "running", "status": "Up 3 days", "restarts": 0,
             "health": None, "policy": "always", "exit_code": 0, "oom_killed": False, "started_at": 1},
        ],
        "nft": {"tables": ["ip relay_dnat", "inet filter"], "relay_dnat": True, "dnat_rules": 12, "dnat_by_table": {"relay_dnat": 12}, "ip_forward": 1},
        "tunnels": {"configs": [{"name": "de", "type": "backhaul", "mode": "server", "transport": "tcp", "ports": [21001], "peer": None,
                                 "iface": None, "unit": "backhaul-de.service", "active": "active"}], "links": []},
        "kernel": {"congestion": "bbr", "qdisc": "fq", "mtu_probing": 0, "ip_forward": 1, "reserved_ports": "21001", "swappiness": 10,
                   "oom_kill": 0, "boot_id": "boot-a", "ntp_synced": True, "inode_pct": 12.0, "journal_mb": 300.0},
        "security": {"ufw": "inactive", "fail2ban": "active", "password_auth": False, "sshd_ports": [22]},
        "apt": {"dpkg_audit": 0, "held_docker": False, "reboot_required_pkgs": 0},
    }
    base.update(over)
    return base
