import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,createHmac,randomBytes,randomUUID} from 'node:crypto';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {setup,req} from '../upload/harness.mjs';
import {PUBLIC_WORKSPACE_OWNER as owner} from '../../lib/noor/public-owner.mjs';
import {handleMachineV1} from '../../lib/noor/machine-v1.mjs';
import {openSqlite} from '../../lib/status/sqlite-db.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex'), NOW=Date.now(), fixture=readFileSync(new URL('./fixtures/request.txt',import.meta.url));
const command=async(env,action,args)=>{const state=(await req(env,'state',undefined,owner)).value;return req(env,'command',{action,args,operationId:randomUUID(),expectedRevision:state.revision},owner);};
async function setupTest(h=setup()){
 const p=(await command(h.env,'projectCreate',{name:'Synthetic A',category:'软件开发',owner:'本人'})).value.result;
 const b=(await command(h.env,'projectCreate',{name:'OTHER_PRIVATE_SYNTHETIC_PROJECT',category:'软件开发',owner:'本人'})).value.result;
 await command(h.env,'sourceCreate',{name:'Other synthetic',source:'synthetic',content:'OTHER_PRIVATE_SYNTHETIC_CONTENT'});
 const j=(await command(h.env,'agentRegister',{projectId:p.id,agent:'CODEX',title:'Synthetic handoff',provenance:'synthetic'})).value.result;
 const base={projectId:p.id,jobId:j.id,fileName:'NOOR-HC-synthetic.txt',fileSha256:sha(fixture),fileSize:fixture.length,validFrom:NOW-1000,expiresAt:NOW+3600000};
 const hermes={...base,role:'hermes',grantId:randomUUID(),key:randomBytes(32).toString('hex')};
 const codex={...base,role:'codex',grantId:randomUUID(),key:randomBytes(32).toString('hex')};
 h.env.NOOR_MACHINE_HERMES_GRANT=JSON.stringify(hermes);h.env.NOOR_MACHINE_CODEX_GRANT=JSON.stringify(codex);
 return {...h,p,b,j,hermes,codex};
}
function signed(role,endpoint,grant,{method='GET',body=Buffer.alloc(0),op=randomUUID(),nonce=randomUUID(),at=NOW}={}){
 const route='/api/noor/agent/v1/'+endpoint,ts=String(at),canonical=[method,route,role,ts,nonce,op,sha(body)].join('\n');
 const sig='v1='+createHmac('sha256',Buffer.from(grant.key,'hex')).update(canonical).digest('hex');
 const request=new Request('https://local.test'+route,{method,headers:{'X-Noor-Machine-Role':role,'X-Noor-Machine-Time':ts,'X-Noor-Machine-Nonce':nonce,'X-Noor-Machine-Operation':op,'X-Noor-Machine-Signature':sig},...(method==='POST'?{body}: {})});
 return {request,op,nonce};
}
const call=(h,s)=>handleMachineV1(s.request,h.env,{now:NOW});

test('synthetic scoped upload, exact read, pending result, agent read and idempotent replay',async()=>{
 const h=await setupTest();try{
  assert.equal(fixture.length,249);assert.equal(sha(fixture),'a4d2e7d385dfc6b928d0e95c80976afda7c1cfbec03e9b2f4a1777a811824ed7');
  const upload=signed('hermes','input',h.hermes,{method:'POST',body:fixture});let r=await call(h,upload);assert.equal(r.status,200);const saved=await r.json();assert.equal(saved.sha256,sha(fixture));assert.equal(saved.projectId,h.p.id);assert.ok(saved.versionId);
  r=await call(h,signed('hermes','input',h.hermes,{method:'POST',body:fixture,op:upload.op}));assert.equal(r.status,200);assert.equal((await r.json()).fileId,saved.fileId);
  r=await call(h,signed('codex','input',h.codex));assert.equal(r.status,200);assert.equal(sha(Buffer.from(await r.arrayBuffer())),sha(fixture));
  const content=Buffer.from(JSON.stringify({content:'Synthetic calculation result'})),delivery=signed('codex','result',h.codex,{method:'POST',body:content});
  r=await call(h,delivery);assert.equal(r.status,200);const result=await r.json();assert.equal(result.status,'pending');assert.ok(result.approvalId);
  r=await call(h,signed('codex','result',h.codex,{method:'POST',body:content,op:delivery.op}));assert.equal(r.status,200);assert.equal((await r.json()).versionId,result.versionId);
  r=await call(h,signed('hermes','result',h.hermes));const text=await r.text();assert.equal(r.status,200);assert.equal(JSON.parse(text).content,'Synthetic calculation result');assert.equal(text.includes('OTHER_PRIVATE_SYNTHETIC'),false);assert.equal(text.includes(h.b.id),false);assert.equal(text.includes(h.hermes.key),false);assert.equal(r.headers.get('access-control-allow-origin'),null);
  r=await call(h,signed('codex','result',h.codex,{method:'POST',body:Buffer.from(JSON.stringify({content:'changed'})),op:delivery.op}));assert.equal(r.status,409);
  r=await call(h,signed('codex','result',h.codex,{method:'POST',body:content}));assert.equal(r.status,409);
  r=await call(h,signed('hermes','input',h.hermes,{method:'POST',body:fixture}));assert.equal(r.status,409);
  const state=(await req(h.env,'state',undefined,owner)).value;assert.equal(state.data.approvals.at(-1).status,'pending');assert.equal(state.data.agentWork.jobs.find(x=>x.id===h.j.id).inputs.length,1);
 }finally{h.sql.close();}
});

