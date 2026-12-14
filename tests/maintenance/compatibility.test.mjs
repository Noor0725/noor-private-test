import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {setup} from '../upload/harness.mjs';
import {setupStatus,event,statusRequest,TEST_NOW} from '../status/fixtures.mjs';
import {eventHash} from '../../lib/status/contract.mjs';
import {handleNoor} from '../../lib/noor/service.mjs';
import {handleSourceStatus,handleStatusView} from '../../lib/status/service.mjs';
import {READ_ONLY_MAINTENANCE} from '../../lib/noor/write-policy.mjs';
import {parseManifestFile} from '../../public/js/manifest-client.js';
const owner='synthetic-owner-a',at=new Date(TEST_NOW).toISOString();
const sha=b=>createHash('sha256').update(b).digest('hex');
const raw=fs.readFileSync(new URL('./fixtures/v052-synthetic-workspace.noor2',import.meta.url));
const original=await parseManifestFile(new File([raw],'synthetic.noor2'));
function snapshot(sql){return JSON.stringify(sql.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(({name})=>({name,rows:sql.prepare('SELECT * FROM '+name+' ORDER BY rowid').all()})));}
async function seeded(){
 const h=setup();h.sql.prepare('INSERT INTO noor_workspaces(owner_id,revision,data,updated_at) VALUES(?,?,?,?)').run(owner,52,JSON.stringify(original.data),at);
 for(const a of original.entries){const bytes=new Uint8Array(await original.file.slice(a.offset,a.offset+a.size).arrayBuffer()),key='synthetic-maintenance/'+a.fileId;h.objects.set(key,bytes);h.sql.prepare('INSERT INTO noor_files(owner_id,file_id,object_key,name,mime,size,sha256,content,status,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)').run(owner,a.fileId,key,a.name,a.mime,a.size,a.sha256,a.mime==='text/plain'?new TextDecoder().decode(bytes):null,'ready',at);}
 const s=setupStatus();for(const source of ['hermes','codex','grok','deepseek']){const e=event(source);await s.runtime.store.commit(s.runtime.registry.get(source),e,eventHash(e),at);}return {...h,s,close(){h.sql.close();s.close();}};
}
function request(path,method='GET',body){return new Request('https://synthetic.invalid/api/noor/'+path,{method,headers:{origin:'https://synthetic.invalid','x-noor-request':'1','content-type':'application/json','OAI-Sites-Authorization':'Bearer SYNTHETIC_ONLY_PASSAGE'},...(['GET','HEAD'].includes(method)?{}:{body:JSON.stringify(body??{})})});}
const call=(h,path,method='GET',body,who=owner)=>handleNoor(request(path,method,body),h.env,who,{readOnly:true});
test('maintenance fixture is the preserved v052 export with jobs, reports, deliveries, approvals and attachment bytes',async()=>{
 assert.equal(raw.length,21873);assert.equal(original.data.agentWork.jobs.length,5);assert.equal(original.data.agentWork.jobs.reduce((n,j)=>n+(j.reports?.length||0),0),5);assert.equal(original.data.agentWork.jobs[0].deliveries.length,2);assert.equal(original.data.approvals.length,2);assert.equal(original.files.length,1);
 const h=await seeded();try{const before=snapshot(h.sql),r=await call(h,'state'),v=await r.json();assert.equal(r.status,200);assert.equal(v.maintenanceReadOnly,true);assert.equal(v.revision,52);assert.deepEqual(v.data,original.data);assert.equal(snapshot(h.sql),before);}finally{h.close();}
});
test('every workspace mutation including legacy restore and upload/review paths is rejected before reading a body or storage',async()=>{
 const h=await seeded();try{const before=snapshot(h.sql),events=snapshot(h.s.sql),files=[...h.objects].map(([k,v])=>[k,sha(v)]);for(const path of ['command','restore','backup','files','files/lookup','uploads/start','uploads/reclaim','uploads/x/parts/1','uploads/x/complete','uploads/x/cancel','unknown'])for(const method of ['POST','PUT','PATCH','DELETE']){const r=await call(h,path,method,{data:{schema:1},action:'reviewDecide',confirmed:true});assert.equal(r.status,423,path+' '+method);}assert.equal(snapshot(h.sql),before);assert.equal(snapshot(h.s.sql),events);assert.deepEqual([...h.objects].map(([k,v])=>[k,sha(v)]),files);
 const hostileBody=new Request('https://synthetic.invalid/api/noor/restore',{method:'POST',body:'not JSON'});assert.equal((await handleNoor(hostileBody,{},owner,{readOnly:true})).status,423);assert.equal(hostileBody.bodyUsed,false);
 }finally{h.close();}
});
test('maintenance reads and downloads keep user identity and ownership checks; passage does not supply an owner',async()=>{
 const h=await seeded();try{const id=original.files[0].fileId;for(const path of ['state','files/'+id,'maintenance-backup'])assert.equal((await call(h,path,'GET',undefined,null)).status,401);assert.equal((await call(h,'command','POST',{},null)).status,401);assert.equal((await call(h,'files/'+id,'GET',undefined,'synthetic-other')).status,404);const other=await(await call(h,'state','GET',undefined,'synthetic-other')).json();assert.equal(other.revision,0);assert.equal(other.data.projects.length,0);const file=await call(h,'files/'+id);assert.equal(sha(new Uint8Array(await file.arrayBuffer())),original.files[0].sha256);const head=await call(h,'files/'+id,'HEAD');assert.equal(head.status,200);assert.equal((await head.arrayBuffer()).byteLength,0);}finally{h.close();}
});
test('compatible maintenance backup preserves all v052 fields and bytes without a receipt, revision or event write',async()=>{
 const h=await seeded();try{const before=snapshot(h.sql),events=snapshot(h.s.sql),r=await call(h,'maintenance-backup');assert.equal(r.status,200);assert.match(r.headers.get('content-disposition'),/maintenance-r52/);assert.equal(r.headers.has('content-length'),false);const saved=await parseManifestFile(new File([await r.arrayBuffer()],'read-only.noor2'));assert.deepEqual(saved.data,original.data);assert.deepEqual(saved.files,original.files);assert.equal(snapshot(h.sql),before);assert.equal(snapshot(h.s.sql),events);assert.equal(h.sql.prepare('SELECT COUNT(*) n FROM noor_backup_receipts').get().n,0);}finally{h.close();}
});
test('v053 independent status events survive maintenance, reject ingestion, and remain owner-scoped read-only',async()=>{
 const h=await seeded();try{const before=snapshot(h.s.sql);const r=await handleSourceStatus(statusRequest('hermes',event('hermes',{eventId:'new',sequence:2})),h.s.runtime,{readOnly:true});assert.equal(r.status,423);const viewReq=new Request('https://synthetic.invalid/api/status-report/view');const a=await(await handleStatusView(viewReq,h.s.runtime,owner,{readOnly:true})).json();assert.equal(a.readOnly,true);assert.deepEqual(a.reports.map(r=>r.sourceId),['codex','hermes']);assert.ok(a.reports.every(r=>r.sourceBound&&r.verifiedAgent===false));const b=await(await handleStatusView(viewReq,h.s.runtime,'synthetic-owner-b',{readOnly:true})).json();assert.deepEqual(b.reports.map(r=>r.sourceId),['deepseek','grok']);assert.equal((await handleStatusView(viewReq,h.s.runtime,null,{readOnly:true})).status,401);assert.equal(snapshot(h.s.sql),before);assert.equal(h.sql.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE name LIKE 'noor_status_%'").get().n,0);assert.equal(h.s.sql.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE name='noor_workspaces'").get().n,0);}finally{h.close();}
});
test('unrecognized future fields fail closed and remain byte-for-byte stored, never downgraded or stripped',async()=>{
 const h=await seeded();try{const newer=structuredClone(original.data);newer.agentWork.futureField='SYNTHETIC_FUTURE_VALUE';h.sql.prepare('UPDATE noor_workspaces SET data=? WHERE owner_id=?').run(JSON.stringify(newer),owner);const before=snapshot(h.sql);assert.equal((await call(h,'restore','POST',{data:original.data})).status,423);assert.notEqual((await call(h,'state')).status,200);assert.notEqual((await call(h,'maintenance-backup')).status,200);assert.equal(snapshot(h.sql),before);}finally{h.close();}
});
test('compiled maintenance artifact cannot reopen writes with false per-request options',async()=>{
 if(process.env.NOOR_EXPECT_MAINTENANCE==='1')assert.equal(READ_ONLY_MAINTENANCE,true);
 if(!READ_ONLY_MAINTENANCE)return;
 const h=await seeded();try{assert.equal((await handleNoor(request('command','POST'),h.env,owner,{readOnly:false})).status,423);assert.equal((await handleSourceStatus(statusRequest(),h.s.runtime,{readOnly:false})).status,423);const state=await(await handleNoor(request('state'),h.env,owner,{readOnly:false})).json();assert.equal(state.maintenanceReadOnly,true);}finally{h.close();}
});
