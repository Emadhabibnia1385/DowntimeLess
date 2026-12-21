"""A small Cloudflare REST API behind httpx.request: zones, records, token verification, and every call made."""
import copy
from urllib.parse import parse_qsl, urlsplit

import httpx

from app import failover

GOOD = "cf-good-token-0123456789abcdefghij0123456789"
Z1, Z2 = "a" * 32, "b" * 32


def rid(n):
    return "%032x" % n


def records():
    return {
        Z1: [
            {"id": rid(1), "type": "A", "name": "nl.example.com", "content": "203.0.113.1", "proxied": True, "proxiable": True, "ttl": 1},
            {"id": rid(2), "type": "A", "name": "nl.example.com", "content": "203.0.113.2", "proxied": True, "proxiable": True, "ttl": 1},
            {"id": rid(3), "type": "A", "name": "solo.example.com", "content": "198.51.100.2", "proxied": False, "proxiable": True, "ttl": 300},
            {"id": rid(4), "type": "CNAME", "name": "www.example.com", "content": "nl.example.com", "proxied": True, "proxiable": True, "ttl": 1},
            {"id": rid(5), "type": "A", "name": "auto.example.com", "content": "198.51.100.2", "proxied": False, "proxiable": True, "ttl": 60},
            {"id": rid(6), "type": "TXT", "name": "example.com", "content": "v=spf1 -all", "proxied": False, "proxiable": False, "ttl": 1,
             "comment": "spf"},
            {"id": rid(7), "type": "MX", "name": "example.com", "content": "mail.example.com", "priority": 10, "proxied": False,
             "proxiable": False, "ttl": 1},
            {"id": rid(8), "type": "NS", "name": "sub.example.com", "content": "ns1.other.net", "proxied": False, "proxiable": False, "ttl": 1},
            {"id": rid(9), "type": "A", "name": "stray.example.com", "content": "192.0.2.77", "proxied": False, "proxiable": True, "ttl": 1},
        ],
        Z2: [{"id": rid(20), "type": "AAAA", "name": "v6.example.net", "content": "2001:db8::1", "proxied": False, "proxiable": True, "ttl": 1}],
    }


