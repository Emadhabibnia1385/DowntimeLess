-- The AI operator: chat (panel and Telegram), scheduled checks, proposed actions with approval or an owner-set auto allowlist.

-- 0 = the agent never sees or touches this server (a hypervisor host, a machine of someone else)
ALTER TABLE servers ADD COLUMN agent_managed INTEGER NOT NULL DEFAULT 1;

-- one row per workspace; the model key itself stays in `credentials`, sealed
CREATE TABLE ai_settings (
  workspace_id INTEGER PRIMARY KEY REFERENCES workspaces(id) ON DELETE CASCADE,
  credential_id INTEGER REFERENCES credentials(id) ON DELETE SET NULL,
  schedule_on INTEGER NOT NULL DEFAULT 0,
  interval_s INTEGER NOT NULL DEFAULT 3600,
  checklist TEXT NOT NULL DEFAULT '[]',
  auto_apply INTEGER NOT NULL DEFAULT 0,
  auto_kinds TEXT NOT NULL DEFAULT '[]',
  telegram_report INTEGER NOT NULL DEFAULT 1,
  updated_by INTEGER,
  updated INTEGER NOT NULL DEFAULT 0,
  next_run INTEGER NOT NULL DEFAULT 0
);

-- a chat (web or Telegram) or one scheduled check; `status` is running while the model works on it
CREATE TABLE ai_conversations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id INTEGER,
  source TEXT NOT NULL CHECK (source IN ('web','telegram','schedule')),
  title TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'idle' CHECK (status IN ('idle','running','failed')),
  report TEXT NOT NULL DEFAULT '',
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL
);
CREATE INDEX ai_conversations_ws ON ai_conversations (workspace_id, updated);

-- what was said and done; `role` progress/tool are shown to the person, only user/assistant text goes back to the model
CREATE TABLE ai_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  conversation_id INTEGER NOT NULL REFERENCES ai_conversations(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user','assistant','tool','progress','error')),
  content TEXT NOT NULL,
  ts INTEGER NOT NULL
);
CREATE INDEX ai_messages_conv ON ai_messages (conversation_id, id);

-- a change the model proposed: it runs only after a person approves it, or at once when its kind is in the owner's auto list
CREATE TABLE ai_actions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  conversation_id INTEGER REFERENCES ai_conversations(id) ON DELETE SET NULL,
  server_id INTEGER,
  kind TEXT NOT NULL,
  args TEXT NOT NULL DEFAULT '{}',
  reason TEXT NOT NULL DEFAULT '',
  rollback TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','queued','done','failed','rejected','expired','refused')),
  auto INTEGER NOT NULL DEFAULT 0,
  job_id INTEGER,
  result TEXT NOT NULL DEFAULT '',
  created INTEGER NOT NULL,
  expires INTEGER NOT NULL,
  decided_by INTEGER,
  decided_at INTEGER
);
CREATE INDEX ai_actions_ws ON ai_actions (workspace_id, status);

-- Telegram chats that are talking to the agent right now (private chats only)
CREATE TABLE ai_telegram_chats (
  tg_id INTEGER PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL,
  conversation_id INTEGER NOT NULL REFERENCES ai_conversations(id) ON DELETE CASCADE,
  until INTEGER NOT NULL
);
