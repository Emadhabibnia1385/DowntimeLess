"""How the forwarded traffic splits between the edges of the BGP map, from what the agents count (agent 0.3.6+).

Two measures, never mixed inside one share:
- "bytes": Mbit/s through a tunnel interface (GRE, TUN and the like), from the growth of its byte counters.
- "conns": new connections a minute through a DNAT rule, from the growth of its nft counter. A nat-chain counter sees only the
  first packet of each connection, so this is the share of connections, not of bytes.
Both cover the last ten minutes the agent kept. An edge with no counter growth to read has no value: it is never guessed.
"""
from typing import Any, Dict, List, Optional, Tuple

from ..checks import memory as m

Key = Tuple[str, str, int, str, int]


def rounded(value: Optional[float]) -> Optional[float]:
    return None if value is None else round(value, 2)


def dnat_conns_pm(rep: Dict[str, Any]) -> Dict[Key, float]:
    """(table, proto, port, to, to_port) -> new connections a minute over the agent's window."""
    nft = m.part(rep, "nft")
    window = m.num(nft.get("dnat_window_s"))
    if window is None or window <= 0:
        return {}
    out: Dict[Key, float] = {}
    for x in m.dicts(nft.get("dnat_new")) or []:
        proto, port, to, to_port, conns = x.get("proto"), m.num(x.get("port")), x.get("to"), m.num(x.get("to_port")), m.num(x.get("conns"))
        if proto not in ("tcp", "udp") or port is None or to_port is None or conns is None or conns < 0 or not isinstance(to, str):
            continue
        key = (m.text(x.get("table"), 64) or "", proto, port, to, to_port)
        out[key] = out.get(key, 0.0) + conns * 60.0 / window
    return out


def tunnel_mbps(rep: Dict[str, Any]) -> Dict[Tuple[Any, Any], float]:
    """(type, name) of a tunnel config -> Mbit/s both ways over the agent's window."""
    tunnels = m.part(rep, "tunnels")
    window = m.num(tunnels.get("window_s"))
    if window is None or window <= 0:
        return {}
    out: Dict[Tuple[Any, Any], float] = {}
    for c in m.dicts(tunnels.get("configs")) or []:
        grown = m.num(c.get("window_bytes"))
        if grown is not None and grown >= 0:
            out[(c.get("type"), c.get("name"))] = grown * 8 / window / 1e6
    return out


def _basis(edges: List[Dict[str, Any]]) -> Optional[str]:
    """The measure that covers more of these edges; bytes wins a tie, as it is real volume."""
    n_bytes = sum(1 for e in edges if e["traffic_mbps"] is not None)
    n_conns = sum(1 for e in edges if e["traffic_conns_per_min"] is not None)
    if n_bytes == 0 and n_conns == 0:
        return None
    return "bytes" if n_bytes >= n_conns else "conns"


def _value(e: Dict[str, Any], basis: Optional[str]) -> Optional[float]:
    if basis == "bytes":
        return e["traffic_mbps"]
    if basis == "conns":
        return e["traffic_conns_per_min"]
    return None


def _pct(part: Optional[float], whole: float) -> Optional[float]:
    return None if part is None or whole <= 0 else round(part * 100 / whole, 1)


def shares(edges: List[Dict[str, Any]]) -> Dict[str, Any]:
    """Fills each edge's share of its relay's traffic and of the fleet's; returns the fleet totals (BgpTraffic)."""
    by_relay: Dict[int, List[Dict[str, Any]]] = {}
    for e in edges:
        by_relay.setdefault(e["relay_id"], []).append(e)
    for group in by_relay.values():
        basis = _basis(group)
        total = sum(v for v in (_value(e, basis) for e in group) if v is not None)
        for e in group:
            e["traffic_basis"] = basis
            e["traffic_share_pct"] = _pct(_value(e, basis), total)
    basis = _basis(edges)
    total = sum(v for v in (_value(e, basis) for e in edges) if v is not None)
    for e in edges:
        e["fleet_share_pct"] = _pct(_value(e, basis), total)
    mbps = [e["traffic_mbps"] for e in edges if e["traffic_mbps"] is not None]
    conns = [e["traffic_conns_per_min"] for e in edges if e["traffic_conns_per_min"] is not None]
    return {"basis": basis, "total_mbps": rounded(sum(mbps)) if mbps else None,
            "total_conns_per_min": rounded(sum(conns)) if conns else None,
            "edges_with_data": sum(1 for e in edges if _value(e, basis) is not None), "edges": len(edges)}


def node_total(server_id: int, edges: List[Dict[str, Any]], fleet: Dict[str, Any]) -> Dict[str, Any]:
    """A server's traffic over all its edges, and its share of the fleet on the fleet's basis."""
    mine = [e for e in edges if server_id in (e["relay_id"], e["exit_id"])]
    mbps = [e["traffic_mbps"] for e in mine if e["traffic_mbps"] is not None]
    conns = [e["traffic_conns_per_min"] for e in mine if e["traffic_conns_per_min"] is not None]
    basis = fleet["basis"]
    values = [v for v in (_value(e, basis) for e in mine) if v is not None]
    whole = fleet["total_mbps"] if basis == "bytes" else fleet["total_conns_per_min"]
    return {"traffic_mbps": rounded(sum(mbps)) if mbps else None,
            "traffic_conns_per_min": rounded(sum(conns)) if conns else None,
            "traffic_share_pct": _pct(sum(values), whole or 0.0) if values else None}
