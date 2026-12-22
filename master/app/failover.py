"""Follow visible aliases, but change only the record explicitly enrolled by its owner.

Every write is preceded by a saved intent, so a restart or a failed call is read back from Cloudflare, never guessed."""
import ipaddress
import re
import time

import httpx

API = "https://api.cloudflare.com/client/v4"


class CloudError(Exception):
    """Cloudflare answered, but not with a complete, successful reply."""


MAX_REMOVALS = 2  # removals or redirects of one rule per window; more means the server is flapping
REMOVAL_WINDOW_S = 6 * 3600
STABLE_S = 300  # the server must stay up this long before its record comes back
RETRY_S = 60
INTENT_FRESH_S = 900
LOOKUP_TYPES = ("A", "AAAA", "CNAME")
TARGET_TYPES = ("MX", "SRV", "NS")  # records that name a host: shown as dependents, never changed


def verdict(db, ws, address, port, now, spacing=40):
    """'up' or 'down' only when at least two online relays of this workspace agree over three probes `spacing` s apart or more.

    A relay never votes on its own address: its DNAT does not apply to traffic it starts itself, so it sees "refused"."""
    rows = db.execute(
        "SELECT p.server_id, p.ts, p.ok, p.tls FROM probes p JOIN servers s ON s.id=p.server_id "
        "WHERE s.workspace_id=? AND s.role='relay' AND s.last_seen>=? AND p.target=? AND p.port=? AND p.ts BETWEEN ? AND ? "
        "AND s.public_ip IS NOT p.target AND NOT EXISTS "
        "(SELECT 1 FROM server_ips i WHERE i.workspace_id=s.workspace_id AND i.server_id=s.id AND i.ip=p.target) "
        "ORDER BY p.ts DESC", (ws, now - 90, address, port, now - 180, now))
    samples = {}
    for r in rows:
        group = samples.setdefault(r["server_id"], {})
        group[r["ts"]] = bool(r["ok"]) and r["tls"] != 0
    votes = []
    for group in samples.values():
        times = list(group)[:3]
        if len(times) == 3 and times[0] >= now - 75 and times[0] - times[-1] >= spacing:
            votes.append(sum(group[t] for t in times))
    if len(votes) >= 2 and min(votes) == 3:
        return "up"
    if len(votes) >= 2 and max(votes) == 0 and not any(
            ok for group in samples.values() for ts, ok in group.items() if ts >= now - 75):
        proven = db.execute("SELECT 1 FROM probe_ports WHERE workspace_id=? AND target=? AND port=? AND last_ok>=?",
                            (ws, address, port, now - 86400)).fetchone()
        if proven:
            return "down"
    return "unknown"


def cloud(token, zone, method, suffix="", **kwargs):
    res = httpx.request(method, "%s/zones/%s/dns_records%s" % (API, zone, suffix),
                        headers={"Authorization": "Bearer " + token}, timeout=8, follow_redirects=False, **kwargs)
    res.raise_for_status()
    body = res.json()
    if not body.get("success") or body.get("result_info", {}).get("total_pages", 1) > 1:
        raise CloudError("incomplete Cloudflare response")
    return body["result"]


def zones(token):
    """The zones this token can see, for the zone picker; a token without Zone:Read raises."""
    found = []
    for page in range(1, 6):
        res = httpx.get(API + "/zones", params={"per_page": 50, "page": page}, headers={"Authorization": "Bearer " + token},
                        timeout=8, follow_redirects=False)
        res.raise_for_status()
        body = res.json()
        if not body.get("success"):
            raise CloudError("Cloudflare refused")
        found += [{"id": z["id"], "name": z["name"]} for z in body["result"]]
        if page >= body.get("result_info", {}).get("total_pages", 1):
            return found
    raise CloudError("too many zones")


