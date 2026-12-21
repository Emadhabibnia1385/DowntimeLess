-- What the owner writes about a server for the channel table: its tunnel/location ports ("19444,19447") and a short note.
ALTER TABLE servers ADD COLUMN ports TEXT NOT NULL DEFAULT '';
ALTER TABLE servers ADD COLUMN note TEXT NOT NULL DEFAULT '';

-- A fleet table a channel can receive: one row per server, only allowlisted columns (ids, never values), posted on a schedule
-- or on demand. message_ids keeps the last posted messages so the next table can edit them instead of posting again.
CREATE TABLE channel_fleet_tables (
  channel_id INTEGER PRIMARY KEY REFERENCES telegram_channels(id) ON DELETE CASCADE,
  workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  enabled INTEGER NOT NULL DEFAULT 0,
  categories TEXT NOT NULL DEFAULT '[]',
  columns TEXT NOT NULL DEFAULT '["name","ipv4","ports","role","location","status"]',
  every_h INTEGER NOT NULL DEFAULT 0 CHECK (every_h IN (0, 1, 6, 12, 24)),
  edit_previous INTEGER NOT NULL DEFAULT 0,
  message_ids TEXT NOT NULL DEFAULT '[]',
  format TEXT NOT NULL DEFAULT '',
  posted_at INTEGER NOT NULL DEFAULT 0,
  last_try_at INTEGER NOT NULL DEFAULT 0,
  last_error TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL
);
CREATE INDEX channel_fleet_tables_ws ON channel_fleet_tables (workspace_id);
