"""Public ports a relay serves to users: DNAT forwards, nft `numgen` pools and the listening side of its tunnels.

Other relays probe these ports (see `probes.py`) and `matrix.py` judges the results. A port behind `numgen` is shared by
two or more exits, so a broken exit shows as a share of failures and needs more samples to be seen."""
from typing import Any, Dict, Optional

from ..checks import memory as m


def numgen_ports(rep: Dict[str, Any]) -> Dict[int, int]:
    """port -> number of destinations of the `numgen` pools the agent counted (`checks.nft.numgen`)."""
    out: Dict[int, int] = {}
    for x in m.dicts(m.part(rep, "nft").get("numgen")) or []:
        port, dests = m.num(x.get("port")), m.num(x.get("dests"))
        if x.get("proto", "tcp") == "tcp" and port is not None and 0 < port < 65536:
            out[port] = max(2, dests or 2)
    return out


def tunnel_configs(rep: Dict[str, Any]):
    return m.dicts(m.part(rep, "tunnels").get("configs")) or []


def served_ports(rep: Dict[str, Any], ip: Optional[str]) -> Dict[int, bool]:
    """port -> behind numgen, for every public TCP port the relay with this report serves."""
    out: Dict[int, bool] = {}
    for r in m.dnat_rules(rep):
        if r["proto"] == "tcp" and r["to"] != ip:
            out.setdefault(r["port"], False)
    for port in numgen_ports(rep):
        out[port] = True
    for c in tunnel_configs(rep):
        if c.get("mode") == "server":
            for p in c.get("ports") or []:
                port = m.num(p)
                if port is not None and 0 < port < 65536:
                    out.setdefault(port, False)
    return out