def inventory(zone_ids, token):
    names = {}
    ids = list(dict.fromkeys(z.strip() for z in zone_ids.split(",")))
    if not 1 <= len(ids) <= 8 or not all(re.fullmatch("[a-f0-9]{32}", z) for z in ids):
        raise ValueError("zone")
    for zone in ids:
        for r in cloud(token, zone, "GET", params={"per_page": 5000}):
            name = r["name"].lower().rstrip(".")
            r["zone"] = zone
            names.setdefault(name, []).append(r)
    return names


def _host(value):
    return value.lower().rstrip(".")


def chain(names, name, forbidden=""):
    path = []
    while name not in path and name != forbidden and len(path) < 16:
        path.append(name)
        rows = names.get(name, [])
        aliases = [r for r in rows if r["type"] == "CNAME"]
        if not aliases:
            return path, [r["content"] for r in rows if r["type"] in ("A", "AAAA")]
        if len(aliases) != 1:
            break
        name = _host(aliases[0]["content"])
    raise ValueError("ambiguous or circular DNS")


def _view(r):
    return {"type": r["type"], "content": r["content"], "ttl": r.get("ttl"), "proxied": bool(r.get("proxied")), "zone": r["zone"]}


def preview(cfg, token, names=None):
    """The dependency picture before anything is activated: the chain, the names that follow it, the records that point at
    these names without being followed, and the other types on the name."""
    if names is None:
        names = inventory(cfg.zone, token)
    path, addresses = chain(names, cfg.domain)
    affected = {cfg.domain}
    for _ in range(16):
        before = len(affected)
        affected.update(n for n, rows in names.items() if any(
            r["type"] == "CNAME" and _host(r["content"]) in affected for r in rows))
        if len(affected) == before:
            break
    backup = chain(names, cfg.fallback, cfg.domain) if cfg.fallback else ([], [])
    watched = set(path) | affected | set(backup[0])
    dependents = [{"name": n, "type": r["type"], "content": r["content"]}
                  for n, rows in sorted(names.items()) for r in rows
                  if r["type"] in TARGET_TYPES and _host(r["content"].split()[-1] if r["content"].split() else "") in watched][:50]
    return {"path": path, "addresses": addresses, "aliases": sorted(affected - {cfg.domain}),
            "backup": backup, "types": sorted({r["type"] for r in names.get(cfg.domain, [])}),
            "records": {n: [_view(r) for r in names.get(n, []) if r["type"] in LOOKUP_TYPES]
                        for n in dict.fromkeys(path + sorted(affected) + backup[0])},
            "dependents": dependents}


def enroll(cfg, names):
    """The one record this rule may ever change, or ValueError when it is not safe to enrol."""
    rows = [r for r in names.get(cfg.domain, []) if r["type"] == cfg.kind]
    if len({r["zone"] for r in rows}) != 1:
        raise ValueError("ambiguous zone")
    if cfg.kind == "CNAME":
        _, ips = chain(names, cfg.domain)
        _, backup = chain(names, cfg.fallback, cfg.domain)
        if len(rows) != 1 or cfg.ip not in ips or not backup or cfg.ip in backup:
            raise ValueError("unverified alias")
        return rows[0]
    address = cfg.address or cfg.ip
    if ipaddress.ip_address(address).version != (6 if cfg.kind == "AAAA" else 4):
        raise ValueError("address family")
    chosen = [r for r in rows if r["content"] == address]
    if len(chosen) != 1 or len(rows) < 2:
        raise ValueError("no peer")
    return chosen[0]


def payload(row):
    return {k: row[k] for k in ("name", "type", "content", "proxied", "ttl", "comment", "tags", "settings")
            if row.get(k) is not None}


def _fresh(state, op, now):
    intent = state.get("intent")
    return bool(intent) and intent.get("op") == op and now - intent.get("at", 0) <= INTENT_FRESH_S


def _stable(state, now):
    return now - state.get("up_since", now) >= STABLE_S


def _spare(state, now):
    """Removals still allowed in the window; the list also records every attempt, so a failing API cannot loop."""
    recent = [t for t in state.get("changes", []) if t > now - REMOVAL_WINDOW_S]
    state["changes"] = recent
    return len(recent) < MAX_REMOVALS


