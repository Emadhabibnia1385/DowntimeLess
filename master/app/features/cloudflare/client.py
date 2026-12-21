"""Cloudflare's REST API for the DNS dashboard and the token test.

Every failure becomes one fixed word (`CfError.kind`); the provider's body never leaves this module, since some answers echo
part of the request. The token travels only in the Authorization header."""
from typing import Any, Dict, List, Optional, Tuple

import httpx

from ... import failover

# Cloudflare error codes: a token that is malformed, unknown, revoked or expired
BAD_TOKEN = {1000, 1001, 6003, 6111, 9106, 9109}
DUPLICATE = {81057, 81058}  # an identical record already exists
CONFLICT = {81053, 81054, 81055, 81056}  # an alias next to another record of the same name
EDIT = "#dns_records:edit"


class CfError(Exception):
    """rejected | permission | forbidden (401/403 not yet told apart) | not_found | limited | duplicate | conflict |
    refused (Cloudflare refused the content) | unreachable | failed (an answer we cannot read)."""

    def __init__(self, kind: str):
        super().__init__(kind)
        self.kind = kind


def _codes(res: httpx.Response) -> set:
    try:
        return {e.get("code") for e in res.json().get("errors", []) if isinstance(e, dict)}
    except (ValueError, AttributeError):
        return set()


def _kind(status: int, codes: set) -> str:
    if status == 401:
        return "rejected" if codes & BAD_TOKEN or not codes else "forbidden"
    if status == 403:
        return "forbidden"
    if status == 404:
        return "not_found"
    if status == 429:
        return "limited"
    if status >= 500:
        return "unreachable"
    if codes & BAD_TOKEN:
        return "rejected"
    if codes & DUPLICATE:
        return "duplicate"
    if codes & CONFLICT:
        return "conflict"
    return "refused" if status == 400 else "failed"


def call(token: str, method: str, path: str, params: Optional[Dict[str, Any]] = None,
         body: Optional[Dict[str, Any]] = None) -> Tuple[Any, Dict[str, Any]]:
    """(result, result_info) of one request, or CfError."""
    try:
        res = httpx.request(method, failover.API + path, params=params, json=body, timeout=10, follow_redirects=False,
                            headers={"Authorization": "Bearer " + token})
    except httpx.HTTPError:
        raise CfError("unreachable") from None
    if res.status_code >= 400:
        raise CfError(_kind(res.status_code, _codes(res)))
    try:
        data = res.json()
    except ValueError:
        raise CfError("failed") from None
    if not isinstance(data, dict) or not data.get("success"):
        raise CfError(_kind(400, _codes(res)))
    info = data.get("result_info")
    return data.get("result"), info if isinstance(info, dict) else {}


def _active(token: str, path: str) -> bool:
    try:
        result, _ = call(token, "GET", path)
    except CfError:
        return False
    return isinstance(result, dict) and result.get("status") == "active"


def token_alive(token: str) -> bool:
    """Whether Cloudflare still knows the token: a user token answers on /user, an account-owned one only on its account."""
    if _active(token, "/user/tokens/verify"):
        return True
    try:
        accounts, _ = call(token, "GET", "/accounts", {"per_page": 5})
    except CfError:
        return False
    return any(isinstance(a, dict) and isinstance(a.get("id"), str) and a["id"].isalnum()
               and _active(token, "/accounts/%s/tokens/verify" % a["id"]) for a in (accounts or [])[:5])


def resolve(token: str, err: CfError) -> CfError:
    """Tell a refused token (401/403) apart: a live token that is refused lacks a permission."""
    if err.kind == "forbidden":
        return CfError("permission" if token_alive(token) else "rejected")
    return err


def zones(token: str) -> List[Dict[str, Any]]:
    found: List[Dict[str, Any]] = []
    for page in range(1, 11):
        try:
            result, info = call(token, "GET", "/zones", {"per_page": 50, "page": page})
        except CfError as err:
            raise resolve(token, err) from None
        for z in result or []:
            if not (isinstance(z, dict) and isinstance(z.get("id"), str) and isinstance(z.get("name"), str)):
                raise CfError("failed")
            perms = z.get("permissions")
            found.append({"id": z["id"], "name": z["name"], "status": str(z.get("status") or ""),
                          "can_edit": (EDIT in perms) if isinstance(perms, list) and perms else None})
        if page >= int(info.get("total_pages") or 1):
            return found
    return found


def check(token: str) -> str:
    """The status word of the credential test: ok, rejected, permission, no_zones, limited, unreachable or failed."""
    try:
        found = zones(token)
    except CfError as err:
        return err.kind if err.kind in ("rejected", "permission", "limited", "unreachable") else "failed"
    if not found:
        return "no_zones"
    try:
        call(token, "GET", "/zones/%s/dns_records" % found[0]["id"], {"per_page": 5})
    except CfError as err:  # the zones answered, so the token itself is alive
        return err.kind if err.kind in ("limited", "unreachable") else "permission"
    if all(z["can_edit"] is False for z in found):
        return "permission"
    return "ok"
