-- Operational migration, separate from noor_files. Binary bytes live only in NOOR_PPT_ASSETS.
-- Use this migration with NOOR_DB. This file never grants access or seeds any material.
CREATE TABLE IF NOT EXISTS noor_ppt_assets (
  asset_id TEXT NOT NULL,
  version_id TEXT NOT NULL,
  digest TEXT NOT NULL CHECK(length(digest)=64),
  topic TEXT NOT NULL,
  label TEXT NOT NULL,
  usage_note TEXT NOT NULL,
  terms TEXT NOT NULL,
  manifest TEXT NOT NULL CHECK(json_valid(manifest)),
  rights TEXT NOT NULL CHECK(rights IN ('original','team-license')),
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','retained','withdrawn')),
  valid_until INTEGER,
  published_at INTEGER NOT NULL,
  PRIMARY KEY(asset_id,version_id),
  UNIQUE(asset_id,version_id,digest)
);
CREATE INDEX IF NOT EXISTS noor_ppt_by_topic ON noor_ppt_assets(status,topic,published_at DESC,asset_id);
CREATE INDEX IF NOT EXISTS noor_ppt_recent ON noor_ppt_assets(status,published_at DESC,asset_id);
-- Existing picks survive a new edition. Withdrawing or expiring the licence always blocks use.
CREATE UNIQUE INDEX IF NOT EXISTS noor_ppt_current ON noor_ppt_assets(asset_id) WHERE status='active';
CREATE TRIGGER IF NOT EXISTS noor_ppt_fixed_edition
BEFORE UPDATE OF asset_id,version_id,digest,topic,label,usage_note,manifest,rights,valid_until,published_at
ON noor_ppt_assets
BEGIN SELECT RAISE(ABORT, 'publish a new version instead'); END;

CREATE TABLE IF NOT EXISTS noor_ppt_choices (
  owner_id TEXT NOT NULL,
  project_id TEXT NOT NULL,
  round_number INTEGER NOT NULL CHECK(round_number>0),
  operation_id TEXT NOT NULL,
  rank INTEGER NOT NULL CHECK(rank BETWEEN 0 AND 11),
  asset_id TEXT NOT NULL,
  version_id TEXT NOT NULL,
  digest TEXT NOT NULL,
  PRIMARY KEY(owner_id,project_id,round_number,operation_id,rank),
  UNIQUE(owner_id,operation_id,asset_id),
  FOREIGN KEY(asset_id,version_id,digest) REFERENCES noor_ppt_assets(asset_id,version_id,digest)
);
