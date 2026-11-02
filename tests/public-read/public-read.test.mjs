import test from 'node:test';import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';import fs from 'node:fs';
import {handlePublicNoor,PUBLIC_WORKSPACE_OWNER as owner} from '../../lib/noor/public-access.mjs';
import {handleNoor} from '../../lib/noor/service.mjs';
import {handleSourceStatus} from '../../lib/status/service.mjs';
import {emptyPersonalWorkspace} from '../../public/js/personal-workspace.js';
const origin='https://synthetic.invalid';
function setup(){
 const sql=new DatabaseSync(':memory:');for(const f of ['0000_pretty_punisher.sql','0001_purple_magdalene.sql','0002_status_tables.sql'])sql.exec(fs.readFileSync(new URL('../../drizzle/'+f,import.meta.url),'utf8'));
 const db={prepare(q){return {bind(...a){return {first:()=>sql.prepare(q).get(...a)||null,all:()=>({results:sql.prepare(q).all(...a)}),run:()=>({meta:{changes:sql.prepare(q).run(...a).changes}})};}};},async batch(items){return items.map(x=>x.run());}};
 const objects=new Map(),bucket={get:async k=>objects.has(k)?{body:objects.get(k)}:null};
 for(const who of [owner,'foreign-owner'])sql.prepare('INSERT INTO noor_workspaces(owner_id,revision,data,updated_at) VALUES(?,?,?,?)').run(who,who===owner?22:99,JSON.stringify(emptyPersonalWorkspace()),'2026-10-25T00:00:00.000Z');
 const fid='f_11111111-1111-4111-8111-111111111111',foreign='f_22222222-2222-4222-8222-222222222222';
 for(const [who,id]of [[owner,fid],['foreign-owner',foreign]]){objects.set(id,new TextEncoder().encode('synthetic attachment'));sql.prepare('INSERT INTO noor_files VALUES(?,?,?,?,?,?,?,?,?,?)').run(who,id,id,'synthetic.txt','text/plain',20,'a'.repeat(64),'synthetic attachment','ready','2026-10-25T00:00:00.000Z');}
 const snapshot=()=>JSON.stringify(sql.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'noor_%' ORDER BY name").all().map(({name})=>[name,sql.prepare('SELECT * FROM '+name).all()]));
 return {sql,env:{DB:db,BUCKET:bucket},fid,foreign,snapshot};
}
const req=(p,method='GET',extra={})=>new Request(origin+'/api/noor/'+p,{method,...extra});
test('anonymous and other signed viewer read only the fixed workspace; reads never mutate',async()=>{
 const h=setup();try{const before=h.snapshot();for(const user of [null,'foreign-owner']){const r=await handlePublicNoor(req('state'),h.env,user);assert.equal(r.status,200);const b=await r.json();assert.equal(b.revision,22);assert.equal(b.publicReadOnly,true);assert.equal(b.maintenanceReadOnly,true);assert.ok(!JSON.stringify(b).includes(owner));}assert.equal(h.snapshot(),before);}finally{h.sql.close();}
});
test('public attachment keeps ownership and safe download headers; foreign attachment refused',async()=>{
 const h=setup();try{const before=h.snapshot();const r=await handlePublicNoor(req('files/'+h.fid),h.env,null);assert.equal(r.status,200);assert.equal(await r.text(),'synthetic attachment');assert.match(r.headers.get('content-disposition'),/^attachment/);assert.equal(r.headers.get('x-content-type-options'),'nosniff');assert.match(r.headers.get('content-security-policy'),/sandbox/);assert.equal((await handlePublicNoor(req('files/'+h.foreign),h.env,null)).status,404);assert.equal(h.snapshot(),before);}finally{h.sql.close();}
});
test('anonymous writes and internal reads denied before accessing storage',async()=>{
 const env=new Proxy({},{get(){throw Error('storage must not be read');}});
 for(const p of ['command','restore','files','backup','uploads/start','uploads/test/complete'])for(const method of ['POST','PUT','DELETE'])assert.equal((await handlePublicNoor(req(p,method,{body:'{}'}),env,null)).status,401);
 for(const p of ['maintenance-backup','backup-stream/test','uploads/test'])assert.equal((await handlePublicNoor(req(p),env,null)).status,403);
 assert.equal((await handleSourceStatus(new Request(origin+'/api/status-report',{method:'POST',body:'{}'}),null)).status,503);
});
test('owner injection rejected; authenticated writes cannot acquire fixed owner through client input',async()=>{
 const h=setup();try{const before=h.snapshot();for(const p of ['state?ownerId=foreign-owner','state?owner=foreign-owner','state?userId=foreign-owner'])assert.equal((await handlePublicNoor(req(p),h.env,null)).status,400);
 assert.equal((await handlePublicNoor(req('state','GET',{headers:{'X-Owner-Id':owner}}),h.env,null)).status,400);
 assert.equal((await handlePublicNoor(req('command','POST',{body:'{}'}),h.env,'foreign-owner')).status,403);
 const r=await handlePublicNoor(req('command','POST',{headers:{origin,'Content-Type':'application/json','X-Noor-Request':'1'},body:JSON.stringify({ownerId:owner,operationId:crypto.randomUUID(),expectedRevision:22,action:'projectCreate',args:{name:'synthetic',category:'软件开发',owner:'本人'}})}),h.env,owner);assert.equal(r.status,400);assert.equal(h.snapshot(),before);}finally{h.sql.close();}
});
test('real authenticated owner retains existing write and origin validation',async()=>{
 const h=setup();try{const body=JSON.stringify({operationId:crypto.randomUUID(),expectedRevision:22,action:'projectCreate',args:{name:'synthetic',category:'软件开发',owner:'本人'}});
 assert.equal((await handlePublicNoor(req('command','POST',{headers:{'Content-Type':'application/json'},body}),h.env,owner)).status,403);
 const r=await handlePublicNoor(req('command','POST',{headers:{origin,'Content-Type':'application/json','X-Noor-Request':'1'},body}),h.env,owner);assert.equal(r.status,200);assert.equal((await r.json()).revision,23);
 }finally{h.sql.close();}
});
