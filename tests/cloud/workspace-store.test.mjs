import test from 'node:test';
import assert from 'node:assert/strict';
import { machineCommand } from '../../lib/noor/service.mjs';
import { setup, id } from '../upload/harness.mjs';

const preferences = () => ({
  operationId: id(),
  expectedRevision: 0,
  action: 'preferences',
  args: { density: 'compact' },
});
test('ambiguous D1 commit is reconciled with the owner receipt and no second revision', async (t) => {
  const { env, sql } = setup();
  t.after(() => sql.close());
  const batch = env.DB.batch;
  env.DB.batch = async (items) => {
    await batch(items);
    throw Error('after commit');
  };
  const body = preferences();
  const first = await machineCommand(env, 'owner-a', body);
  assert.equal(first.status, 200);
  assert.equal((await first.json()).replayed, true);
  env.DB.batch = batch;
  const other = await machineCommand(env, 'owner-b', body);
  assert.equal((await other.json()).replayed, false);
  assert.equal(sql.prepare('SELECT COUNT(*) n FROM noor_operations WHERE revision=1').get().n, 2);
});

test('a concurrent winner never leaves the losing receipt on disk', async (t) => {
  const { env, sql } = setup();
  t.after(() => sql.close());
  const batch = env.DB.batch;
  const loser = preferences();
  env.DB.batch = async (items) => {
    env.DB.batch = batch;
    assert.equal((await machineCommand(env, 'owner', preferences())).status, 200);
    return batch(items);
  };
  const response = await machineCommand(env, 'owner', loser);
  assert.equal(response.status, 409);
  assert.equal(
    sql.prepare('SELECT COUNT(*) n FROM noor_operations WHERE operation_id=?').get(loser.operationId).n,
    0
  );
  assert.equal(sql.prepare('SELECT revision FROM noor_workspaces').get().revision, 1);
});
