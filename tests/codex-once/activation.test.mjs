import test from 'node:test';
import assert from 'node:assert/strict';
import {HOSTED_STATUS_ENABLED} from '../../lib/status/host-policy.mjs';
import {runtimeFromBindings} from '../../lib/status/runtime.mjs';
import {handleSourceStatus,handleStatusView} from '../../lib/status/service.mjs';
import {setupStatus,registry,KEYS,TEST_NOW,event,statusRequest} from '../status/fixtures.mjs';
test('approved activation remains closed without configuration and identity',async()=>{
 assert.equal(HOSTED_STATUS_ENABLED,true);
 assert.equal(runtimeFromBindings({}),null);
 assert.equal(runtimeFromBindings({DB:{},NOOR_STATUS_CONFIGURATION:'[]'}),null);
 assert.equal((await handleStatusView(new Request('https://synthetic.invalid/api/status-report/view'),null,null)).status,401);
});
test('single synthetic Codex scope accepts once; expiry plus secret removal retains owner history',async()=>{
 const grant={...registry().find(g=>g.sourceId==='codex'),maxEvents:1,validFrom:TEST_NOW-60000,validUntil:TEST_NOW+600000,evidenceCodes:['synthetic-ready']};
 const h=setupStatus({rows:[grant]});
 try {
  const env={DB:h.db,NOOR_STATUS_CONFIGURATION:JSON.stringify([grant]),NOOR_STATUS_KEY_CODEX:KEYS.codex};
  const active=runtimeFromBindings(env);assert.ok(active);active.clock=()=>TEST_NOW;
  assert.equal((await handleSourceStatus(statusRequest('codex'),active)).status,202);
  const replay=await handleSourceStatus(statusRequest('codex'),active);assert.equal(replay.status,200);assert.equal((await replay.json()).disposition,'duplicate');
  assert.equal((await handleSourceStatus(statusRequest('grok'),active)).status,401);
  assert.equal((await handleSourceStatus(statusRequest('codex',event('codex',{taskId:'other',eventId:'other'})),active)).status,403);
  const read=async r=>(await handleStatusView(new Request('https://synthetic.invalid/api/status-report/view'),r,grant.ownerId)).json();
  assert.equal((await read(active)).reports[0].eventId,event('codex').eventId);
  const before=h.sql.prepare('SELECT * FROM noor_status_events').all();
  const disabled=runtimeFromBindings({DB:h.db,NOOR_STATUS_CONFIGURATION:JSON.stringify([{...grant,validUntil:TEST_NOW}])});disabled.clock=()=>TEST_NOW+1;
  assert.equal((await handleSourceStatus(statusRequest('codex'),disabled)).status,401);
  const view=await read(disabled);assert.equal(view.reports.length,1);assert.equal(view.reports[0].stale,true);
  assert.deepEqual(h.sql.prepare('SELECT * FROM noor_status_events').all(),before);
 }finally{h.close();}
});
