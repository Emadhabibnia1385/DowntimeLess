"""Migration 024: the traffic, SSL and PasarGuard panel sections lose their tables and rows; everything else stays."""
import sqlite3

import pytest

from app.db import migrate
from test_migration_workspaces import migrate_before_024

GONE = ("link_traffic", "link_prev", "node_usage", "domains")


def _tables(db):
    return {r[0] for r in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}


@pytest.fixture
def at_023(tmp_path):
    db = sqlite3.connect(tmp_path / "downtimeless.db", isolation_level=None)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys=ON")
    migrate_before_024(db)
    db.execute("INSERT INTO servers (id, name, role, permission, created_at, workspace_id) VALUES (5, 'de-1', 'exit', 'full', 1, 1)")
    db.execute("INSERT INTO servers (id, name, role, permission, created_at, workspace_id) VALUES (6, 'ir-1', 'relay', 'full', 1, 1)")
    db.execute("INSERT INTO metrics (server_id, ts, cpu, rx_delta, tx_delta) VALUES (5, 100, 12.5, 10, 20)")
    db.execute("INSERT INTO domains (workspace_id, host, port, created_at) VALUES (1, 'a.example.com', 443, 1)")
    db.execute("INSERT INTO link_traffic (server_id, peer_ip, hour, in_bytes, out_bytes) VALUES (6, '198.51.100.1', 3600, 1, 2)")
    db.execute("INSERT INTO link_prev (server_id, peer_ip, in_bytes, out_bytes) VALUES (6, '198.51.100.1', 1, 2)")
    db.execute("INSERT INTO node_usage (workspace_id, server_id, node_id, hour, users, bytes) VALUES (1, 5, 1, 3600, 3, 4)")
    for kind, name in (("container", "box"), ("node", "n1"), ("inbound", "tag")):
        db.execute("INSERT INTO check_ignores (workspace_id, server_id, kind, name, created_at) VALUES (1, 5, ?, ?, 1)", (kind, name))
    for kind, args in (("ping", "{}"), ("cert_renew", '{"name": "a"}'), ("cert_delete", '{"name": "b"}')):
        db.execute("INSERT INTO jobs (server_id, kind, args, status, created_at) VALUES (5, ?, ?, 'ok', 1)", (kind, args))
    events = (("acct_toggled", "de-1: counting off"), ("job_created", "de-1: cert_renew"), ("job_created", "de-1: ping"),
              ("job_done", "cert_delete: ok"), ("job_done", "ping: ok"), ("issue_opened", "de-1: ssl_expiry"),
              ("issue_closed", "de-1: node_down:7"), ("issue_opened", "de-1: reseller_quota:r1"), ("issue_opened", "de-1: disk"))
    for kind, title in events:
        db.execute("INSERT INTO events (ts, server_id, kind, title, workspace_id) VALUES (1, 5, ?, ?, 1)", (kind, title))
    for key, code in (("ssl:s5:a", "ssl_expiry"), ("server:5:node_down:n1", "node_down:n1"), ("server:5:panel_errors", "panel_errors"),
                      ("server:5:disk", "disk"), ("server:5:cpu", "cpu")):
        db.execute("INSERT INTO incidents (key, code, server_id, server_name, severity, title, opened_at, workspace_id) "
                   "VALUES (?, ?, 5, 'de-1', 'warning', 't', 1, 1)", (key, code))
    for table, col in (("issue_acks", None), ("flapping", "since"), ("alert_state", "level")):
        for key in ("ssl:d3", "server:5:reseller_quota:r1", "server:5:disk"):
            if table == "issue_acks":
                db.execute("INSERT INTO issue_acks (workspace_id, key, mode, severity, created_at) VALUES (1, ?, 'always', 'warning', 1)", (key,))
            else:
                db.execute("INSERT INTO %s (workspace_id, key, %s) VALUES (1, ?, ?)" % (table, col), (key, 1 if col == "since" else "ok"))
    for rule in ("ssl", "node_silent", "panel_errors", "cpu", "disk"):
        db.execute("INSERT INTO rule_routes (workspace_id, rule, route) VALUES (1, ?, 'admins')", (rule,))
    for key in ("ssl_warn_days", "node_down_min", "reseller_hours", "on_ssl", "on_node_down", "on_panel_errors", "cpu_warn", "on_cpu"):
        db.execute("INSERT INTO settings (workspace_id, key, value) VALUES (1, ?, '5')", (key,))
    yield db
    db.close()


def _col(db, sql):
    return sorted(r[0] for r in db.execute(sql))


def test_024_drops_the_four_tables_and_keeps_servers_and_metrics(at_023):
    db = at_023
    assert set(GONE) <= _tables(db)
    migrate(db)
    assert "024_remove_traffic_ssl_panel.sql" in [r[0] for r in db.execute("SELECT name FROM schema_migrations")]
    assert not set(GONE) & _tables(db)
    assert _col(db, "SELECT name FROM servers") == ["de-1", "ir-1"]
    assert db.execute("SELECT COUNT(*) FROM metrics").fetchone()[0] == 1
    assert list(db.execute("PRAGMA foreign_key_check")) == []
    assert db.execute("PRAGMA integrity_check").fetchone()[0] == "ok"


def test_024_removes_only_the_rows_of_the_removed_features(at_023):
    db = at_023
    migrate(db)
    assert _col(db, "SELECT kind || ':' || name FROM check_ignores") == ["container:box"]
    assert _col(db, "SELECT kind FROM jobs") == ["ping"]
    assert _col(db, "SELECT kind || ' ' || title FROM events") == [
        "issue_opened de-1: disk", "job_created de-1: ping", "job_done ping: ok"]
    assert _col(db, "SELECT key FROM incidents") == ["server:5:cpu", "server:5:disk"]
    for table in ("issue_acks", "flapping", "alert_state"):
        assert _col(db, "SELECT key FROM %s" % table) == ["server:5:disk"], table
    assert _col(db, "SELECT rule FROM rule_routes") == ["cpu", "disk"]
    assert _col(db, "SELECT key FROM settings") == ["cpu_warn", "on_cpu"]


def test_024_runs_once_and_a_second_pass_changes_nothing(at_023):
    db = at_023
    migrate(db)
    snap = {t: _col(db, "SELECT * FROM %s" % t) for t in ("servers", "jobs", "events", "incidents", "settings", "rule_routes")}
    migrate(db)
    assert {t: _col(db, "SELECT * FROM %s" % t) for t in snap} == snap