class FakeCloudflare:
    """Tokens: GOOD sees both zones with DNS edit. `self.tokens` maps others to a behaviour:
    revoked, account (valid, account-owned, refused on /zones), nozones, noedit, nodns, down, limited."""

    def __init__(self):
        self.zones = {Z1: "example.com", Z2: "example.net"}
        self.records = records()
        self.tokens = {GOOD: "good"}
        self.calls = []
        self.n = 100
        self.refuse_write = None  # (status, code) for the next POST/PATCH/DELETE

    def __call__(self, method, url, params=None, json=None, headers=None, **kw):
        token = (headers or {}).get("Authorization", "")[len("Bearer "):]
        path = urlsplit(url).path.replace("/client/v4", "", 1)
        params = dict(params or {})
        self.calls.append((method, path, params, copy.deepcopy(json)))
        mode = self.tokens.get(token, "revoked")
        if mode == "down":
            raise httpx.ConnectError("no route to " + token)
        if mode == "limited":
            return self._fail(429, 10000, token)
        return self._route(mode, token, method, path, params, json)

    def _ok(self, result, info=None):
        body = {"success": True, "errors": [], "messages": [], "result": result}
        if info is not None:
            body["result_info"] = info
        return httpx.Response(200, json=body, request=httpx.Request("GET", "https://api.cloudflare.com"))

    def _fail(self, status, code, token):
        # like some providers, the message repeats what was sent: it must never reach the panel
        body = {"success": False, "errors": [{"code": code, "message": "token %s refused" % token}], "result": None}
        return httpx.Response(status, json=body, request=httpx.Request("GET", "https://api.cloudflare.com"))

    def _route(self, mode, token, method, path, params, body):
        parts = path.strip("/").split("/")
        if path == "/user/tokens/verify":
            return self._ok({"status": "active"}) if mode in ("good", "nozones", "noedit", "nodns") else self._fail(401, 1000, token)
        if path == "/accounts":
            return self._ok([{"id": "acc1"}]) if mode == "account" else self._fail(403, 9109, token)
        if parts[:1] == ["accounts"] and parts[2:] == ["tokens", "verify"]:
            return self._ok({"status": "active"}) if mode == "account" else self._fail(401, 1000, token)
        if mode in ("revoked", "account"):
            return self._fail(403 if parts == ["zones"] else 401, 9109 if parts == ["zones"] else 10000, token)
        if parts == ["zones"]:
            if mode == "nozones":
                return self._ok([], {"page": 1, "total_pages": 1})
            perms = ["#zone:read", "#dns_records:read"] + ([] if mode == "noedit" else ["#dns_records:edit"])
            return self._ok([{"id": z, "name": n, "status": "active", "permissions": perms} for z, n in self.zones.items()],
                            {"page": 1, "total_pages": 1})
        zone = parts[1] if len(parts) > 1 else ""
        if zone not in self.zones:
            return self._fail(404, 7003, token)
        if len(parts) == 2:
            return self._ok({"id": zone, "name": self.zones[zone]})
        if mode == "nodns" or (mode == "noedit" and method != "GET"):
            return self._fail(403, 10000, token)
        recs = self.records[zone]
        if len(parts) == 3:
            if method == "GET":
                return self._list(recs, params)
            return self._write(recs, body, None, token)
        found = next((r for r in recs if r["id"] == parts[3]), None)
        if found is None:
            return self._fail(404, 81044, token)
        if method == "GET":
            return self._ok(dict(found))
        if self.refuse_write:
            status, code = self.refuse_write
            self.refuse_write = None
            return self._fail(status, code, token)
        if method == "DELETE":
            recs.remove(found)
            return self._ok({"id": found["id"]})
        return self._write(recs, body, found, token)

    def _list(self, recs, params):
        rows = sorted(recs, key=lambda r: (r["name"], r["type"], r["id"]))
        if params.get("name.contains"):
            rows = [r for r in rows if params["name.contains"] in r["name"]]
        if params.get("name.exact"):
            rows = [r for r in rows if r["name"] == params["name.exact"]]
        if params.get("type"):
            rows = [r for r in rows if r["type"] == params["type"]]
        page, per = int(params.get("page", 1)), int(params.get("per_page", 100))
        pages = max(1, -(-len(rows) // per))
        return self._ok([dict(r) for r in rows[(page - 1) * per: page * per]],
                        {"page": page, "per_page": per, "total_count": len(rows), "total_pages": pages})

    def _write(self, recs, body, found, token):
        if self.refuse_write:
            status, code = self.refuse_write
            self.refuse_write = None
            return self._fail(status, code, token)
        new = dict(found or {}, **body)
        others = [r for r in recs if r is not found and r["name"] == new["name"]]
        if any((r["type"], r["content"]) == (new["type"], new["content"]) for r in others):
            return self._fail(400, 81057, token)
        if others and "CNAME" in [new["type"]] + [r["type"] for r in others]:
            return self._fail(400, 81053, token)
        if found is None:
            self.n += 1
            new["id"] = rid(self.n)
            new["proxiable"] = new["type"] in ("A", "AAAA", "CNAME")
            recs.append(new)
        else:
            found.update(new)
        return self._ok(dict(new))

    def writes(self):
        return [c for c in self.calls if c[0] in ("POST", "PATCH", "DELETE")]

    def find(self, name, kind=None):
        return [r for z in self.records.values() for r in z if r["name"] == name and kind in (None, r["type"])]


def install(monkeypatch):
    fake = FakeCloudflare()
    monkeypatch.setattr(httpx, "request", fake)
    monkeypatch.setattr(failover, "API", "https://api.cloudflare.com/client/v4")
    return fake

