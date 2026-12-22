-- SSH from the panel to its servers: one key pair per workspace, installed through the agent, used only by the assistant.
CREATE TABLE ssh_keys (
  workspace_id INTEGER PRIMARY KEY REFERENCES workspaces(id) ON DELETE CASCADE,
  public_key TEXT NOT NULL,
  secret BLOB NOT NULL,           -- the private key, sealed by the vault, never sent anywhere
  created INTEGER NOT NULL
);
-- '' none | wanted (waits for the agent) | installing | testing | ok | failed | removing
ALTER TABLE servers ADD COLUMN ssh_state TEXT NOT NULL DEFAULT '';
ALTER TABLE servers ADD COLUMN ssh_port INTEGER;
ALTER TABLE servers ADD COLUMN ssh_host_keys TEXT NOT NULL DEFAULT '[]';  -- pinned, as the agent read them on the server itself
ALTER TABLE servers ADD COLUMN ssh_via INTEGER;                           -- the server to jump through, when a direct connection fails
ALTER TABLE servers ADD COLUMN ssh_error TEXT NOT NULL DEFAULT '';
ALTER TABLE servers ADD COLUMN ssh_checked INTEGER NOT NULL DEFAULT 0;

-- ask: every change waits for a click | order: what the owner orders in a chat runs | auto: scheduled checks may fix too
ALTER TABLE ai_settings ADD COLUMN mode TEXT NOT NULL DEFAULT 'order';
-- set by the stop button; the turn ends before its next step
ALTER TABLE ai_conversations ADD COLUMN stop INTEGER NOT NULL DEFAULT 0;