def _alias(db, ws, cfg, token, state, save, healthy, now, emit):
    names = inventory(cfg.zone, token)
    rows = [r for r in names.get(cfg.domain, []) if r["id"] == state["record"] and r["type"] == "CNAME"]
    if len(rows) != 1:
        return "conflict"
    row = rows[0]
    original = state["original"]["content"]
    if row["content"] not in (original, cfg.fallback) or {**payload(row), "content": original} != state["original"]:
        return "conflict"
    if row["content"] == original and state.get("backup"):
        if _fresh(state, "restore", now):  # our own restore landed
            for key in ("backup", "retry_after", "intent", "up_since"):
                state.pop(key, None)
            save()
            emit("auto_dns", "alias restored", {"domain": cfg.domain, "to": original})
            return "restored"
        if _fresh(state, "redirect", now):  # our redirect did not take effect: nothing changed, try again later
            for key in ("backup", "intent"):
                state.pop(key, None)
            state["retry_after"] = now + RETRY_S
            save()
            emit("auto_dns", "redirect did not apply", {"domain": cfg.domain})
            return "write_failed"
        for key in ("backup", "retry_after", "intent", "up_since"):  # someone put the original back by hand
            state.pop(key, None)
        if not healthy:
            state["manual_hold"] = True
        save()
        return "restored" if healthy else "conflict"
    if row["content"] == cfg.fallback and not state.get("backup"):
        return "conflict"
    _, primary = chain(names, _host(original), cfg.domain)
    if cfg.ip not in primary:
        return "conflict"
    if row["content"] == cfg.fallback and state.get("intent", {}).get("op") == "redirect":
        state.pop("intent")  # the redirect is visible: it landed
        save()
    if not healthy:
        _, peers = chain(names, cfg.fallback, cfg.domain)
        if sorted(peers) != sorted(state["targets"][1:]):
            return "conflict"
        if state.get("backup"):
            return "redirected"
        if not peers or cfg.ip in peers or not all(verdict(db, ws, ip, cfg.port, now) == "up" for ip in peers):
            return "no_backup"
        if now < state.get("retry_after", 0):
            return "verifying"
        if not _spare(state, now):
            return "flapping"
        if cfg.mode == "dry_run":
            emit("auto_dry_run", "would redirect alias", {"domain": cfg.domain, "from": original, "to": cfg.fallback})
            return "would_redirect"
        state["backup"] = state["original"]
        state["changes"].append(now)
        state["intent"] = {"op": "redirect", "at": now}
        state["retry_after"] = now + RETRY_S
        save()
        emit("auto_dns", "redirecting alias", {"domain": cfg.domain, "from": original, "to": cfg.fallback})
        cloud(token, row["zone"], "PATCH", "/" + row["id"], json={"content": cfg.fallback})
        return "verifying"
    if not _stable(state, now):
        return "stabilizing"
    if now < state.get("retry_after", 0):
        return "verifying"
    state["retry_after"] = now + RETRY_S
    state["intent"] = {"op": "restore", "at": now}
    save()
    emit("auto_dns", "restoring alias", {"domain": cfg.domain, "to": original})
    cloud(token, row["zone"], "PATCH", "/" + row["id"], json={"content": original})
    return "verifying"


