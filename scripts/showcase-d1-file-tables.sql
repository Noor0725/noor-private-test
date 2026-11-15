-- Showcase D1 file and backup tables. Apply manually to database noor-private-test.
-- Idempotent: CREATE TABLE IF NOT EXISTS only. No DROP, ALTER, UPDATE, or DELETE.
-- Does not touch noor_workspaces or noor_operations. The live connect-text row
-- (owner_id = 'github:298165262') stays as it is.
-- Do not run `drizzle-kit migrate`. drizzle/meta/_journal.json tags 0002 as
-- 0002_status_tables, which conflicts with drizzle/0002_connect_text.sql.
-- Definitions match drizzle/0000_pretty_punisher.sql and drizzle/0001_purple_magdalene.sql.

CREATE TABLE IF NOT EXISTS noor_files (
  owner_id text NOT NULL,
  file_id text NOT NULL,
  object_key text NOT NULL,
  name text NOT NULL,
  mime text NOT NULL,
  size integer NOT NULL,
  sha256 text NOT NULL,
  content text,
  status text DEFAULT 'pending' NOT NULL,
  created_at text NOT NULL,
  PRIMARY KEY(owner_id, file_id)
);

CREATE TABLE IF NOT EXISTS noor_backup_receipts (
  owner_id text NOT NULL,
  receipt_id text NOT NULL,
  revision integer NOT NULL,
  expires_at integer NOT NULL,
  consumed integer DEFAULT 0 NOT NULL,
  PRIMARY KEY(owner_id, receipt_id)
);

CREATE TABLE IF NOT EXISTS noor_restore_history (
  owner_id text NOT NULL,
  operation_id text NOT NULL,
  revision integer NOT NULL,
  data text NOT NULL,
  created_at text NOT NULL,
  PRIMARY KEY(owner_id, operation_id)
);

CREATE TABLE IF NOT EXISTS noor_upload_parts (
  owner_id text NOT NULL,
  upload_id text NOT NULL,
  part_number integer NOT NULL,
  size integer NOT NULL,
  sha256 text NOT NULL,
  etag text,
  status text NOT NULL,
  lock_id text,
  lock_until integer DEFAULT 0 NOT NULL,
  PRIMARY KEY(owner_id, upload_id, part_number)
);

CREATE TABLE IF NOT EXISTS noor_uploads (
  owner_id text NOT NULL,
  upload_id text NOT NULL,
  object_key text NOT NULL,
  name text NOT NULL,
  mime text NOT NULL,
  size integer NOT NULL,
  parts integer NOT NULL,
  r2_id text,
  status text NOT NULL,
  lock_id text,
  lock_until integer DEFAULT 0 NOT NULL,
  created_at text NOT NULL,
  PRIMARY KEY(owner_id, upload_id)
);
