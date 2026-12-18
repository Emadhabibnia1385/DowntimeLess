-- Incident agent: encrypted third-party credentials, owner-approved rules (many DNS rules per server) and the approvals they ask for.

-- model keys and Cloudflare tokens; `secret` is Fernet ciphertext bound to (workspace, id), `hint` its last four characters
CREATE TABLE credentials (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('openai','anthropic','gemini','cloudflare')),
  label TEXT NOT NULL,
  model TEXT NOT NULL DEFAULT '',
  secret BLOB NOT NULL,
  hint TEXT NOT NULL DEFAULT '',
  created_by INTEGER NOT NULL,
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL,
  checked INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT '',
  UNIQUE (workspace_id, label)
);

-- 'recovery': one policy per server (service restart, notifications, model analysis)
-- 'dns': one Cloudflare record per rule, as many rules per server as the owner enrolls
CREATE TABLE automation_rules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  server_id INTEGER NOT NULL REFERENCES servers(id) ON DELETE RESTRICT,
  kind TEXT NOT NULL CHECK (kind IN ('recovery','dns')),
  owner_id INTEGER NOT NULL,
  credential_id INTEGER REFERENCES credentials(id) ON DELETE RESTRICT,
  ai_id INTEGER REFERENCES credentials(id) ON DELETE RESTRICT,
  config TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT '{}',
  enabled INTEGER NOT NULL DEFAULT 1,
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX automation_one_recovery ON automation_rules (server_id) WHERE kind = 'recovery';
CREATE INDEX automation_rules_ws ON automation_rules (workspace_id, server_id);

-- a restart that waits for a person: what exactly will run, who may decide, until when
CREATE TABLE approvals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  server_id INTEGER NOT NULL REFERENCES servers(id) ON DELETE CASCADE,
  rule_id INTEGER NOT NULL REFERENCES automation_rules(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  args TEXT NOT NULL DEFAULT '{}',
  reason TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','expired','failed','cancelled')),
  created INTEGER NOT NULL,
  expires INTEGER NOT NULL,
  decided_by INTEGER,
  decided_at INTEGER,
  job_id INTEGER
);
CREATE INDEX approvals_ws ON approvals (workspace_id, status);

-- what the agent saw, decided and did, newest last by id; no secret ever goes in `detail`. No foreign key on the server:
-- the history of a removed server stays readable.
CREATE TABLE automation_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  server_id INTEGER,
  rule_id INTEGER,
  ts INTEGER NOT NULL,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX automation_log_ws ON automation_log (workspace_id, ts);
CREATE INDEX automation_log_server ON automation_log (server_id, ts);
