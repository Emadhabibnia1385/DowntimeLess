-- Real data-path tests: Iran relays run a test client through every failover-group server and report whether data
-- flowed (and, now and then, how fast). `datapath_on` picks the relays that run the client; off by default.
ALTER TABLE servers ADD COLUMN datapath_on INTEGER NOT NULL DEFAULT 0;

CREATE TABLE datapath_results (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  server_id INTEGER NOT NULL REFERENCES servers(id) ON DELETE CASCADE,  -- the relay that ran the test
  ts INTEGER NOT NULL,
  group_id INTEGER NOT NULL,
  member_id INTEGER NOT NULL,  -- the group server the test went through
  ok INTEGER NOT NULL,
  ttfb_ms REAL,
  mbps REAL,  -- only on speed rounds
  error TEXT
);
CREATE INDEX datapath_results_member ON datapath_results (group_id, member_id, ts);
CREATE INDEX datapath_results_ts ON datapath_results (ts);

-- Where the test configs come from: a subscription URL or one share link, sealed like credentials (vault id = -id).
CREATE TABLE datapath_sources (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  secret BLOB NOT NULL,
  hint TEXT NOT NULL DEFAULT '',
  created_by INTEGER,
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX datapath_sources_ws ON datapath_sources (workspace_id);
