"""The fleet as a table posted to a Telegram channel: one row per server, chosen columns only, on a schedule or on demand.

Columns are a closed allowlist of ids. Nothing secret (passwords, keys, tokens, subscription links, enroll tokens, panel URLs)
has a column, and a row is built field by field from the allowlist, never by copying the server row. The message is a Telegram
rich message (sendRichMessage with a table block, Bot API 10.x); when the API refuses it, an HTML <pre> table goes instead.
A table that does not fit one message (500 blocks, 32768 characters; 4096 for the fallback) is split into several."""
import json
import logging
import re
import sqlite3
import time
import unicodedata
from html import escape
from typing import Any, Dict, List, Optional, Sequence, Tuple

from ...db import connect
from ...errors import DLError
from ...faformat import ago, digits, percent, tehran_stamp
from ..reports import events
from ..servers.service import clean_ports, note_is_secret, role_of, status_of
from ..uptime import service as uptime

log = logging.getLogger("dl.fleet_table")

# the only columns that exist, in the order they are shown
COLUMNS: Tuple[str, ...] = ("name", "ipv4", "ports", "role", "location", "category", "status", "uptime", "issues",
                            "agent_version", "last_report", "note")
DEFAULT_COLUMNS: Tuple[str, ...] = ("name", "ipv4", "ports", "role", "location", "status")
# anything that smells of a secret can never become a column, whatever the allowlist above says
DENY = re.compile(r"pass|secret|token|key|hash|subscri|link|url|enroll|cred|cookie|session|uuid|private", re.I)
SCHEDULES: Tuple[int, ...] = (0, 1, 6, 12, 24)
NO_CATEGORY = 0
MAX_CATEGORIES = 100

HEADERS = {
    "name": "نام", "ipv4": "IP", "ports": "پورت", "role": "نقش", "location": "مکان", "category": "دسته", "status": "وضعیت",
    "uptime": "دسترس‌پذیری ۲۴ ساعت", "issues": "مشکل باز", "agent_version": "نسخهٔ agent", "last_report": "آخرین گزارش",
    "note": "توضیحات",
}
LTR_COLUMNS = ("ipv4", "ports", "agent_version")
CENTERED = ("status", "uptime", "issues", "agent_version", "ipv4", "ports")
STATUS = {"online": "🟢 آنلاین", "offline": "🔴 آفلاین", "pending": "⚪ در انتظار نصب"}
ROLES = {"relay": "رله ایران", "exit": "نود", "panel": "پنل + نود", "panel_only": "پنل", "other": "سرور جانبی"}
COUNTRIES = {
    "IR": "ایران", "DE": "آلمان", "NL": "هلند", "FI": "فنلاند", "FR": "فرانسه", "GB": "انگلستان", "US": "آمریکا",
    "CA": "کانادا", "TR": "ترکیه", "AE": "امارات", "RU": "روسیه", "SE": "سوئد", "NO": "نروژ", "DK": "دانمارک",
    "CH": "سوئیس", "AT": "اتریش", "IT": "ایتالیا", "ES": "اسپانیا", "PT": "پرتغال", "PL": "لهستان", "CZ": "چک",
    "RO": "رومانی", "BG": "بلغارستان", "HU": "مجارستان", "LT": "لیتوانی", "LV": "لتونی", "EE": "استونی",
    "UA": "اوکراین", "MD": "مولداوی", "AM": "ارمنستان", "GE": "گرجستان", "AZ": "آذربایجان", "KZ": "قزاقستان",
    "IQ": "عراق", "OM": "عمان", "QA": "قطر", "BH": "بحرین", "SA": "عربستان", "KW": "کویت", "IN": "هند",
    "SG": "سنگاپور", "HK": "هنگ‌کنگ", "JP": "ژاپن", "KR": "کره جنوبی", "CN": "چین", "TW": "تایوان",
    "AU": "استرالیا", "BR": "برزیل", "BE": "بلژیک", "LU": "لوکزامبورگ", "IE": "ایرلند", "IS": "ایسلند",
    "GR": "یونان", "CY": "قبرس", "RS": "صربستان", "HR": "کرواسی", "SK": "اسلواکی", "SI": "اسلوونی",
    "AL": "آلبانی", "MK": "مقدونیه شمالی", "IL": "اسرائیل", "AF": "افغانستان", "PK": "پاکستان", "MY": "مالزی",
    "ID": "اندونزی", "TH": "تایلند", "VN": "ویتنام", "ZA": "آفریقای جنوبی", "EG": "مصر", "MX": "مکزیک",
}

