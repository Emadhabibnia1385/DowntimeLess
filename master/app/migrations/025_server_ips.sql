-- Extra public addresses of a server (a foreign server often answers on several), declared by an admin so the BGP page can
-- map DNAT targets, tunnel peers and Cloudflare records back to the one server they belong to.
CREATE TABLE server_ips (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  server_id INTEGER NOT NULL REFERENCES servers(id) ON DELETE CASCADE,
  ip TEXT NOT NULL,
  label TEXT NOT NULL DEFAULT '',
  created INTEGER NOT NULL,
  UNIQUE (workspace_id, ip)
);
CREATE INDEX server_ips_server ON server_ips (server_id);
