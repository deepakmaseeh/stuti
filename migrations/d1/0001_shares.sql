-- Local-only D1 schema for optional short-link sharing.
-- Do NOT run against production without explicit approval.
-- Do NOT use `wrangler d1 create` from agents — that creates a remote database.

CREATE TABLE IF NOT EXISTS shares (
  id TEXT PRIMARY KEY NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  payload TEXT NOT NULL,
  schema_version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  revoked INTEGER NOT NULL DEFAULT 0,
  bytes INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_shares_expires ON shares (expires_at);
CREATE INDEX IF NOT EXISTS idx_shares_token ON shares (token_hash);
