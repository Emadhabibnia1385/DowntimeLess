-- The Cloudflare account whose records the BGP page follows (one per workspace) and a snapshot of its A, AAAA and CNAME
-- records, refreshed in the background, so every role can see which relay sits behind which domain without the token.
CREATE TABLE dns_source (
  workspace_id INTEGER PRIMARY KEY REFERENCES workspaces(id) ON DELETE CASCADE,
  credential_id INTEGER NOT NULL REFERENCES credentials(id) ON DELETE CASCADE,
  synced_at INTEGER NOT NULL DEFAULT 0,
  error TEXT NOT NULL DEFAULT '',
  zones INTEGER NOT NULL DEFAULT 0,
  failed_zones INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE dns_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  credential_id INTEGER NOT NULL REFERENCES credentials(id) ON DELETE CASCADE,
  zone_id TEXT NOT NULL,
  zone TEXT NOT NULL,
  record_id TEXT NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  content TEXT NOT NULL,
  proxied INTEGER NOT NULL DEFAULT 0,
  ttl INTEGER NOT NULL DEFAULT 1,
  UNIQUE (workspace_id, record_id)
);
CREATE INDEX dns_records_name ON dns_records (workspace_id, name);
