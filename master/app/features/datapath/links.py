"""Share links and subscriptions to Xray outbounds, for the relays' data-path tests.

Only the parts a test client needs are read. A link this module cannot turn into a complete outbound is skipped, never
guessed. The address of an outbound is replaced later by the address of the server under test.
"""
import base64
import binascii
import copy
import json
import re
from typing import Any, Dict, List, Optional
from urllib.parse import parse_qs, unquote, urlsplit

SCHEMES = ("vless", "vmess", "trojan", "ss", "wireguard", "wg")
NETWORKS = {"tcp": "tcp", "raw": "tcp", "ws": "ws", "grpc": "grpc", "xhttp": "xhttp", "splithttp": "xhttp",
            "httpupgrade": "httpupgrade"}
MAX_LINKS = 2000
KEY_RE = re.compile(r"^[A-Za-z0-9+/_=-]{20,64}$")


def _b64(text: str) -> Optional[str]:
    text = text.strip()
    try:
        return base64.b64decode(text + "=" * (-len(text) % 4), altchars=b"-_" if ("-" in text or "_" in text) else None).decode()
    except (binascii.Error, UnicodeDecodeError, ValueError):
        return None


def split(body: str) -> List[str]:
    """The share links of a subscription body: plain lines or one base64 blob."""
    body = (body or "").strip()
    if "://" not in body:
        body = _b64(body) or ""
    return [line.strip() for line in body.splitlines() if "://" in line][:MAX_LINKS]


def _q(query: Dict[str, List[str]], key: str, default: str = "") -> str:
    vals = query.get(key)
    return vals[0] if vals else default


def _stream(q: Dict[str, List[str]]) -> Optional[Dict[str, Any]]:
    network = NETWORKS.get(_q(q, "type", "tcp").lower())
    security = _q(q, "security", "none").lower() or "none"
    if not network or security not in ("none", "tls", "reality"):
        return None
    out: Dict[str, Any] = {"network": network, "security": security}
    host, path = _q(q, "host"), unquote(_q(q, "path"))
    if security == "tls":
        tls: Dict[str, Any] = {"serverName": _q(q, "sni") or host, "fingerprint": _q(q, "fp", "chrome")}
        if _q(q, "alpn"):
            tls["alpn"] = [a for a in unquote(_q(q, "alpn")).split(",") if a]
        out["tlsSettings"] = tls
    elif security == "reality":
        if not _q(q, "pbk") or not _q(q, "sni"):
            return None
        out["realitySettings"] = {"serverName": _q(q, "sni"), "fingerprint": _q(q, "fp", "chrome"), "publicKey": _q(q, "pbk"),
                                  "shortId": _q(q, "sid"), "spiderX": unquote(_q(q, "spx"))}
    if network == "tcp" and _q(q, "headerType") == "http":
        out["tcpSettings"] = {"header": {"type": "http", "request": {"path": [path or "/"], "headers": {"Host": [host]} if host else {}}}}
    elif network == "ws":
        out["wsSettings"] = {"path": path or "/", **({"host": host} if host else {})}
    elif network == "grpc":
        out["grpcSettings"] = {"serviceName": unquote(_q(q, "serviceName"))}
    elif network == "xhttp":
        out["xhttpSettings"] = {"path": path or "/", **({"host": host} if host else {}), **({"mode": _q(q, "mode")} if _q(q, "mode") else {})}
    elif network == "httpupgrade":
        out["httpupgradeSettings"] = {"path": path or "/", **({"host": host} if host else {})}
    return out


def _wireguard(u, q) -> Optional[Dict[str, Any]]:
    secret = unquote(u.username or "")
    peer = _q(q, "publickey") or _q(q, "publicKey") or _q(q, "pbk")
    address = [a for a in unquote(_q(q, "address") or _q(q, "ip")).split(",") if a]
    if not KEY_RE.match(secret) or not KEY_RE.match(peer) or not address:
        return None
    peer_out: Dict[str, Any] = {"publicKey": peer, "endpoint": "", "keepAlive": 0}
    psk = _q(q, "presharedkey") or _q(q, "presharedKey") or _q(q, "psk")
    if psk:
        peer_out["preSharedKey"] = psk
    settings: Dict[str, Any] = {"secretKey": secret, "address": address, "peers": [peer_out],
                                "mtu": int(_q(q, "mtu", "1280")) if _q(q, "mtu", "1280").isdigit() else 1280}
    reserved = _q(q, "reserved")
    if reserved and re.fullmatch(r"\d{1,3},\d{1,3},\d{1,3}", reserved):
        settings["reserved"] = [int(x) for x in reserved.split(",")]
    return {"protocol": "wireguard", "settings": settings}


