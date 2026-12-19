"""Which Cloudflare records point at which server: a read-only listing of A, AAAA and CNAME records of one stored token.

Nothing here writes to Cloudflare. A proxied record still carries the origin address, so it maps to a server like any other;
the `proxied` flag is what tells the owner the visitor never sees that address."""
import time
from concurrent.futures import ThreadPoolExecutor
from typing import Any, Dict, List, Optional, Tuple

import httpx

from ... import failover

CACHE_TTL_S = 120
MAX_ZONES = 100
MAX_RECORDS = 3000
MAX_PAGES = 20
PER_PAGE = 1000
WORKERS = 4
TYPES = ("A", "AAAA", "CNAME")
_cache: Dict[Tuple[int, int], Tuple[float, Dict[str, Any]]] = {}


def zone_records(token: str, zone_id: str) -> List[Dict[str, Any]]:
    """Every A, AAAA and CNAME record of one zone, page by page; raises when Cloudflare's answer is incomplete."""
    found: List[Dict[str, Any]] = []
    for page in range(1, MAX_PAGES + 1):
        res = httpx.get("%s/zones/%s/dns_records" % (failover.API, zone_id), params={"per_page": PER_PAGE, "page": page},
                        headers={"Authorization": "Bearer " + token}, timeout=8, follow_redirects=False)
        res.raise_for_status()
        body = res.json()
        if not body.get("success"):
            raise failover.CloudError("Cloudflare refused")
        found += [r for r in body["result"] if r.get("type") in TYPES]
        if page >= body.get("result_info", {}).get("total_pages", 1):
            return found
    raise failover.CloudError("too many pages")


def _read(token: str, zone: Dict[str, str]) -> Tuple[str, Optional[List[Dict[str, Any]]], str]:
    try:
        return zone["name"], zone_records(token, zone["id"]), ""
    except httpx.HTTPStatusError as exc:
        return zone["name"], None, "auth" if exc.response.status_code in (401, 403) else "http"
    except (httpx.HTTPError, failover.CloudError, KeyError, TypeError, ValueError):
        return zone["name"], None, "incomplete"


def _server_of(name: str, content: str, owners: Dict[str, Tuple[int, str, str, Optional[int]]], by_name: Dict[str, str]) -> Optional[str]:
    """The address a record finally points at: its own content, or the address of a record it is an alias of (three hops at most)."""
    for _ in range(3):
        if content in owners:
            return content
        nxt = by_name.get(content.rstrip(".").lower())
        if not nxt or nxt == content:
            return None
        content = nxt
    return content if content in owners else None


def fetch(token: str, ws: int, cid: int, owners: Dict[str, Tuple[int, str, str, Optional[int]]], names: Dict[int, str],
          now: Optional[float] = None) -> Dict[str, Any]:
    now = now or time.time()
    hit = _cache.get((ws, cid))
    raw = hit[1] if hit and now - hit[0] < CACHE_TTL_S else None
    cached = raw is not None
    if raw is None:
        zones = failover.zones(token)[:MAX_ZONES]
        with ThreadPoolExecutor(max_workers=WORKERS) as pool:
            done = list(pool.map(lambda z: _read(token, z), zones))
        raw = {"zones": len(zones), "read": [(n, recs) for n, recs, err in done if recs is not None],
               "errors": [err for _, recs, err in done if recs is None]}
        _cache[(ws, cid)] = (now, raw)
    errors: Dict[str, int] = {}
    for err in raw["errors"]:
        errors[err] = errors.get(err, 0) + 1
    flat = [(zone, r) for zone, recs in raw["read"] for r in recs]
    by_name = {r["name"].lower(): r["content"] for _, r in flat if r.get("type") in ("A", "AAAA") and isinstance(r.get("content"), str)}
    out, per = [], {}
    for zone, r in flat:
        content, name = r.get("content"), r.get("name")
        if not isinstance(content, str) or not isinstance(name, str):
            continue
        ip = _server_of(name, content, owners, by_name)
        owner = owners.get(ip) if ip else None
        proxied = bool(r.get("proxied"))
        if owner:
            slot = per.setdefault(owner[0], {"server_id": owner[0], "records": 0, "proxied": 0})
            slot["records"] += 1
            slot["proxied"] += 1 if proxied else 0
        out.append({"name": name, "type": r["type"], "content": content, "proxied": proxied, "zone": zone,
                    "server_id": owner[0] if owner else None, "server_name": names.get(owner[0]) if owner else None,
                    "ip": ip if owner else None, "ip_label": owner[2] if owner and owner[1] == "extra" else None})
    out.sort(key=lambda x: (x["server_id"] is None, x["zone"], x["name"]))
    return {"generated_at": int(now), "credential_id": cid, "zones": raw["zones"], "records": out[:MAX_RECORDS],
            "by_server": sorted(per.values(), key=lambda x: -x["records"]), "unmapped": sum(1 for x in out if x["server_id"] is None),
            "truncated": len(out) > MAX_RECORDS, "cached": cached, "errors": errors}
