from typing import Dict, List, Literal, Optional

from pydantic import BaseModel, Field

EdgeState = Literal["ok", "degraded", "broken", "down", "unknown"]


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


class BgpSummary(BaseModel):
    relays: int
    exits: int
    edges: int
    broken: int
    unassigned: int


class BgpMap(BaseModel):
    generated_at: int
    relays: List[BgpNode]
    exits: List[BgpNode]
    edges: List[BgpEdge]
    chains: List[BgpChain]
    unassigned: List[BgpUnassigned]
    summary: BgpSummary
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


class DomainRecord(BaseModel):
    name: str
    type: Literal["A", "AAAA", "CNAME"]
    content: str
    proxied: bool
    zone: str
    server_id: Optional[int]
    server_name: Optional[str]
    ip: Optional[str]
    ip_label: Optional[str]


class DomainServer(BaseModel):
    server_id: int
    records: int
    proxied: int


class DomainsOut(BaseModel):
    generated_at: int
    credential_id: int
    zones: int
    records: List[DomainRecord]
    by_server: List[DomainServer]
    unmapped: int
    truncated: bool
    cached: bool
    errors: Dict[str, int]
