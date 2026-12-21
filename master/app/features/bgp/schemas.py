from typing import List, Literal, Optional

from pydantic import BaseModel, Field

EdgeState = Literal["ok", "degraded", "broken", "down", "unknown"]
TrafficBasis = Literal["bytes", "conns"]


class BgpServer(BaseModel):
    id: int
    name: str
    role: str
    status: str
    country: Optional[str]
    public_ip: Optional[str]
    last_seen: Optional[int]


class BgpIp(BaseModel):
    id: Optional[int]  # the row id of an added address; None for the server's own public IP
    ip: str
    kind: Literal["main", "extra"]
    label: str
    peer_ids: List[int]  # servers on the other side whose DNAT or tunnel points at this exact address


class BgpNode(BgpServer):
    ips: List[BgpIp]
    peer_ids: List[int]  # every server on the other side joined to this one by an edge
    traffic_mbps: Optional[float] = None  # Mbit/s both ways over its tunnel edges (last ~10 min); None: no byte counter
    traffic_conns_per_min: Optional[float] = None  # new connections a minute over its DNAT edges; None: no nft counter
    traffic_share_pct: Optional[float] = None  # its share of the fleet's traffic on BgpTraffic.basis; None: no data


class BgpEdge(BaseModel):
    relay_id: int
    exit_id: int
    ips: List[str]
    via: List[Literal["dnat", "tunnel"]]
    ports: List[int]
    state: EdgeState
    verdict: Optional[str]
    loss_pct: Optional[float]
    rtt_ms: Optional[float]
    tcp_fail_pct: Optional[float]
    tunnel_active: Optional[bool]
    traffic_mbps: Optional[float] = None  # Mbit/s both ways through its tunnel interfaces over the last ~10 min
    traffic_conns_per_min: Optional[float] = None  # new connections a minute through its DNAT rules over the last ~10 min
    traffic_basis: Optional[TrafficBasis] = None  # the measure its relay's shares use; None: the relay has no counter data
    traffic_share_pct: Optional[float] = None  # its share of its relay's forwarded traffic; None: no data for this edge
    fleet_share_pct: Optional[float] = None  # its share of the whole fleet's traffic on BgpTraffic.basis


class BgpChain(BaseModel):
    from_id: int
    to_id: int
    ips: List[str]
    via: List[Literal["dnat", "tunnel"]]
    ports: List[int]


class BgpUnassigned(BaseModel):
    ip: str
    server_ids: List[int]  # servers whose DNAT or tunnel points at it
    ports: List[int]
    domains: List[str]  # fleet domains that have a Cloudflare line to it


class BgpSummary(BaseModel):
    relays: int
    exits: int
    edges: int
    broken: int
    unassigned: int


class BgpLine(BaseModel):
    id: int
    type: Literal["A", "AAAA", "CNAME"]
    content: str
    proxied: bool
    ttl: int
    server_id: Optional[int]  # the server the line ends at, through aliases
    ip: Optional[str]


class BgpDomain(BaseModel):
    name: str
    zone: str
    proxied: bool
    lines: List[BgpLine]
    relay_ids: List[int]
    exit_ids: List[int]


class BgpDns(BaseModel):
    credential_id: Optional[int]
    label: str
    synced_at: int
    error: Literal["", "auth", "http", "incomplete"]
    zones: int
    failed_zones: int
    records: int


class BgpTraffic(BaseModel):
    basis: Optional[TrafficBasis]  # the measure fleet shares use: bytes (tunnel Mbit/s) or conns (DNAT new connections)
    total_mbps: Optional[float]
    total_conns_per_min: Optional[float]
    edges_with_data: int
    edges: int


class BgpMap(BaseModel):
    generated_at: int
    relays: List[BgpNode]
    exits: List[BgpNode]
    edges: List[BgpEdge]
    chains: List[BgpChain]
    unassigned: List[BgpUnassigned]
    domains: List[BgpDomain]
    dns: BgpDns
    summary: BgpSummary
    traffic: BgpTraffic
    note: str


class IpIn(BaseModel):
    server_id: int
    ip: str = Field(min_length=3, max_length=45)
    label: str = Field(default="", max_length=40)


class IpOut(BaseModel):
    id: int
    server_id: int
    ip: str
    label: str


class SourceIn(BaseModel):
    credential_id: Optional[int]  # None stops following Cloudflare and forgets the snapshot


class LineIn(BaseModel):
    name: str = Field(min_length=1, max_length=253)
    ip: str = Field(min_length=3, max_length=45)


class LineOut(BaseModel):
    id: int
    name: str
    zone: str
    type: Literal["A", "AAAA", "CNAME"]
    content: str
    proxied: bool
    ttl: int
    server_id: Optional[int]
    ip: Optional[str]
