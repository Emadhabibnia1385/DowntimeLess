"""The BGP map: which foreign server is joined to which Iran relay, from what the agents report.

An edge exists where a relay's DNAT rule forwards to an address of a foreign server, or where a tunnel config on either side
names an address of the other. Its state comes from the relay-to-exit probes (`reports/paths.py`) and, for tunnels, the unit
state the agent saw. An address that belongs to no server is listed apart, so the owner can assign it to one.
"""
import ipaddress
import re
import sqlite3
import time
from typing import Any, Dict, List, Optional, Set, Tuple

from ..checks import memory as m
from ..overview import locations
from ..overview.forwards import PRIVATE
from ..reports import paths
from ..servers.service import status_of
from . import dns, traffic

PROBLEM = {"blacklisted", "relay_filtered", "relay_egress", "exit_down"}
SOFT = {"icmp_only", "unconfirmed"}
MAX_IPS_PER_SERVER = 16
MAX_IPS = 500
DIAL_MODES = ("client", "dial")
NOTE = ("An edge is a DNAT forward or a tunnel config that names the other side. The state comes from the last 10 minutes of "
        "relay probes to each server's main address; an added address is mapped but not probed on its own. A chain is the same "
        "between two servers that are not relays.")


def clean_ip(value: str) -> Optional[str]:
    """The canonical text of a public-looking IP address, or None (loopback, unspecified, multicast and link-local are refused)."""
    try:
        ip = ipaddress.ip_address(value.strip())
    except ValueError:
        return None
    if ip.is_loopback or ip.is_unspecified or ip.is_multicast or ip.is_link_local or ip.is_reserved:
        return None
    return str(ip)


def host_of(peer: Any) -> Optional[str]:
    if not isinstance(peer, str):
        return None
    if peer.count(":") > 1 and not peer.startswith("["):
        return peer  # a bare IPv6 address has no port to cut off
    head, _, tail = peer.rpartition(":")
    return (head if head and tail.isdigit() else peer).strip("[]") or None


def _brief(row: sqlite3.Row) -> Dict[str, Any]:
    return {"id": row["id"], "name": row["alias"] or row["name"], "role": row["role"], "status": status_of(row),
            "country": row["country"], "public_ip": row["public_ip"], "last_seen": row["last_seen"]}


class _Edge:
    def __init__(self) -> None:
        self.ips: Set[str] = set()
        self.via: Set[str] = set()
        self.ports: Set[int] = set()
        self.active: List[bool] = []
        self.conns_pm: Optional[float] = None  # new connections a minute through its DNAT rules, from nft counters
        self.mbps: Optional[float] = None  # Mbit/s both ways through its tunnel interfaces

    def add(self, conns_pm: Optional[float], mbps: Optional[float]) -> None:
        if conns_pm is not None:
            self.conns_pm = (self.conns_pm or 0.0) + conns_pm
        if mbps is not None:
            self.mbps = (self.mbps or 0.0) + mbps


def owners_of(servers: List[sqlite3.Row], extra: List[sqlite3.Row]) -> Dict[str, Tuple[int, str, str, Optional[int]]]:
    """ip -> (server id, kind, label, row id of an added address)."""
    out: Dict[str, Tuple[int, str, str, Optional[int]]] = {}
    for s in servers:
        if s["public_ip"]:
            out[s["public_ip"]] = (s["id"], "main", "", None)
    for r in extra:
        out.setdefault(r["ip"], (r["server_id"], "extra", r["label"], r["id"]))
    return out


def extra_rows(db: sqlite3.Connection, ws: int) -> List[sqlite3.Row]:
    return db.execute("SELECT id, server_id, ip, label FROM server_ips WHERE workspace_id=? ORDER BY id", (ws,)).fetchall()


def _link(edges: Dict[Tuple[int, int], _Edge], chains: Dict[Tuple[int, int], _Edge], by_id: Dict[int, sqlite3.Row],
          a: int, b: int, ip: str, via: str, ports: List[int], active: Optional[bool],
          conns_pm: Optional[float] = None, mbps: Optional[float] = None) -> None:
    """Record one link: a relay and another server make an edge, two non-relays a chain (a hop between foreign servers)."""
    ra, rb = by_id[a]["role"] == "relay", by_id[b]["role"] == "relay"
    if ra and rb:
        return
    if ra == rb:
        e = chains.setdefault((a, b), _Edge())
    else:
        relay, other = (a, b) if ra else (b, a)
        e = edges.setdefault((relay, other), _Edge())
    e.ips.add(ip)
    e.via.add(via)
    e.ports.update(p for p in ports if 0 < p < 65536)
    if active is not None:
        e.active.append(active)
    e.add(conns_pm, mbps)


