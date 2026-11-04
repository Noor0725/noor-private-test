
CREATE TABLE IF NOT EXISTS noor_connect_oauth (
 state_hash TEXT PRIMARY KEY, verifier TEXT NOT NULL,
 expires_at INTEGER NOT NULL, consumed_at INTEGER
);
CREATE INDEX IF NOT EXISTS noor_connect_oauth_expiry ON noor_connect_oauth(expires_at);
CREATE TABLE IF NOT EXISTS noor_connect_sessions (
 session_hash TEXT PRIMARY KEY, owner_id TEXT NOT NULL,
 expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS noor_connect_sessions_expiry ON noor_connect_sessions(expires_at);


CREATE TABLE IF NOT EXISTS noor_workspaces (
  owner_id TEXT PRIMARY KEY NOT NULL,
  revision INTEGER NOT NULL DEFAULT 0,
  data TEXT NOT NULL,
  last_operation TEXT,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS noor_operations (
  owner_id TEXT NOT NULL,
  operation_id TEXT NOT NULL,
  request_hash TEXT NOT NULL,
  revision INTEGER NOT NULL,
  result TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (owner_id, operation_id)
);
