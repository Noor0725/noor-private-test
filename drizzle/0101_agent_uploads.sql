-- NOOR agent uploads: one row per accepted upload, one row per attempt (success or failure).
-- Apply this file only: wrangler d1 execute NOOR_DB --config wrangler.showcase.jsonc --remote --file drizzle/0101_agent_uploads.sql
CREATE TABLE IF NOT EXISTS agent_uploads (
  id              TEXT PRIMARY KEY,                 -- upl_<uuid>
  agent           TEXT NOT NULL CHECK (agent IN ('antigravity','codex','grok-bot')),
  target          TEXT NOT NULL CHECK (target IN ('handoff','artifact','library')),
  project_id      TEXT,                             -- required for artifact; optional otherwise
  title           TEXT NOT NULL,
  summary         TEXT NOT NULL DEFAULT '',
  content_kind    TEXT NOT NULL CHECK (content_kind IN ('text','file')),
  text_content    TEXT,                             -- set when content_kind = 'text'
  r2_key          TEXT,                             -- set when content_kind = 'file'
  file_name       TEXT,
  file_mime       TEXT,
  size_bytes      INTEGER NOT NULL,
  sha256          TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  created_at      TEXT NOT NULL,                    -- ISO-8601 UTC
  UNIQUE (agent, idempotency_key)
);
CREATE INDEX IF NOT EXISTS agent_uploads_by_target ON agent_uploads (target, created_at DESC);

CREATE TABLE IF NOT EXISTS agent_activity (
  id          TEXT PRIMARY KEY,                     -- act_<uuid>
  agent       TEXT NOT NULL,                        -- claimed path agent, even when auth fails
  target      TEXT,
  outcome     TEXT NOT NULL CHECK (outcome IN ('saved','duplicate','rejected','unauthorized','error')),
  upload_id   TEXT,                                 -- agent_uploads.id when saved/duplicate
  title       TEXT,
  detail      TEXT NOT NULL DEFAULT '',             -- short reason, never secrets or content
  created_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS agent_activity_recent ON agent_activity (created_at DESC);
