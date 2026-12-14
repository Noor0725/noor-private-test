import test from 'node:test';
import assert from 'node:assert/strict';
import { machineCommand } from '../../lib/noor/service.mjs';
import { setup, id } from '../upload/harness.mjs';

const rights = {
  agent: ['roundAssign', 'roundIntake'],
  owner: ['roundStart', 'roundDecide', 'roundReductionRetry', 'roundReductionDeliver'],
  reduction: ['roundReductionClaim', 'roundReductionTask', 'roundReductionComplete', 'roundReductionFail'],
};
const body = (action) => ({ operationId: id(), expectedRevision: 0, action, args: { unknown: true } });

test('round authorization precedes replay and storage, including unknown round operations', async (t) => {
  const { env, sql } = setup();
  t.after(() => sql.close());
  const forbidden = {
    get DB() {
      assert.fail('unauthorized command reached the store');
    },
  };
  for (const roundAuthority of [...Object.keys(rights), 'guest', 'none']) {
    for (const action of [...Object.values(rights).flat(), 'roundUnknown']) {
      const allowed = rights[roundAuthority]?.includes(action);
      const result = await machineCommand(allowed ? env : forbidden, 'synthetic', body(action), {
        roundAuthority,
      });
      assert.equal(result.status, allowed ? 400 : 403, roundAuthority + ' / ' + action);
      assert.equal((await result.json()).error, allowed ? '包含未知字段' : '请使用该轮次操作的授权入口');
    }
  }
  assert.equal(sql.prepare('SELECT COUNT(*) n FROM noor_operations').get().n, 0);
});

test('ordinary commands reject unknown fields, preserve revision and replay without a second write', async (t) => {
  const { env, sql } = setup();
  t.after(() => sql.close());
  for (const action of [
    'agentReport',
    'agentRegister',
    'agentLink',
    'agentUpdate',
    'agentRetry',
    'agentAttach',
    'agentUpload',
    'agentDeliver',
    'projectCreate',
    'projectEdit',
    'taskSave',
    'artifactCreate',
    'versionCreate',
    'reviewSubmit',
    'reviewDecide',
    'sourceCreate',
    'sourceVersion',
    'sourceFile',
    'referenceSave',
    'templateSave',
    'handoffSave',
    'preferences',
  ]) {
    const result = await machineCommand(env, 'synthetic', body(action));
    assert.equal(result.status, 400, action);
    assert.equal((await result.json()).error, '包含未知字段');
  }
  const command = { ...body('preferences'), args: { density: 'compact' } };
  const apply = (args) => machineCommand(env, 'synthetic', { ...command, args });
  for (const replayed of [false, true]) {
    const response = await apply(command.args);
    const snapshot = await response.json();
    assert.equal(response.status, 200);
    assert.equal(snapshot.replayed, replayed);
    assert.equal(snapshot.revision, 1);
    assert.equal(snapshot.data.preferences.density, 'compact');
  }
  assert.equal((await apply({ density: 'standard' })).status, 409);
  assert.equal(sql.prepare('SELECT COUNT(*) n FROM noor_operations').get().n, 1);
});
