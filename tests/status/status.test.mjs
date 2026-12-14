import test from 'node:test';import assert from 'node:assert/strict';
import {handleSourceStatus,handleStatusView} from '../../lib/status/service.mjs';
import {runtimeFromBindings} from '../../lib/status/runtime.mjs';
import {setupStatus,event,statusRequest,KEYS,registry,TEST_NOW} from './fixtures.mjs';
import {setup as setupCustomer,req} from '../upload/harness.mjs';
const view=(r,owner='synthetic-owner-a')=>handleStatusView(new Request('https://synthetic.invalid/api/status-report/view'),r,owner);
test('all four synthetic sources persist in separate status storage; owner and agent are server-bound',async()=>{
 const h=setupStatus();try{for(const source of Object.keys(KEYS))assert.equal((await handleSourceStatus(statusRequest(source,event(source)),h.runtime)).status,202);
 const a=await (await view(h.runtime)).json(),b=await (await view(h.runtime,'synthetic-owner-b')).json();assert.deepEqual(a.reports.map(x=>x.agent),['CODEX','HERMES']);assert.deepEqual(b.reports.map(x=>x.agent),['DEEPSEEK HARNESS','GROK BOT']);assert.ok([...a.reports,...b.reports].every(x=>x.sourceBound&&!x.verifiedAgent));assert.equal((await (await view(h.runtime,'foreign')).json()).reports.length,0);
 assert.equal(h.sql.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE name LIKE 'noor_workspaces' OR name LIKE 'noor_files'").get().n,0);
 }finally{h.close();}
});
test('source A cannot use source B identity, credential, task scope or evidence scope',async()=>{const h=setupStatus();try{
 assert.equal((await handleSourceStatus(statusRequest('codex',event('codex'),{key:KEYS.hermes}),h.runtime)).status,401);
 assert.equal((await handleSourceStatus(statusRequest('hermes',event('codex')),h.runtime)).status,403);
 assert.equal((await handleSourceStatus(statusRequest('hermes',event('hermes',{evidenceCode:'unregistered'})),h.runtime)).status,403);
 assert.equal(h.sql.prepare('SELECT COUNT(*) n FROM noor_status_events').get().n,0);
 }finally{h.close();}});
test('only exact status fields allowed; no owner, arbitrary content, approvals or customer operations',async()=>{const h=setupStatus();try{
 for(const field of ['owner','ownerId','agent','action','command','content','summary','approvalId','projectId','taskUrl','keyRef','verifiedAgent']){const r=await handleSourceStatus(statusRequest('hermes',{...event(),[field]:'SYNTHETIC_FORBIDDEN'}),h.runtime);assert.equal(r.status,400,field);}
 for(const method of ['GET','PUT','DELETE','PATCH','OPTIONS'])assert.equal((await handleSourceStatus(statusRequest('hermes',event(),{method}),h.runtime)).status,405);
 assert.equal((await handleSourceStatus(statusRequest('hermes',event(),{path:'/api/status-report?owner=other'}),h.runtime)).status,404);
 }finally{h.close();}});
test('ordinary Bearer and platform passage do not substitute source auth; customer routes still require user identity',async()=>{const h=setupStatus(),customer=setupCustomer();try{
 const headers={'Authorization':'Bearer SYNTHETIC_PASSAGE_ONLY','OAI-Sites-Authorization':'Bearer SYNTHETIC_PASSAGE_ONLY','X-Noor-Source-Signature':''};
 assert.equal((await handleSourceStatus(statusRequest('hermes',event(),{headers}),h.runtime)).status,401);
 for(const path of ['state','command','restore','backup','files','files/lookup','uploads/start','uploads/test/complete','maintenance-backup'])assert.equal((await req(customer.env,path,path==='state'||path==='maintenance-backup'?undefined:{},null,headers)).status,401,path);
 assert.equal((await view(h.runtime,null)).status,401);
 assert.equal(customer.sql.prepare('SELECT COUNT(*) n FROM noor_workspaces').get().n,0);
 }finally{h.close();customer.sql.close();}});
test('body tampering, browser origin, oversized and malformed inputs fail without records',async()=>{const h=setupStatus();try{
 const request=statusRequest();const headers=new Headers(request.headers);assert.equal((await handleSourceStatus(new Request(request.url,{method:'POST',headers,body:JSON.stringify(event('hermes',{status:'completed'}))}),h.runtime)).status,401);
 assert.equal((await handleSourceStatus(statusRequest('hermes',event(),{headers:{Origin:'https://synthetic.invalid'}}),h.runtime)).status,403);
 assert.equal((await handleSourceStatus(statusRequest('hermes',event(),{raw:'x'.repeat(4097)}),h.runtime)).status,413);
 assert.equal((await handleSourceStatus(statusRequest('hermes',event(),{raw:'{invalid'}),h.runtime)).status,400);
 assert.equal((await handleSourceStatus(statusRequest('hermes',event(),{headers:{'content-encoding':'gzip'}}),h.runtime)).status,415);
 assert.equal(h.sql.prepare('SELECT COUNT(*) n FROM noor_status_events').get().n,0);
 }finally{h.close();}});
test('duplicate IDs replay once, canonical key order is stable, conflicting ID or sequence rejects',async()=>{const h=setupStatus();try{
 const e=event();assert.equal((await handleSourceStatus(statusRequest('hermes',e),h.runtime)).status,202);
 const reversed=Object.fromEntries(Object.entries(e).reverse());assert.equal((await (await handleSourceStatus(statusRequest('hermes',reversed),h.runtime)).json()).disposition,'duplicate');
 assert.equal((await handleSourceStatus(statusRequest('hermes',{...e,status:'blocked'}),h.runtime)).status,409);
 assert.equal((await handleSourceStatus(statusRequest('hermes',{...e,eventId:'other'}),h.runtime)).status,409);
 assert.equal(h.sql.prepare('SELECT COUNT(*) n FROM noor_status_events').get().n,1);
 }finally{h.close();}});
test('out-of-order sequence or time cannot replace latest; source timestamps survive owner reads',async()=>{const h=setupStatus();try{
 const latest=event('hermes',{eventId:'done',sequence:3,status:'completed'});await handleSourceStatus(statusRequest('hermes',latest),h.runtime);
 for(const e of [event('hermes',{eventId:'older-seq',sequence:2,observedAt:new Date(TEST_NOW).toISOString()}),event('hermes',{eventId:'older-time',sequence:4,observedAt:new Date(TEST_NOW-5000).toISOString()})])assert.equal((await (await handleSourceStatus(statusRequest('hermes',e),h.runtime)).json()).disposition,'ignored_older');
 const head=(await (await view(h.runtime)).json()).reports[0];assert.equal(head.status,'completed');assert.equal(head.observedAt,latest.observedAt);assert.equal(head.sequence,3);assert.equal(h.sql.prepare('SELECT COUNT(*) n FROM noor_status_events').get().n,3);
 }finally{h.close();}});
test('expired and future events reject; revoked/expired bindings cannot authenticate, stale display never claims live',async()=>{const h=setupStatus();try{
 for(const observedAt of [new Date(TEST_NOW-600001).toISOString(),new Date(TEST_NOW+30001).toISOString()])assert.equal((await handleSourceStatus(statusRequest('hermes',event('hermes',{observedAt})),h.runtime)).status,422);
 await handleSourceStatus(statusRequest(),h.runtime);h.runtime.clock=()=>TEST_NOW+600001;const state=await (await view(h.runtime)).json();assert.equal(state.reports[0].stale,true);assert.equal(state.reports[0].verifiedAgent,false);
 // Harmless replay remains idempotent after an event ages out, while the binding is valid.
 assert.equal((await (await handleSourceStatus(statusRequest(),h.runtime)).json()).disposition,'duplicate');h.runtime.clock=()=>TEST_NOW+3600000;
 assert.equal((await handleSourceStatus(statusRequest(),h.runtime)).status,401);h.runtime.registry.delete('hermes');assert.equal((await handleSourceStatus(statusRequest(),h.runtime)).status,401);
 }finally{h.close();}});
test('concurrent duplicate/conflicting submissions and DB rollback never partially advance state',async()=>{const h=setupStatus();try{
 // D1 batch is atomic; serialize local SQLite transactions just like the D1 writer.
 let chain=Promise.resolve();const batch=h.db.batch.bind(h.db);h.db.batch=items=>{const next=chain.then(()=>batch(items));chain=next.catch(()=>{});return next;};
 const dup=await Promise.all([handleSourceStatus(statusRequest(),h.runtime),handleSourceStatus(statusRequest(),h.runtime)]);assert.deepEqual(dup.map(r=>r.status).sort(),[200,202]);
 h.db.failBatch=true;const next=event('hermes',{eventId:'second',sequence:2});assert.equal((await handleSourceStatus(statusRequest('hermes',next),h.runtime)).status,503);assert.equal(h.sql.prepare('SELECT sequence FROM noor_status_heads').get().sequence,1);
 assert.equal((await handleSourceStatus(statusRequest('hermes',next),h.runtime)).status,202);
 const conflicts=await Promise.all(['x','y'].map(eventId=>handleSourceStatus(statusRequest('hermes',event('hermes',{eventId,sequence:3})),h.runtime)));assert.deepEqual(conflicts.map(r=>r.status).sort(),[202,409]);
 }finally{h.close();}});
test('post-commit failure replays safely; bounded source capacity leaves head unchanged',async()=>{const rows=registry();rows[0].maxEvents=1;const h=setupStatus({rows});try{h.db.loseResponse=true;
 assert.equal((await (await handleSourceStatus(statusRequest(),h.runtime)).json()).disposition,'duplicate');
 assert.equal((await handleSourceStatus(statusRequest('hermes',event('hermes',{eventId:'second',sequence:2})),h.runtime)).status,429);assert.equal(h.sql.prepare('SELECT sequence FROM noor_status_heads').get().sequence,1);
 }finally{h.close();}});
test('audit and errors never serialize key, signature, body, identifiers, headers or internal exceptions',async()=>{const logs=[],h=setupStatus({audit:x=>logs.push(x)});try{h.db.failBatch=true;const request=statusRequest();const signature=request.headers.get('x-noor-source-signature');const failed=await handleSourceStatus(request,h.runtime);const output=await failed.text();
 for(const value of [...Object.values(KEYS),signature,'synthetic-event-1','synthetic-owner-a','SYNTHETIC_INTERNAL_FAILURE_NEVER_LOG'])assert.ok(!JSON.stringify(logs).includes(value)&&!output.includes(value));assert.ok(logs.every(x=>Object.keys(x).join(',')==='code,httpStatus'));
 }finally{h.close();}});
test('runtime injection is server-only, requires configuration, and cannot point at model or platform key names',async()=>{const h=setupStatus();try{
 const env={DB:h.db,NOOR_STATUS_CONFIGURATION:JSON.stringify(registry()),...Object.fromEntries(Object.entries(KEYS).map(([k,v])=>['NOOR_STATUS_KEY_'+k.toUpperCase(),v]))};
 assert.equal(runtimeFromBindings({...env,NOOR_STATUS_CONFIGURATION:undefined}),null);
 assert.equal(runtimeFromBindings(env,{enabled:false}),null);assert.equal((await handleSourceStatus(statusRequest(),null)).status,503);
 const injected=runtimeFromBindings(env);injected.clock=()=>TEST_NOW;assert.equal((await handleSourceStatus(statusRequest(),injected)).status,202);
 const unsafe=registry();unsafe[0].keyRef='OPENAI_API_KEY';assert.equal(runtimeFromBindings({...env,NOOR_STATUS_CONFIGURATION:JSON.stringify(unsafe)},{enabled:true}),null);
 assert.equal((await handleSourceStatus(statusRequest(),h.runtime,{readOnly:true})).status,423);
 }finally{h.close();}});
