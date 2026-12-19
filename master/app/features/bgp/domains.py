"""Reading the A, AAAA and CNAME records of a Cloudflare account, zone by zone. Nothing here writes to Cloudflare.

A proxied record still carries the origin address, so it maps to a server like any other; the `proxied` flag is what tells the
owner the visitor never sees that address."""
from typing import Any, Dict, List, Tuple

import httpx

from ... import failover

MAX_ZONES = 100
MAX_PAGES = 20
PER_PAGE = 1000
WORKERS = 4
TYPES = ("A", "AAAA", "CNAME")
FAILURES = (httpx.HTTPError, failover.CloudError, KeyError, TypeError, ValueError)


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


def classify(exc: Exception) -> str:
    """The only thing that is kept of a failure: auth (token refused), http (Cloudflare unreachable or erroring) or incomplete."""
    if isinstance(exc, httpx.HTTPStatusError):
        return "auth" if exc.response.status_code in (401, 403) else "http"
    if isinstance(exc, httpx.HTTPError):
        return "http"
    return "incomplete"


def read_zone(token: str, zone: Dict[str, str]) -> Tuple[Dict[str, str], Any, str]:
    """(zone, records or None, error class)."""
    try:
        return zone, zone_records(token, zone["id"]), ""
    except FAILURES as exc:
        return zone, None, classify(exc)
