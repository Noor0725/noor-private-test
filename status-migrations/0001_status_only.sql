-- Apply only to a separate STATUS_DB, never to the customer DB.
CREATE TABLE noor_status_events (
 owner_id TEXT NOT NULL, source_id TEXT NOT NULL, event_id TEXT NOT NULL,
 task_id TEXT NOT NULL, body_hash TEXT NOT NULL, sequence INTEGER NOT NULL,
 observed_at TEXT NOT NULL, received_at TEXT NOT NULL, status TEXT NOT NULL,
 evidence_code TEXT NOT NULL, disposition TEXT NOT NULL,
 PRIMARY KEY(owner_id,source_id,event_id),
 UNIQUE(owner_id,source_id,task_id,sequence)
);
CREATE TABLE noor_status_heads (
 owner_id TEXT NOT NULL, source_id TEXT NOT NULL, task_id TEXT NOT NULL,
 event_id TEXT NOT NULL, sequence INTEGER NOT NULL, observed_at TEXT NOT NULL,
 received_at TEXT NOT NULL, status TEXT NOT NULL, evidence_code TEXT NOT NULL,
 PRIMARY KEY(owner_id,source_id,task_id)
);