def reconcile(db, ws, s, cfg, token, state, save, emit=lambda *a: None):
    now = int(time.time())
    if s["public_ip"] != cfg.ip:
        return "ip_changed"
    address = cfg.address or cfg.ip
    result = verdict(db, ws, address, cfg.port, now)
    healthy = s["status"] == "online" and result == "up"
    if state.get("manual_hold"):
        if not healthy:
            return "conflict"
        state.pop("manual_hold")
        save()
    if state.get("backup"):  # only our own restore write waits for a stable server; seeing the record back never does
        if healthy:
            state.setdefault("up_since", now)
        else:
            state.pop("up_since", None)
    elif s["status"] != "offline":
        return "ready"
    elif result != "down":
        return "unconfirmed"
    if cfg.kind == "CNAME":
        return _alias(db, ws, cfg, token, state, save, healthy, now, emit)
    zone = state["zone"]
    rows = [r for r in inventory(cfg.zone, token).get(cfg.domain, []) if r["type"] == cfg.kind and r["zone"] == zone]
    matching = [r for r in rows if r["content"] == address]
    if state.get("backup"):
        if matching:
            if len(matching) != 1 or payload(matching[0]) != state["backup"]:
                return "conflict"
            if not state.get("removed") and _fresh(state, "delete", now):  # the delete did not take effect: roll back
                for key in ("backup", "intent"):
                    state.pop(key, None)
                state["retry_after"] = now + RETRY_S
                save()
                emit("auto_dns", "removal did not apply", {"domain": cfg.domain, "address": address})
                return "write_failed"
            for key in ("backup", "removed", "retry_after", "intent", "up_since"):
                state.pop(key, None)
            state["record"] = matching[0]["id"]
            save()
            emit("auto_dns", "record restored", {"domain": cfg.domain, "address": address})
            return "restored"
        state["removed"] = True
        if state.get("intent", {}).get("op") == "delete":
            state.pop("intent")
        save()
        if not healthy:
            return "removed"
        if sorted(r["content"] for r in rows) != sorted(state["peers"]):
            return "conflict"
        if not _stable(state, now):
            return "stabilizing"
        if now < state.get("retry_after", 0):
            return "verifying"
        state["retry_after"] = now + RETRY_S
        state["intent"] = {"op": "post", "at": now}
        save()
        emit("auto_dns", "restoring record", {"domain": cfg.domain, "address": address})
        cloud(token, zone, "POST", json=state["backup"])
        return "verifying"
    if len(matching) != 1 or matching[0]["id"] != state.get("record") or payload(matching[0]) != state["original"]:
        return "conflict"
    if sorted(r["content"] for r in rows) != sorted(state["targets"]):
        return "conflict"
    if not any(r["content"] != address and verdict(db, ws, r["content"], cfg.port, now) == "up" for r in rows):
        return "no_backup"
    if now < state.get("retry_after", 0):
        return "verifying"
    if not _spare(state, now):
        return "flapping"
    peers = [r["content"] for r in rows if r["content"] != address]
    if cfg.mode == "dry_run":
        emit("auto_dry_run", "would remove record", {"domain": cfg.domain, "address": address, "keeps": peers})
        return "would_remove"
    state["peers"] = peers
    state["backup"] = payload(matching[0])
    state["changes"].append(now)
    state["intent"] = {"op": "delete", "at": now}
    save()
    emit("auto_dns", "removing record", {"domain": cfg.domain, "address": address, "keeps": peers})
    cloud(token, zone, "DELETE", "/" + matching[0]["id"])
    return "verifying"


def force_restore(cfg, token, state, save, emit):
    """A person's decision: put the original record back now. The next tick sees it and clears the state."""
    now = int(time.time())
    names = inventory(cfg.zone, token)
    if cfg.kind == "CNAME":
        rows = [r for r in names.get(cfg.domain, []) if r["id"] == state["record"] and r["type"] == "CNAME"]
        if len(rows) != 1:
            raise ValueError("record changed")
        state["intent"] = {"op": "restore", "at": now}
        save()
        emit("auto_dns", "manual restore of alias", {"domain": cfg.domain})
        cloud(token, rows[0]["zone"], "PATCH", "/" + rows[0]["id"], json={"content": state["original"]["content"]})
        return
    rows = [r for r in names.get(cfg.domain, []) if r["type"] == cfg.kind and r["zone"] == state["zone"]]
    if any(r["content"] == state["backup"]["content"] for r in rows):
        return
    state["removed"] = True
    state["intent"] = {"op": "post", "at": now}
    save()
    emit("auto_dns", "manual restore of record", {"domain": cfg.domain, "address": state["backup"]["content"]})
    cloud(token, state["zone"], "POST", json=state["backup"])
