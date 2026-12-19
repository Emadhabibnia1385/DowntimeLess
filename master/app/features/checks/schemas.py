from typing import List, Literal, Optional

from pydantic import BaseModel, Field


class MissingPort(BaseModel):
    proto: str
    port: int
    proc: Optional[str] = None
    missing_reports: int
    alerting: bool


class ListenerSummary(BaseModel):
    current: int
    baseline: int
    learning: int
    missing: List[MissingPort]


class UnitRow(BaseModel):
    name: str
    enabled: bool
    active: Optional[str] = None
    sub: Optional[str] = None
    restarts: Optional[int] = None
    restarts_10m: int
    tunnel: bool


class ContainerRow(BaseModel):
    name: str
    image: Optional[str] = None
    state: Optional[str] = None
    health: Optional[str] = None
    restarts: Optional[int] = None
    policy: Optional[str] = None
    retired: bool


class NftSummary(BaseModel):
    relay_dnat: bool
    dnat_rules: Optional[int] = None
    tables: Optional[int] = None
    ip_forward: Optional[int] = None
    had_dnat: bool


class ConntrackLive(BaseModel):
    module_loaded: bool
    count: Optional[int] = None
    max: Optional[int] = None
    pct: Optional[float] = None
    tcp_established_timeout: Optional[int] = None
    insert_failed: Optional[int] = None
    drop: Optional[int] = None
    early_drop: Optional[int] = None


class KernelFlags(BaseModel):
    congestion: Optional[str] = None
    qdisc: Optional[str] = None
    ip_forward: Optional[int] = None
    oom_kill: Optional[int] = None
    ntp_synced: Optional[bool] = None
    inode_pct: Optional[float] = None
    journal_mb: Optional[float] = None
    mtu_probing: Optional[int] = None
    swappiness: Optional[int] = None


class AptState(BaseModel):
    dpkg_audit: Optional[int] = None
    reboot_required_pkgs: Optional[int] = None
    held_docker: Optional[bool] = None


class SecurityState(BaseModel):
    ufw: Optional[str] = None
    fail2ban: Optional[str] = None
    password_auth: Optional[bool] = None
    sshd_ports: Optional[List[int]] = None


class HostHealth(BaseModel):
    server_id: int
    has_checks: bool
    agent_version: Optional[str] = None
    checks_error: List[str]
    listeners: Optional[ListenerSummary] = None
    units: Optional[List[UnitRow]] = None
    containers: Optional[List[ContainerRow]] = None
    nft: Optional[NftSummary] = None
    conntrack: Optional[ConntrackLive] = None
    kernel: Optional[KernelFlags] = None
    apt: Optional[AptState] = None
    security: Optional[SecurityState] = None


class ListenerDrop(BaseModel):
    proto: Literal["tcp", "udp"]
    port: int = Field(ge=1, le=65535)


class IgnoreSet(BaseModel):
    kind: Literal["container", "dnat"]
    name: str = Field(default="", max_length=128)
    ignored: bool = True


class IgnoreOut(BaseModel):
    kind: str
    name: str
    ignored: bool