# Telegram's limits (https://core.telegram.org/bots/api/rich-messages.md): 500 blocks including table rows, 32768
# characters, 20 columns; a plain message is 4096 characters. Kept below them on purpose.
RICH_MAX_ROWS = 400
RICH_MAX_CHARS = 30000
PRE_MAX_CHARS = 3800
MAX_COLUMNS = 20
TICK_S = 60
RETRY_S = 300  # a failed post is tried again on a later tick, never more often than this
MANUAL_GAP_S = 30

assert len(COLUMNS) <= MAX_COLUMNS and not [c for c in COLUMNS if DENY.search(c)]


# ---- settings ------------------------------------------------------------------------------------

def clean_columns(raw: Sequence[Any]) -> List[str]:
    """Known column ids in display order; an unknown or secret id is refused, never dropped silently."""
    if not isinstance(raw, (list, tuple)) or not raw or len(raw) > MAX_COLUMNS:
        raise DLError("fleet_table.invalid")
    for col in raw:
        if not isinstance(col, str) or col not in COLUMNS or DENY.search(col):
            raise DLError("fleet_table.column_unknown")
    return [c for c in COLUMNS if c in raw]


def clean_categories(db: sqlite3.Connection, ws: int, raw: Sequence[Any]) -> List[int]:
    """Category ids of this workspace (0 is «no category»); empty means every server."""
    if not isinstance(raw, (list, tuple)) or len(raw) > MAX_CATEGORIES:
        raise DLError("fleet_table.invalid")
    out: List[int] = []
    for cid in raw:
        if not isinstance(cid, int) or isinstance(cid, bool):
            raise DLError("fleet_table.invalid")
        if cid != NO_CATEGORY and not db.execute("SELECT 1 FROM categories WHERE id=? AND workspace_id=?", (cid, ws)).fetchone():
            raise DLError("fleet_table.invalid")
        if cid not in out:
            out.append(cid)
    return sorted(out)


def _loads(text: str, default: Any) -> Any:
    try:
        value = json.loads(text)
    except (TypeError, ValueError):
        return default
    return value if isinstance(value, type(default)) else default


def settings_of(db: sqlite3.Connection, ws: int, channel_id: int) -> Dict[str, Any]:
    row = db.execute("SELECT * FROM channel_fleet_tables WHERE channel_id=? AND workspace_id=?", (channel_id, ws)).fetchone()
    if not row:
        return {"channel_id": channel_id, "enabled": False, "categories": [], "columns": list(DEFAULT_COLUMNS), "every_h": 0,
                "edit_previous": False, "posted_at": 0, "next_at": 0, "last_error": "", "format": "", "messages": 0}
    columns = [c for c in _loads(row["columns"], []) if c in COLUMNS] or list(DEFAULT_COLUMNS)
    every = row["every_h"]
    next_at = 0
    if row["enabled"] and every:
        next_at = max(row["posted_at"] + every * 3600, row["last_try_at"] + RETRY_S if row["last_error"] else 0)
    return {"channel_id": channel_id, "enabled": bool(row["enabled"]), "categories": _loads(row["categories"], []),
            "columns": columns, "every_h": every, "edit_previous": bool(row["edit_previous"]), "posted_at": row["posted_at"],
            "next_at": next_at, "last_error": row["last_error"], "format": row["format"],
            "messages": len(_loads(row["message_ids"], []))}


def save(db: sqlite3.Connection, ws: int, channel_id: int, body: Dict[str, Any]) -> Dict[str, Any]:
    columns = clean_columns(body.get("columns"))
    categories = clean_categories(db, ws, body.get("categories") or [])
    every = body.get("every_h")
    if every not in SCHEDULES or isinstance(every, bool):
        raise DLError("fleet_table.invalid")
    now = int(time.time())
    db.execute(
        "INSERT INTO channel_fleet_tables (workspace_id, channel_id, enabled, categories, columns, every_h, edit_previous, updated_at) "
        "VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(channel_id) DO UPDATE SET enabled=excluded.enabled, categories=excluded.categories, "
        "columns=excluded.columns, every_h=excluded.every_h, edit_previous=excluded.edit_previous, updated_at=excluded.updated_at",
        (ws, channel_id, 1 if body.get("enabled") else 0, json.dumps(categories), json.dumps(columns), every,
         1 if body.get("edit_previous") else 0, now))
    return settings_of(db, ws, channel_id)


