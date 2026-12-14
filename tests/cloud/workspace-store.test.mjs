import test from 'node:test';
import assert from 'node:assert/strict';
import { commitMachineCommand, machineCommand } from '../../lib/noor/service.mjs';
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

test('machine replay reconstructs the original revision after later writes, without reapplying the old change', async (t) => {
  const { env, sql } = setup();
  t.after(() => sql.close());
  const operationId = id(),
    owner = 'owner';
  const submit = (op, density) => commitMachineCommand(env, owner, 'preferences', op, { density });
  assert.equal((await submit(operationId, 'compact')).status, 200);
  assert.equal((await submit(id(), 'standard')).status, 200);
  const replay = await (await submit(operationId, 'compact')).json();
  assert.equal(replay.replayed, true);
  assert.equal(replay.data.preferences.density, 'standard');
  assert.equal(replay.revision, 2);
  assert.equal((await submit(operationId, 'standard')).status, 409);
  assert.equal(sql.prepare('SELECT COUNT(*) n FROM noor_operations').get().n, 2);
});

test('concurrent revisions are retried with the same operation ID up to the third attempt', async (t) => {
  const { env, sql } = setup();
  t.after(() => sql.close());
  const batch = env.DB.batch;
  let tries = 0;
  env.DB.batch = async (items) => {
    tries++;
    if (tries === 1) return [null, { meta: { changes: 0 } }, { meta: { changes: 0 } }];
    return batch(items);
  };
  const submit = () => commitMachineCommand(env, 'a', 'preferences', id(), { density: 'compact' });
  assert.equal((await submit()).status, 200);
  assert.equal(tries, 2);
  tries = 0;
  env.DB.batch = async () => {
    tries++;
    return [null, { meta: { changes: 0 } }, { meta: { changes: 0 } }];
  };
  assert.equal((await submit()).status, 409);
  assert.equal(tries, 3);
  tries = 0;
  assert.equal(
    (await commitMachineCommand(env, 'a', 'preferences', id(), { density: 'compact' }, 'reduction')).status,
    409
  );
  assert.equal(tries, 1);
});
