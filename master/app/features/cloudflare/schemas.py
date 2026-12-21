from typing import List, Literal, Optional

from pydantic import BaseModel, Field

Editable = Literal["A", "AAAA", "CNAME", "TXT", "MX"]
ListedType = Literal["A", "AAAA", "CNAME", "TXT", "MX", "NS", "SRV", "CAA", "PTR", "HTTPS", "SVCB"]
LogKind = Literal["cf_create", "cf_update", "cf_delete", "cf_rollback"]


class CfZone(BaseModel):
    id: str
    name: str
    status: str
    can_edit: Optional[bool]  # whether the token may edit this zone's records, when Cloudflare says


class CfSnap(BaseModel):
    """A record as it stood: what the confirm dialog showed, and what a rollback puts back."""
    type: str = Field(max_length=10)
    name: str = Field(max_length=253)
    content: str = Field(max_length=4096)
    proxied: bool = False
    ttl: int = Field(default=1, ge=1, le=86400)
    priority: Optional[int] = Field(default=None, ge=0, le=65535)
    comment: str = Field(default="", max_length=500)


class CfRecord(CfSnap):
    id: str
    proxiable: bool
    editable: bool  # one of the five types this page edits
    managed: bool  # an automation DNS rule owns this name: read-only here
    server_id: Optional[int]  # the workspace's server this A/AAAA points at


class CfRecordPage(BaseModel):
    zone_id: str
    zone: str
    records: List[CfRecord]
    page: int
    per_page: int
    total: int
    total_pages: int


class CfRecordIn(BaseModel):
    type: Editable
    name: str = Field(min_length=1, max_length=253)
    content: str = Field(min_length=1, max_length=2048)
    ttl: int = Field(default=1, ge=1, le=86400)
    proxied: bool = False
    priority: Optional[int] = Field(default=None, ge=0, le=65535)


class CfUpdateIn(BaseModel):
    expected: CfSnap
    record: CfRecordIn


class CfDeleteIn(BaseModel):
    expected: CfSnap


class CfLogEntry(BaseModel):
    id: int
    ts: int
    kind: LogKind
    credential_id: int
    zone_id: str
    zone: str
    record_id: str
    before: Optional[CfSnap]
    after: Optional[CfSnap]
    of: Optional[int]  # the entry a rollback undid
    rolled_back: bool