# ---- the table -----------------------------------------------------------------------------------

def _flag(code: str) -> str:
    return "".join(chr(0x1F1A5 + ord(ch)) for ch in code)


def location(country: Optional[str], city: Optional[str]) -> str:
    code = (country or "").strip().upper()
    parts = []
    if re.fullmatch(r"[A-Z]{2}", code):
        parts.append("%s %s" % (_flag(code), COUNTRIES.get(code, code)))
    if city and city.strip():
        parts.append(city.strip()[:40])
    return " · ".join(parts) or "-"


def _cell(col: str, row: sqlite3.Row, ctx: Dict[str, Any]) -> str:
    """One allowlisted value of one server; every branch names the field it reads."""
    if col == "name":
        return (row["alias"] or row["name"] or "-")[:64]
    if col == "ipv4":
        ip = row["public_ip"] or ""
        return ip if ip and ":" not in ip and re.fullmatch(r"[0-9.]{7,15}", ip) else "-"
    if col == "ports":
        try:
            ports = clean_ports(row["ports"] or "")
        except DLError:
            return "-"
        return ports.replace(",", ", ") or "-"
    if col == "note":
        note = " ".join((row["note"] or "").split())[:200]
        # a note that looks like a credential never reaches a channel, even one written straight into the database
        return "-" if not note or note_is_secret(note) else note
    if col == "role":
        return ROLES.get(role_of(row), "-")
    if col == "location":
        return location(row["country"], row["city"])
    if col == "category":
        return ctx["categories"].get(row["category_id"], "بدون دسته")
    if col == "status":
        return STATUS[status_of(row, ctx["now"])]
    if col == "uptime":
        now = ctx["now"]
        return percent(uptime.bars(ctx["db"], ctx["ws"], row, now - 86400, now, 1800)["availability_pct"])
    if col == "issues":
        return digits(ctx["issues"].get(row["id"], 0))
    if col == "agent_version":
        version = row["agent_version"] or ""
        return version if re.fullmatch(r"\d+\.\d+\.\d+", version) else "-"
    if col == "last_report":
        return ago(ctx["now"] - row["last_seen"]) if row["last_seen"] else "-"
    raise DLError("fleet_table.column_unknown")


def build(db: sqlite3.Connection, ws: int, columns: Sequence[str], categories: Sequence[int], now: Optional[int] = None) -> Dict[str, Any]:
    """The table as plain strings: title, time line, totals, column ids and one row per chosen server."""
    now = now or int(time.time())
    columns = clean_columns(list(columns))
    cats = {r["id"]: r["name"] for r in db.execute("SELECT id, name FROM categories WHERE workspace_id=?", (ws,))}
    issues = {r["server_id"]: r["n"] for r in db.execute(
        "SELECT server_id, COUNT(*) n FROM incidents WHERE workspace_id=? AND closed_at IS NULL GROUP BY server_id", (ws,))}
    wanted = set(categories)
    servers = [r for r in db.execute("SELECT * FROM servers WHERE workspace_id=? ORDER BY id", (ws,)).fetchall()
               if not wanted or (r["category_id"] if r["category_id"] in cats else NO_CATEGORY) in wanted]
    servers.sort(key=lambda r: ((r["alias"] or r["name"] or "").lower(), r["id"]))
    ctx = {"db": db, "ws": ws, "now": now, "categories": cats, "issues": issues}
    totals = {"online": 0, "offline": 0, "pending": 0}
    rows = []
    for r in servers:
        totals[status_of(r, now)] += 1
        rows.append([_cell(col, r, ctx) for col in columns])
    ws_row = db.execute("SELECT name FROM workspaces WHERE id=?", (ws,)).fetchone()
    return {"title": "📊 وضعیت ناوگان · %s" % ((ws_row["name"] if ws_row else "") or "DowntimeLess"),
            "stamp": "🕒 %s به وقت تهران" % tehran_stamp(now),
            "totals": {**totals, "total": len(rows)},
            "summary": "🟢 آنلاین %s · 🔴 آفلاین %s · ⚪ در انتظار نصب %s · مجموع %s" % (
                digits(totals["online"]), digits(totals["offline"]), digits(totals["pending"]), digits(len(rows))),
            "columns": columns, "headers": [HEADERS[c] for c in columns], "rows": rows}