def _domains(found: List[Dict[str, Any]], by_id: Dict[int, sqlite3.Row], out_edges: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Each fleet domain with the relays its lines end at and the foreign servers behind those relays."""
    for d in found:
        ends = {line["server_id"] for line in d["lines"] if line["server_id"] is not None}
        relays = {i for i in ends if by_id[i]["role"] == "relay"}
        behind = {e["exit_id"] for e in out_edges if e["relay_id"] in relays}
        d["relay_ids"] = sorted(relays)
        d["exit_ids"] = sorted(behind | (ends - relays))
    return found


def build(db: sqlite3.Connection, ws: int, now: Optional[int] = None) -> Dict[str, Any]:
    now = now or int(time.time())
    servers = db.execute("SELECT * FROM servers WHERE workspace_id=? ORDER BY id", (ws,)).fetchall()
    by_id = {s["id"]: s for s in servers}
    extra = extra_rows(db, ws)
    owners = owners_of(servers, extra)
    edges: Dict[Tuple[int, int], _Edge] = {}
    chains: Dict[Tuple[int, int], _Edge] = {}
    loose: Dict[str, Tuple[Set[int], Set[int]]] = {}

    def unowned(ip: str, server_id: int, ports: List[int]) -> None:
        if PRIVATE.match(ip) or clean_ip(ip) is None:
            return
        who, prt = loose.setdefault(ip, (set(), set()))
        who.add(server_id)
        prt.update(ports)

    for s in servers:
        rep = m.report_of(s)
        conns = traffic.dnat_conns_pm(rep)
        tunnel_mbps = traffic.tunnel_mbps(rep)
        for r in m.dnat_rules(rep):
            owner = owners.get(r["to"])
            if owner and owner[0] != s["id"]:
                key = (r["table"], r["proto"], r["port"], r["to"], r["to_port"])
                _link(edges, chains, by_id, s["id"], owner[0], r["to"], "dnat", [r["to_port"]], None, conns.get(key))
            elif not owner:
                unowned(r["to"], s["id"], [r["to_port"]])
        for c in locations.tunnel_configs(rep):
            if c.get("mode") not in DIAL_MODES:
                continue
            peer = host_of(c.get("peer"))
            owner = owners.get(peer) if peer else None
            ports = [p for p in (m.num(x) for x in c.get("ports") or []) if p is not None]
            active = (c.get("active") == "active") if isinstance(c.get("active"), str) else None
            if owner and owner[0] != s["id"]:
                _link(edges, chains, by_id, s["id"], owner[0], peer, "tunnel", ports, active, None,
                      tunnel_mbps.get((c.get("type"), c.get("name"))))
            elif peer and not owner:
                unowned(peer, s["id"], ports)

    verdicts = {(p["relay_id"], p["exit_id"]): p for p in paths.classify(db, ws)}
    out_edges: List[Dict[str, Any]] = []
    for (relay_id, other_id), e in sorted(edges.items()):
        p = verdicts.get((relay_id, other_id))
        verdict = p["verdict"] if p else None
        active = None if not e.active else all(e.active)
        if status_of(by_id[relay_id]) != "online" or status_of(by_id[other_id]) != "online":
            state = "down"
        elif verdict in PROBLEM or active is False:
            state = "broken"
        elif verdict in SOFT:
            state = "degraded"
        elif verdict == "ok":
            state = "ok"
        else:
            state = "unknown"
        out_edges.append({
            "relay_id": relay_id, "exit_id": other_id, "ips": sorted(e.ips), "via": sorted(e.via), "ports": sorted(e.ports),
            "state": state, "verdict": verdict, "loss_pct": p["loss_pct"] if p else None, "rtt_ms": p["rtt_ms"] if p else None,
            "tcp_fail_pct": p["tcp_fail_pct"] if p else None, "tunnel_active": active,
            "traffic_mbps": traffic.rounded(e.mbps), "traffic_conns_per_min": traffic.rounded(e.conns_pm),
        })
    fleet = traffic.shares(out_edges)

    used: Dict[str, Set[int]] = {}  # address -> the servers on the other side that point at it
    for (relay_id, other_id), e in edges.items():
        for ip in e.ips:
            used.setdefault(ip, set()).add(relay_id if owners[ip][0] == other_id else other_id)

    def node(s: sqlite3.Row) -> Dict[str, Any]:
        ips = []
        if s["public_ip"]:
            ips.append({"id": None, "ip": s["public_ip"], "kind": "main", "label": "", "peer_ids": sorted(used.get(s["public_ip"], ()))})
        ips += [{"id": r["id"], "ip": r["ip"], "kind": "extra", "label": r["label"], "peer_ids": sorted(used.get(r["ip"], ()))}
                for r in extra if r["server_id"] == s["id"]]
        peers = {e["exit_id"] if e["relay_id"] == s["id"] else e["relay_id"] for e in out_edges if s["id"] in (e["relay_id"], e["exit_id"])}
        return {**_brief(s), "ips": ips, "peer_ids": sorted(peers), **traffic.node_total(s["id"], out_edges, fleet)}

    relays = [node(s) for s in servers if s["role"] == "relay"]
    exits = sorted((node(s) for s in servers if s["role"] != "relay"), key=lambda x: (x["role"] != "exit", x["name"].lower()))
    fleet_domains = _domains(dns.domains_of(dns.rows(db, ws), owners), by_id, out_edges)
    named: Dict[str, Set[str]] = {}
    for d in fleet_domains:
        for line in d["lines"]:
            if line["server_id"] is None and line["type"] != "CNAME" and not PRIVATE.match(line["content"]) and clean_ip(line["content"]):
                named.setdefault(line["content"], set()).add(d["name"])
    unassigned = [{"ip": ip, "server_ids": sorted(loose[ip][0]) if ip in loose else [], "ports": sorted(loose[ip][1]) if ip in loose else [],
                   "domains": sorted(named.get(ip, ()))[:5]} for ip in sorted(set(loose) | set(named))]
    hops = [{"from_id": a, "to_id": b, "ips": sorted(e.ips), "via": sorted(e.via), "ports": sorted(e.ports)}
            for (a, b), e in sorted(chains.items())]
    return {
        "generated_at": now, "relays": relays, "exits": exits, "edges": out_edges, "chains": hops, "unassigned": unassigned, "note": NOTE,
        "dns": dns.status(db, ws), "domains": fleet_domains, "traffic": fleet,
        "summary": {"relays": len(relays), "exits": len(exits), "edges": len(out_edges),
                    "broken": sum(1 for e in out_edges if e["state"] in ("broken", "down")), "unassigned": len(unassigned)},
    }
