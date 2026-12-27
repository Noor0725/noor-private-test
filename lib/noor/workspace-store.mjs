import { emptyPersonalWorkspace } from '../../public/js/personal-workspace.js';
import { strictPersonal } from '../../public/js/personal-schema.js';

export const OPERATION_UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;

export async function readWorkspace(db, owner, validate = strictPersonal) {
  const row = await db
    .prepare('SELECT revision,data FROM noor_workspaces WHERE owner_id=?')
    .bind(owner)
    .first();
  if (!row) return { revision: 0, data: emptyPersonalWorkspace() };
  return { revision: row.revision, data: validate(JSON.parse(row.data)) };
}

export function operationReceipt(db, owner, id) {
  return db
    .prepare(
      'SELECT revision,request_hash,result,created_at FROM noor_operations WHERE owner_id=? AND operation_id=?'
    )
    .bind(owner, id)
    .first();
}

// On an ambiguous commit, reconcile by owner and operation before deciding
// whether the caller must retry. Never replay a different payload.
export async function commitWorkspace(
  db,
  { owner, revision, operationId, requestHash, serialized, result, restore, extraStatements }
) {
  const at = new Date().toISOString();
  const guard = 'EXISTS(SELECT 1 FROM noor_workspaces WHERE owner_id=? AND revision=? AND last_operation=?)';
  const guardArgs = [owner, revision + 1, operationId];
  const batch = [
    db
      .prepare('INSERT OR IGNORE INTO noor_workspaces(owner_id,revision,data,updated_at) VALUES(?,0,?,?)')
      .bind(owner, JSON.stringify(emptyPersonalWorkspace()), at),
    db
      .prepare(
        'UPDATE noor_workspaces SET data=?,revision=revision+1,last_operation=?,updated_at=? WHERE owner_id=? AND revision=?'
      )
      .bind(serialized, operationId, at, owner, revision),
    db
      .prepare(
        `INSERT INTO noor_operations(owner_id,operation_id,request_hash,revision,result,created_at) SELECT ?,?,?,?,?,? WHERE ${guard}`
      )
      .bind(owner, operationId, requestHash, revision + 1, JSON.stringify(result ?? {}), at, ...guardArgs),
  ];
  if (extraStatements) batch.push(...extraStatements(guard,guardArgs));
  if (restore) {
    batch.push(
      db
        .prepare(
          `INSERT INTO noor_restore_history(owner_id,operation_id,revision,data,created_at) SELECT ?,?,?,?,? WHERE ${guard}`
        )
        .bind(owner, operationId, revision, JSON.stringify(restore.previous), at, ...guardArgs),
      db
        .prepare(`UPDATE noor_backup_receipts SET consumed=1 WHERE owner_id=? AND receipt_id=? AND ${guard}`)
        .bind(owner, restore.receiptId, ...guardArgs)
    );
  }
  let status = 'conflict';
  try {
    const rows = await db.batch(batch);
    if (rows[1]?.meta?.changes === 1 && rows[2]?.meta?.changes === 1) return { status: 'committed' };
  } catch {
    status = 'unavailable';
  }
  const saved = await operationReceipt(db, owner, operationId);
  if (saved?.request_hash === requestHash) return { status: 'replayed', result: JSON.parse(saved.result) };
  return { status, mismatched: Boolean(saved) };
}