def _chunks(rows: List[List[str]], max_rows: int, max_chars: int, overhead: int) -> List[List[List[str]]]:
    out: List[List[List[str]]] = [[]]
    size = overhead
    for row in rows:
        cost = sum(len(v) for v in row) + len(row)
        if out[-1] and (len(out[-1]) >= max_rows or size + cost > max_chars):
            out.append([])
            size = overhead
        out[-1].append(row)
        size += cost
    return out


def _part_title(table: Dict[str, Any], i: int, n: int) -> str:
    return table["title"] if n == 1 else "%s (بخش %s از %s)" % (table["title"], digits(i + 1), digits(n))


def rich_messages(table: Dict[str, Any]) -> List[Dict[str, Any]]:
    """InputRichMessage objects: a heading, the time and totals, then one table block (header row + one row per server)."""
    cols = table["columns"]
    head = [{"text": h, "is_header": True, "align": "center", "valign": "middle"} for h in table["headers"]]
    overhead = len(table["title"]) + len(table["stamp"]) + len(table["summary"]) + sum(len(h) for h in table["headers"]) + 40
    parts = _chunks(table["rows"], RICH_MAX_ROWS, RICH_MAX_CHARS, overhead)
    out = []
    for i, chunk in enumerate(parts):
        cells = [head] + [[{
            "text": {"type": "code", "text": v} if cols[j] in LTR_COLUMNS and v != "-" else v,
            "align": "center" if cols[j] in CENTERED else "right", "valign": "middle"} for j, v in enumerate(row)] for row in chunk]
        out.append({"blocks": [
            {"type": "heading", "size": 3, "text": _part_title(table, i, len(parts))},
            {"type": "paragraph", "text": "%s\n%s" % (table["stamp"], table["summary"])},
            {"type": "table", "cells": cells, "is_bordered": True, "is_striped": True, "is_compact": True},
        ], "is_rtl": True, "skip_entity_detection": True})
    return out


def _width(text: str) -> int:
    w = 0
    for ch in text:
        if unicodedata.category(ch) in ("Mn", "Me", "Cf"):
            continue
        w += 2 if unicodedata.east_asian_width(ch) in ("W", "F") else 1
    return w


def _pad(text: str, width: int, ltr: bool) -> str:
    # an isolate keeps an IP left-to-right inside a right-to-left line; FSI lets a Latin name pick its own direction
    iso = ("\u2066%s\u2069" if ltr else "\u2068%s\u2069") % text
    return iso + " " * (width - _width(text))


def pre_messages(table: Dict[str, Any]) -> List[str]:
    """The fallback: HTML for sendMessage, the table as aligned monospace lines in <pre>, every line right-to-left."""
    cols = table["columns"]
    widths = [max([_width(table["headers"][j])] + [_width(r[j]) for r in table["rows"]]) for j in range(len(cols))]

    def line(values: List[str]) -> str:
        return "\u200f" + " │ ".join(_pad(v, widths[j], cols[j] in LTR_COLUMNS) for j, v in enumerate(values)).rstrip()

    header = line(table["headers"])
    rule = "\u200f" + "─┼─".join("─" * w for w in widths)
    lines = [escape(line(r)) for r in table["rows"]]
    budget = PRE_MAX_CHARS - len(escape(header)) - len(rule) - len(escape(table["title"] + table["stamp"] + table["summary"])) - 80
    chunks: List[List[str]] = [[]]
    used = 0
    for text in lines:
        if chunks[-1] and used + len(text) + 1 > budget:
            chunks.append([])
            used = 0
        chunks[-1].append(text)
        used += len(text) + 1
    out = []
    for i, chunk in enumerate(chunks):
        body = "\n".join([escape(header), rule] + chunk)
        out.append("<b>%s</b>\n%s\n%s\n<pre>%s</pre>" % (escape(_part_title(table, i, len(chunks))), escape(table["stamp"]),
                                                       escape(table["summary"]), body))
    return out


# ---- posting -------------------------------------------------------------------------------------

def _chat(chat_id: str):
    return int(chat_id) if re.fullmatch(r"-?\d+", chat_id) else chat_id