test('reopening a local SQLite database retains input, nonce history and pending result',async()=>{
 const dir=mkdtempSync(path.join(tmpdir(),'noor-machine-test-')),filename=path.join(dir,'synthetic.sqlite'),stub=setup();
 stub.sql.close();let db=openSqlite(filename);
 try {
  for(const f of ['0000_pretty_punisher.sql','0001_purple_magdalene.sql'])db.sql.exec(readFileSync(new URL('../../drizzle/'+f,import.meta.url),'utf8'));
  const h=await setupTest({env:{DB:db.db,BUCKET:stub.env.BUCKET},sql:db.sql});
  let r=await call(h,signed('hermes','input',h.hermes,{method:'POST',body:fixture}));assert.equal(r.status,200);
  r=await call(h,signed('codex','result',h.codex,{method:'POST',body:Buffer.from(JSON.stringify({content:'Synthetic persisted result'}))}));assert.equal(r.status,200);const result=await r.json();
  db.close();db=openSqlite(filename);h.env.DB=db.db;h.sql=db.sql;
  r=await call(h,signed('codex','input',h.codex));assert.equal(r.status,200);assert.equal(sha(Buffer.from(await r.arrayBuffer())),sha(fixture));
  r=await call(h,signed('hermes','result',h.hermes));const restored=await r.json();assert.equal(restored.status,'pending');assert.equal(restored.versionId,result.versionId);assert.equal(restored.content,'Synthetic persisted result');
  assert.equal(db.sql.prepare('SELECT COUNT(*) n FROM noor_machine_nonces').get().n,4);
 } finally {db.close();rmSync(dir,{recursive:true,force:true});}
});

test('conflicting pre-existing operation ID causes no attachment side effect',async()=>{
 const h=await setupTest();try{
  const prior=h.sql.prepare('SELECT operation_id FROM noor_operations WHERE owner_id=? LIMIT 1').get(owner).operation_id;
  const r=await call(h,signed('hermes','input',h.hermes,{method:'POST',body:fixture,op:prior}));
  assert.equal(r.status,409);assert.equal(h.sql.prepare('SELECT COUNT(*) n FROM noor_files WHERE owner_id=?').get(owner).n,0);
 }finally{h.sql.close();}
});

test('failed storage retains a pending upload and same operation can safely recover',async()=>{
 const h=await setupTest();try{
  const put=h.env.BUCKET.put;h.env.BUCKET.put=async()=>{throw Error('synthetic disk fault');};
  const first=signed('hermes','input',h.hermes,{method:'POST',body:fixture});assert.equal((await call(h,first)).status,503);
  const file='f_'+first.op;assert.equal(h.sql.prepare('SELECT status FROM noor_files WHERE owner_id=? AND file_id=?').get(owner,file).status,'pending');
  h.env.BUCKET.put=put;
  let r=await call(h,signed('hermes','input',h.hermes,{method:'POST',body:fixture,op:first.op}));assert.equal(r.status,200);assert.equal((await r.json()).fileId,file);
  assert.equal(h.sql.prepare('SELECT COUNT(*) n FROM noor_files WHERE owner_id=?').get(owner).n,1);
 }finally{h.sql.close();}
});

