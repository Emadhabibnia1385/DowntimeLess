import logging
import threading
import time

from . import alerts, audit
from .db import connect
from .features.issues import acks
from .features.issues import service as incidents_svc
from .features.overview import probes as probes_svc
from .features.overview import service as overview
from .features.reports import events as changelog
from .features.servers.service import status_of
from .features.settings.router import thresholds
from .telegram import Telegram

log = logging.getLogger("dl.monitor")


def sweep(tg: Telegram) -> None:
    """Every workspace on its own: its thresholds, its fleet, its incidents and its people. Then the shared housekeeping."""
    db = connect()
    try:
        for ws in [r["id"] for r in db.execute("SELECT id FROM workspaces ORDER BY id").fetchall()]:
            try:
                sweep_workspace(db, tg, ws)
            except Exception:
                log.exception("sweep of workspace %d failed", ws)
        cut = int(time.time())
        db.execute("DELETE FROM metrics WHERE ts<?", (cut - 90 * 86400,))  # ws: retention - by age, every workspace alike
        db.execute("DELETE FROM pings WHERE ts<?", (cut - 7 * 86400,))  # ws: retention - by age, every workspace alike
        probes_svc.prune(db, cut)
        changelog.prune(db, cut)
        audit.prune(db, cut)
        db.execute("DELETE FROM sessions WHERE expires_at<?", (cut,))
    finally:
        db.close()


def sweep_workspace(db, tg: Telegram, ws: int) -> None:
    """Tell this workspace's admins once when a server goes quiet and once when it comes back, then its incidents."""
    th = thresholds(db, ws)
    try:
        found = overview.issues(db, ws)
    except Exception:
        log.exception("issues failed")
        found = None
    quiet = acks.quiet_keys(db, ws, found or [], int(time.time()))
    for s in db.execute("SELECT * FROM servers WHERE workspace_id=? AND last_seen IS NOT NULL", (ws,)).fetchall():
        st, label = status_of(s), s["alias"] or s["name"]
        if not th["on_offline"]:
            continue
        hushed = "server:%d:offline" % s["id"] in quiet
        if st == "offline" and not s["offline_notified"] and not hushed:
            db.execute("UPDATE servers SET offline_notified=1 WHERE id=? AND workspace_id=?", (s["id"], ws))
            alerts.notify(tg, ws, "offline", "🔴 <b>%s</b> گزارش نمی‌دهد (آخرین گزارش %d ثانیه پیش)." % (label, time.time() - s["last_seen"]))
        elif st == "online" and s["offline_notified"]:
            db.execute("UPDATE servers SET offline_notified=0 WHERE id=? AND workspace_id=?", (s["id"], ws))
            if not hushed:
                alerts.notify(tg, ws, "offline", "🟢 <b>%s</b> دوباره آنلاین شد." % label)
    try:
        now = int(time.time())
        events = [] if found is None else acks.screen(db, ws, found, incidents_svc.record(db, ws, now, found), now)
    except Exception:
        log.exception("issue history failed")
        events = []
    try:
        alerts.dispatch(db, tg, ws, events, int(time.time()))
    except Exception:
        log.exception("alert dispatch failed")


def run_forever(tg: Telegram, stop: threading.Event) -> None:
    while not stop.wait(15):
        try:
            sweep(tg)
        except Exception:
            log.exception("sweep failed")
