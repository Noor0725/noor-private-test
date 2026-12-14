import { test } from 'node:test';
import assert from 'node:assert/strict';
import pages from '../../worker/showcase.mjs';
import scheduler from '../../worker/reduction-schedule.mjs';
import { kickCloudReduction, runCloudReductions } from '../../lib/noor/cloud-reduction.mjs';
import { UPLOAD_ROOT } from '../../public/js/upload-contract.js';
import { BUSINESS_ORIGIN, CONNECT_ORIGIN } from '../../lib/noor/connect-auth.mjs';

function lockedBindings() {
  const reads = [];
  return {
    reads,
    env: new Proxy(
      {},
      {
        get(_, key) {
          reads.push(key);
          throw Error('binding access');
        },
      }
    ),
  };
}

for (const path of [
  '/api/noor/command',
  '/api/noor/connect/v1/command',
  '/api/noor/restore',
  UPLOAD_ROOT + '/codex/status',
  UPLOAD_ROOT + '/codex/handoff',
  UPLOAD_ROOT + '/grok-bot/dispatch',
  UPLOAD_ROOT + '/grok-bot/reductions',
]) {
  test('maintenance locks ' + path + ' before body, session, database or bucket access', async () => {
    for (const origin of [BUSINESS_ORIGIN, CONNECT_ORIGIN]) {
      const { reads, env } = lockedBindings();
      const request = new Request(origin + path, { method: 'POST', body: '{}' });
      const response = await pages.fetch(request, env);
      assert.equal(response.status, 423);
      assert.equal((await response.json()).error.code, 'maintenance');
      assert.equal(request.bodyUsed, false);
      assert.deepEqual(reads, []);
    }
  });
}

test('maintenance disables scheduled and request-triggered supplier work even for an existing attempt', async () => {
  const { reads, env } = lockedBindings();
  await scheduler.scheduled(null, env);
  await kickCloudReduction(Response.json({ result: { status: 'reducing' } }), env);
  assert.deepEqual(await runCloudReductions(env), { skipped: 'maintenance' });
  assert.deepEqual(reads, []);
});