test('concurrent identical operations never create duplicate files or materials',async()=>{
 const h=await setupTest();try{
  const op=randomUUID();
  const results=await Promise.all(Array.from({length:6},()=>call(h,signed('hermes','input',h.hermes,{method:'POST',body:fixture,op}))));
  for(const r of results)assert.ok([200,409,503].includes(r.status));
  const after=await call(h,signed('hermes','input',h.hermes,{method:'POST',body:fixture,op}));assert.equal(after.status,200);
  assert.equal(h.sql.prepare('SELECT COUNT(*) n FROM noor_files WHERE owner_id=?').get(owner).n,1);
  const state=(await req(h.env,'state',undefined,owner)).value;
  assert.equal(state.data.agentWork.jobs.find(j=>j.id===h.j.id).inputs.length,1);
 }finally{h.sql.close();}
});

test('per-grant budget is capped and disabled or malformed config never acts',async()=>{
 const h=await setupTest();try{
  for(let i=0;i<100;i++)assert.equal((await call(h,signed('codex','input',h.codex))).status,404);
  assert.equal((await call(h,signed('codex','input',h.codex))).status,409);
  h.env.NOOR_MACHINE_HERMES_GRANT='{}';assert.equal((await call(h,signed('hermes','input',h.hermes,{method:'POST',body:fixture}))).status,401);
  assert.equal(h.sql.prepare('SELECT COUNT(*) n FROM noor_files WHERE owner_id=?').get(owner).n,0);
 }finally{h.sql.close();}
});

test('existing incompatible nonce table fails closed without changing that table',async()=>{
 const h=await setupTest();try{
  h.sql.exec('CREATE TABLE noor_machine_nonces(grant_id TEXT,nonce TEXT,used_at INTEGER)');
  assert.equal((await call(h,signed('hermes','input',h.hermes,{method:'POST',body:fixture}))).status,503);
  assert.equal(h.sql.prepare('SELECT COUNT(*) n FROM noor_machine_nonces').get().n,0);
  assert.equal(h.sql.prepare('SELECT COUNT(*) n FROM noor_files').get().n,0);
 }finally{h.sql.close();}
});

test('wrong signature, role, scope, replay, expiry and content fail closed',async()=>{
 const h=await setupTest();try{
  const valid=signed('hermes','input',h.hermes,{method:'POST',body:fixture});
  const bad=new Request(valid.request,{headers:{...Object.fromEntries(valid.request.headers),'X-Noor-Machine-Signature':'v1='+'0'.repeat(64)}});
  assert.equal((await handleMachineV1(bad,h.env,{now:NOW})).status,401);
  assert.equal((await call(h,signed('hermes','result',h.hermes,{method:'POST',body:fixture}))).status,403);
  assert.equal((await call(h,signed('codex','input',h.codex,{method:'POST',body:fixture}))).status,403);
  const wrong={...h.hermes,projectId:h.b.id};h.env.NOOR_MACHINE_HERMES_GRANT=JSON.stringify(wrong);
  assert.equal((await call(h,signed('hermes','input',wrong,{method:'POST',body:fixture}))).status,401);
  const wrongCodex={...h.codex,projectId:h.b.id};h.env.NOOR_MACHINE_CODEX_GRANT=JSON.stringify(wrongCodex);
  assert.equal((await call(h,signed('hermes','input',wrong,{method:'POST',body:fixture}))).status,403);
  h.env.NOOR_MACHINE_CODEX_GRANT=JSON.stringify(h.codex);
  h.env.NOOR_MACHINE_HERMES_GRANT=JSON.stringify(h.hermes);
  const mismatch=signed('hermes','input',h.hermes,{method:'POST',body:Buffer.from('different')});assert.equal((await call(h,mismatch)).status,400);
  assert.equal((await call(h,signed('hermes','input',h.hermes,{method:'POST',body:fixture,at:NOW-120000}))).status,401);
  const replay=signed('hermes','input',h.hermes,{method:'POST',body:fixture});assert.equal((await call(h,replay)).status,200);
  assert.equal((await call(h,signed('hermes','input',h.hermes,{method:'POST',body:fixture,op:replay.op,nonce:replay.nonce}))).status,409);
  const expired={...h.hermes,validFrom:NOW-7200000,expiresAt:NOW-1};h.env.NOOR_MACHINE_HERMES_GRANT=JSON.stringify(expired);
  assert.equal((await call(h,signed('hermes','result',expired))).status,401);
 }finally{h.sql.close();}
});
