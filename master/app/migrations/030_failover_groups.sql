-- DNS failover groups: one Cloudflare record served by a main server and up to three ordered backups.
-- The group changes only the record it enrolled (its id is kept in `record_id`), and only its A/AAAA content,
-- and only to an address of one of its own servers.
CREATE TABLE failover_groups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  owner_id INTEGER NOT NULL,
  credential_id INTEGER NOT NULL REFERENCES credentials(id) ON DELETE RESTRICT,
  zone_id TEXT NOT NULL,
  name TEXT NOT NULL,
  record_type TEXT NOT NULL CHECK (record_type IN ('A','AAAA')),
  record_id TEXT NOT NULL,
  port INTEGER NOT NULL DEFAULT 443,
  down_after_s INTEGER NOT NULL DEFAULT 120,
  back_after_s INTEGER NOT NULL DEFAULT 300,
  switch_back INTEGER NOT NULL DEFAULT 1,
  enabled INTEGER NOT NULL DEFAULT 1,
  state TEXT NOT NULL DEFAULT '{}',
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL DEFAULT 0,
  UNIQUE (workspace_id, record_id)
);
CREATE INDEX failover_groups_ws ON failover_groups (workspace_id, enabled);

-- position 0 is the main server, 1..3 the backups in the order they are tried
CREATE TABLE failover_group_servers (
  workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  group_id INTEGER NOT NULL REFERENCES failover_groups(id) ON DELETE CASCADE,
  server_id INTEGER NOT NULL REFERENCES servers(id) ON DELETE RESTRICT,
  position INTEGER NOT NULL CHECK (position BETWEEN 0 AND 3),
  PRIMARY KEY (group_id, position),
  UNIQUE (group_id, server_id)
);
CREATE INDEX failover_group_servers_ws ON failover_group_servers (workspace_id, server_id);
