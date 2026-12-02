-- Each database creates its own signing key. It never appears in workspace state.
CREATE TABLE IF NOT EXISTS noor_letter_signer (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  secret BLOB NOT NULL CHECK (length(secret) = 32)
);
INSERT OR IGNORE INTO noor_letter_signer (id, secret) VALUES (1, randomblob(32));