def rename(outbound: Dict[str, Any], old: str, new: str) -> Dict[str, Any]:
    """A copy whose TLS name and HTTP Host say `new` where they said the link's address `old`: the users of a record connect
    with its own name, and the server's certificate is issued for that name. Reality names are camouflage and stay."""
    ob = copy.deepcopy(outbound)
    st = ob.get("streamSettings") or {}
    tls = st.get("tlsSettings")
    if tls and tls.get("serverName") == old:
        tls["serverName"] = new
    for key in ("wsSettings", "httpupgradeSettings", "xhttpSettings"):
        if (st.get(key) or {}).get("host") == old:
            st[key]["host"] = new
    req = ((st.get("tcpSettings") or {}).get("header") or {}).get("request") or {}
    if (req.get("headers") or {}).get("Host") == [old]:
        req["headers"]["Host"] = [new]
    return ob


def parse(link: str) -> Optional[Dict[str, Any]]:
    """{"proto", "host", "port", "name", "outbound"} for one share link, or None."""
    link = link.strip()
    scheme = link.split("://", 1)[0].lower()
    if scheme not in SCHEMES:
        return None
    if scheme == "vmess":
        raw = _b64(link.split("://", 1)[1].split("#", 1)[0])
        try:
            v = json.loads(raw or "")
            host, port, uid = str(v["add"]), int(v["port"]), str(v["id"])
        except (ValueError, KeyError, TypeError):
            return None
        q = {"type": [v.get("net") or "tcp"], "security": [v.get("tls") or "none"], "sni": [v.get("sni") or ""],
             "host": [v.get("host") or ""], "path": [v.get("path") or ""], "headerType": [v.get("type") or ""],
             "fp": [v.get("fp") or "chrome"], "alpn": [v.get("alpn") or ""], "serviceName": [v.get("path") or ""]}
        stream = _stream(q)
        if not stream:
            return None
        ob = {"protocol": "vmess", "settings": {"vnext": [{"address": host, "port": port, "users": [
            {"id": uid, "security": v.get("scy") or "auto"}]}]}, "streamSettings": stream}
        return {"proto": "vmess", "host": host.lower(), "port": port, "name": str(v.get("ps") or ""), "outbound": ob}
    try:
        u = urlsplit(link)
        host, port = (u.hostname or "").lower(), u.port
    except ValueError:
        return None
    if not host or not port:
        return None
    q = parse_qs(u.query)
    name = unquote(u.fragment or "")
    if scheme in ("wireguard", "wg"):
        ob = _wireguard(u, q)
        proto = "wireguard"
    elif scheme == "ss":
        user = unquote(u.username or "")
        decoded = _b64(user) if ":" not in user else user
        if not decoded or ":" not in decoded:
            return None
        method, password = decoded.split(":", 1)
        ob = {"protocol": "shadowsocks", "settings": {"servers": [{"address": host, "port": port, "method": method, "password": password}]}}
        proto = "shadowsocks"
    else:
        user = unquote(u.username or "")
        stream = _stream(q)
        if not user or not stream:
            return None
        if scheme == "vless":
            ob = {"protocol": "vless", "settings": {"vnext": [{"address": host, "port": port, "users": [
                {"id": user, "encryption": _q(q, "encryption", "none") or "none", **({"flow": _q(q, "flow")} if _q(q, "flow") else {})}]}]},
                "streamSettings": stream}
        else:
            ob = {"protocol": "trojan", "settings": {"servers": [{"address": host, "port": port, "password": user}]}, "streamSettings": stream}
        proto = scheme
    if not ob:
        return None
    return {"proto": proto, "host": host, "port": port, "name": name, "outbound": ob}


def retarget(outbound: Dict[str, Any], address: str, port: int) -> Dict[str, Any]:
    """A copy of the outbound that connects to `address:port` instead of the name in the link."""
    ob = json.loads(json.dumps(outbound))
    s = ob["settings"]
    if ob["protocol"] == "wireguard":
        s["peers"][0]["endpoint"] = ("[%s]:%d" if ":" in address else "%s:%d") % (address, port)
    else:
        target = (s.get("vnext") or s.get("servers"))[0]
        target["address"], target["port"] = address, port
    return ob