def _deliver(tg, chat, table: Dict[str, Any], old: List[int], edit: bool) -> Tuple[str, List[int], str, bool]:
    """(status ok|partial|error, message ids, format rich|pre, edited). Rich first; the <pre> table only when rich is refused
    before anything went out, so one tick never posts the same table twice."""
    for fmt, parts, send, change in (("rich", rich_messages(table), tg.send_rich, tg.edit_rich),
                                     ("pre", pre_messages(table), tg.send_html, tg.edit_html)):
        if edit and old and len(old) == len(parts) and all(change(chat, mid, part) for mid, part in zip(old, parts)):
            return "ok", old, fmt, True
        ids: List[int] = []
        for part in parts:
            mid = send(chat, part)
            if mid is None:
                break
            ids.append(mid)
        if len(ids) == len(parts):
            return "ok", ids, fmt, False
        if ids:
            return "partial", ids, fmt, False
    return "error", [], "", False


def post(db: sqlite3.Connection, tg, ws: int, channel: sqlite3.Row, via: str, now: Optional[int] = None) -> Dict[str, Any]:
    """Build and send this channel's table now; the result goes to the change log. Never raises for Telegram trouble."""
    now = now or int(time.time())
    conf = settings_of(db, ws, channel["id"])
    if not db.execute("SELECT 1 FROM channel_fleet_tables WHERE channel_id=? AND workspace_id=?", (channel["id"], ws)).fetchone():
        db.execute("INSERT INTO channel_fleet_tables (workspace_id, channel_id, updated_at) VALUES (?,?,?)", (ws, channel["id"], now))
    row = db.execute("SELECT message_ids, last_error FROM channel_fleet_tables WHERE channel_id=? AND workspace_id=?",
                     (channel["id"], ws)).fetchone()
    table = build(db, ws, conf["columns"], conf["categories"], now)
    try:
        status, ids, fmt, edited = _deliver(tg, _chat(channel["chat_id"]), table, _loads(row["message_ids"], []), conf["edit_previous"])
    except Exception:
        log.exception("fleet table post failed")
        status, ids, fmt, edited = "error", [], "", False
    detail = {"channel_id": channel["id"], "channel": channel["name"], "status": status, "messages": len(ids), "format": fmt,
              "edited": edited, "servers": table["totals"]["total"], "via": via}
    if status == "error":
        db.execute("UPDATE channel_fleet_tables SET last_try_at=?, last_error='send_failed' WHERE channel_id=? AND workspace_id=?",
                   (now, channel["id"], ws))
        if via == "manual" or row["last_error"] != "send_failed":  # one line per failure streak, not one per tick
            events.record(db, ws, "telegram_post", "fleet table -> %s: failed" % channel["name"], None, detail, now)
    else:
        db.execute("UPDATE channel_fleet_tables SET message_ids=?, format=?, posted_at=?, last_try_at=?, last_error=? "
                   "WHERE channel_id=? AND workspace_id=?",
                   (json.dumps(ids), fmt, now, now, "" if status == "ok" else "partial", channel["id"], ws))
        events.record(db, ws, "telegram_post", "fleet table -> %s: %s" % (channel["name"], status), None, detail, now)
    return {"status": status, **detail}


def post_due(tg, now: Optional[int] = None) -> int:
    """Post every enabled table whose time has come; a failed one waits RETRY_S. Returns how many were tried."""
    now = now or int(time.time())
    db = connect()
    try:
        due = db.execute(  # ws: probe_queue - the scheduler's own queue; each post then runs inside its workspace
            "SELECT f.workspace_id, f.channel_id FROM channel_fleet_tables f JOIN telegram_channels c ON c.id=f.channel_id "
            "AND c.workspace_id=f.workspace_id WHERE f.enabled=1 AND f.every_h>0 AND c.verified_at IS NOT NULL "
            "AND f.posted_at + f.every_h*3600 <= ? AND f.last_try_at + ? <= ?", (now, RETRY_S, now)).fetchall()
        for ws, cid in due:
            channel = db.execute("SELECT * FROM telegram_channels WHERE id=? AND workspace_id=?", (cid, ws)).fetchone()
            if channel:
                post(db, tg, ws, channel, "schedule", now)
        return len(due)
    finally:
        db.close()


def run(app, stop) -> None:
    while not stop.wait(TICK_S):
        tg = getattr(app.state, "tg", None)
        if tg is None:
            continue
        try:
            post_due(tg)
        except Exception:
            log.error("fleet table scheduling failed")
