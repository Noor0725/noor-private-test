import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {CONNECT_TEXT_SCHEMA,handleConnectText} from '../../lib/noor/connect-text.mjs';
import {emptyPersonalWorkspace} from '../../public/js/personal-workspace.js';
import {strictPersonal} from '../../public/js/personal-schema.js';

let serial=0;
const op=()=>`00000000-0000-4000-8000-${(++serial).toString(16).padStart(12,'0')}`;
const sha=value=>createHash('sha256').update(value).digest('hex');
function wrap(sql){
  let batchTail=Promise.resolve();
  const DB={failBatch:false,prepare(query){return {bind(...args){return {
    first:async()=>sql.prepare(query).get(...args)||null,
    all:async()=>({results:sql.prepare(query).all(...args)}),
    run:async()=>({meta:{changes:sql.prepare(query).run(...args).changes}})
  };}};},batch(items){
    // D1 batch is atomic. Serialize the in-memory adapter so concurrent calls
    // compete on the actual SQLite revision predicate, not on BEGIN itself.
    const execute=async()=>{sql.exec('BEGIN');try{const results=[];for(const item of items)results.push(await item.run());if(DB.failBatch){DB.failBatch=false;throw Error('injected D1 failure');}sql.exec('COMMIT');return results;}catch(error){sql.exec('ROLLBACK');throw error;}};
    const pending=batchTail.then(execute,execute);batchTail=pending.catch(()=>{});return pending;
  }};
  return {sql,env:{DB}};
}
function setup(){const sql=new DatabaseSync(':memory:');sql.exec(CONNECT_TEXT_SCHEMA);return wrap(sql);}
async function call(env,path,body,context={ownerId:'owner-one',csrfVerified:true}){
  const request=new Request('https://noor.test/api/noor/connect/v1'+path,body===undefined?{}:{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
  const response=await handleConnectText(request,env,context);
  return {status:response.status,value:await response.json()};
}
const jobBody=(revision=0)=>({operationId:op(),expectedRevision:revision,title:'合成任务甲',instruction:'仅用于隔离测试的文字输入。'});

test('only a verified owner may read or write; empty D1 stays empty',async()=>{
  const {sql,env}=setup();
  assert.equal((await call(env,'/state',undefined,{ownerId:''})).status,401);
  assert.deepEqual((await call(env,'/state')).value,{revision:0,project:null,jobs:[]});
  assert.equal((await call(env,'/jobs',jobBody(),{ownerId:'owner-one',csrfVerified:false})).status,403);
  assert.equal(sql.prepare('SELECT count(*) AS n FROM noor_workspaces').get().n,0);
});

test('registered text input → result → owner confirmation is durable and minimal',async()=>{
  const {sql,env}=setup();
  const body=jobBody();const created=await call(env,'/jobs',body);
  assert.equal(created.status,200);assert.equal(created.value.revision,1);
  assert.deepEqual(created.value.project,{id:'noor_connect_text',name:'文字交接'});
  const job=created.value.jobs[0];assert.equal(job.provenance,'manual');assert.equal(job.status,'registered');
  assert.equal(job.input.content,body.instruction);assert.equal(job.input.sha256,sha(body.instruction));
  assert.equal(job.result,null);assert.equal(job.review,null);
  const resultBody={operationId:op(),expectedRevision:1,name:'合成文字结果',content:'这是模拟的结果，不表示智能体已执行。',summary:'供本人审阅'};
  const delivered=await call(env,`/jobs/${job.id}/result`,resultBody);
  assert.equal(delivered.status,200);assert.equal(delivered.value.revision,2);
  assert.equal(delivered.value.jobs[0].status,'pending_review');
  assert.equal(delivered.value.jobs[0].result.content,resultBody.content);
  assert.equal(delivered.value.jobs[0].result.sha256,sha(resultBody.content));
  assert.equal(delivered.value.jobs[0].review.status,'pending');
  const approvalId=delivered.value.jobs[0].review.id;
  const confirmed=await call(env,`/reviews/${approvalId}`,{operationId:op(),expectedRevision:2,decision:'confirmed',comment:''});
  assert.equal(confirmed.status,200);assert.equal(confirmed.value.jobs[0].status,'confirmed');
  assert.equal(confirmed.value.jobs[0].review.decision,'confirmed');
  assert.deepEqual((await call(env,'/state')).value,confirmed.value);
  const row=sql.prepare('SELECT revision,data FROM noor_workspaces WHERE owner_id=?').get('owner-one');
  assert.equal(row.revision,3);strictPersonal(JSON.parse(row.data));
  assert.equal((await call(env,'/state',undefined,{ownerId:'owner-two'})).value.project,null);
});

test('replay is idempotent, same operation with different content conflicts, revision is CAS',async()=>{
  const {sql,env}=setup();const body=jobBody();const first=await call(env,'/jobs',body);
  assert.equal((await call(env,'/jobs',body)).status,200);
  assert.equal(sql.prepare('SELECT count(*) AS n FROM noor_operations').get().n,1);
  assert.equal((await call(env,'/jobs',{...body,title:'different'})).value.error.code,'operation_conflict');
  const stale=await call(env,'/jobs',jobBody(0));
  assert.equal(stale.status,409);assert.equal(stale.value.error.code,'revision_conflict');assert.equal(stale.value.error.revision,1);
  assert.equal((await call(env,'/state')).value.jobs.length,1);
  const path=`/jobs/${first.value.jobs[0].id}/result`;
  const result={operationId:op(),expectedRevision:1,name:'结果',content:'文本',summary:'说明'};
  assert.equal((await call(env,path,result)).status,200);
  assert.equal((await call(env,path,{...result,operationId:op(),expectedRevision:2})).value.error.code,'already_delivered');
});

test('owner can return a synthetic result with a required comment, never auto-approve',async()=>{
  const {env}=setup();const made=await call(env,'/jobs',jobBody());
  const delivered=await call(env,`/jobs/${made.value.jobs[0].id}/result`,{operationId:op(),expectedRevision:1,name:'待审',content:'文字',summary:'说明'});
  const path=`/reviews/${delivered.value.jobs[0].review.id}`;
  const blank=await call(env,path,{operationId:op(),expectedRevision:2,decision:'returned',comment:' '});
  assert.equal(blank.status,400);assert.equal((await call(env,'/state')).value.revision,2);
  const returned=await call(env,path,{operationId:op(),expectedRevision:2,decision:'returned',comment:'请补充来源。'});
  assert.equal(returned.status,200);assert.equal(returned.value.jobs[0].status,'returned');
  assert.equal(returned.value.jobs[0].review.comment,'请补充来源。');
  assert.equal((await call(env,path,{operationId:op(),expectedRevision:3,decision:'confirmed',comment:''})).status,400);
});

test('body size, UTF-8, unknown fields and foreign project are rejected without writes',async()=>{
  const {sql,env}=setup();
  assert.equal((await call(env,'/jobs',{...jobBody(),extra:'x'})).status,400);
  assert.equal((await call(env,'/jobs',{...jobBody(),instruction:'x'.repeat(33*1024)})).status,413);
  assert.equal((await call(env,'/jobs',{...jobBody(),title:'\ud800'})).status,400);
  const raw=new Request('https://noor.test/api/noor/connect/v1/jobs',{method:'POST',headers:{'content-type':'application/json'},body:new Uint8Array([0xc3,0x28])});
  assert.equal((await handleConnectText(raw,env,{ownerId:'owner-one',csrfVerified:true})).status,400);
  assert.equal(sql.prepare('SELECT count(*) AS n FROM noor_workspaces').get().n,0);
  const foreign=emptyPersonalWorkspace();foreign.projects.push({id:'customer',name:'真实项目',category:'个人项目',owner:'本人',stage:'需求',next:'下一步',deadline:'',description:'内容',acceptance:'验收',lifecycle:'active'});
  sql.prepare('INSERT INTO noor_workspaces(owner_id,revision,data,updated_at) VALUES(?,?,?,?)').run('owner-one',0,JSON.stringify(foreign),new Date().toISOString());
  assert.equal((await call(env,'/state')).value.error.code,'workspace_conflict');
  assert.equal((await call(env,'/jobs',jobBody())).status,409);
  assert.equal(sql.prepare('SELECT revision FROM noor_workspaces WHERE owner_id=?').get('owner-one').revision,0);
});

test('failed atomic batch leaves no task or operation; same operation can retry',async()=>{
  const {sql,env}=setup();const body=jobBody();env.DB.failBatch=true;
  const failed=await call(env,'/jobs',body);assert.equal(failed.status,503);
  assert.equal(sql.prepare('SELECT count(*) AS n FROM noor_workspaces').get().n,0);
  assert.equal(sql.prepare('SELECT count(*) AS n FROM noor_operations').get().n,0);
  assert.equal((await call(env,'/jobs',body)).status,200);
});

test('a D1 SQLite file survives close and reopen with the same input, result and review',async()=>{
  const folder=mkdtempSync(join(tmpdir(),'noor-connect-text-'));
  const file=join(folder,'workspace.sqlite');let sql;
  try{
    sql=new DatabaseSync(file);sql.exec(CONNECT_TEXT_SCHEMA);let env=wrap(sql).env;
    const made=await call(env,'/jobs',{...jobBody(),instruction:'  中文与 emoji 🚀\n保留空白  '});
    assert.equal(made.status,200);assert.equal(made.value.jobs[0].input.content,'  中文与 emoji 🚀\n保留空白  ');
    const delivered=await call(env,`/jobs/${made.value.jobs[0].id}/result`,{operationId:op(),expectedRevision:1,name:'结果',content:'  完成文字\n',summary:'保存'});
    assert.equal(delivered.status,200);const approvalId=delivered.value.jobs[0].review.id;
    const reviewed=await call(env,`/reviews/${approvalId}`,{operationId:op(),expectedRevision:2,decision:'confirmed',comment:'本人检查'});
    assert.equal(reviewed.status,200);sql.close();sql=null;
    sql=new DatabaseSync(file);env=wrap(sql).env;
    assert.deepEqual((await call(env,'/state')).value,reviewed.value);
    assert.equal(sql.prepare('SELECT count(*) AS n FROM noor_operations').get().n,3);
  }finally{sql?.close();rmSync(folder,{recursive:true,force:true});}
});

test('two different operations at the same revision cannot both commit; concurrent replay cannot duplicate',async()=>{
  const {sql,env}=setup();
  const [a,b]=await Promise.all([call(env,'/jobs',jobBody()),call(env,'/jobs',jobBody())]);
  assert.deepEqual([a.status,b.status].sort((x,y)=>x-y),[200,409]);
  assert.equal(sql.prepare('SELECT revision FROM noor_workspaces').get().revision,1);
  assert.equal(sql.prepare('SELECT count(*) AS n FROM noor_operations').get().n,1);
  assert.equal((await call(env,'/state')).value.jobs.length,1);
  const again=setup(),same=jobBody();
  const [first,replay]=await Promise.all([call(again.env,'/jobs',same),call(again.env,'/jobs',same)]);
  assert.equal(first.status,200);assert.equal(replay.status,200);
  assert.deepEqual(first.value,replay.value);
  assert.equal(again.sql.prepare('SELECT count(*) AS n FROM noor_operations').get().n,1);
  assert.equal(again.sql.prepare('SELECT revision FROM noor_workspaces').get().revision,1);
});

test('reads saved legacy handoffs and adds manual tasks without changing their history',async()=>{
  const {sql,env}=setup();
  const first=await call(env,'/jobs',jobBody());
  const legacyJobId=first.value.jobs[0].id;
  const original=sql.prepare('SELECT data FROM noor_workspaces WHERE owner_id=?').get('owner-one').data;
  const legacy=JSON.parse(original.replaceAll('noor_connect_text','noor_connect_synthetic'));
  legacy.projects[0].name='NOOR 合成文字验收';
  legacy.agentWork.jobs[0].provenance='synthetic';
  legacy.workspace.references=[{projectId:legacy.projects[0].id,...legacy.agentWork.jobs[0].inputs[0]}];
  sql.prepare('UPDATE noor_workspaces SET data=? WHERE owner_id=?').run(JSON.stringify(legacy),'owner-one');
  const before=await call(env,'/state');
  assert.equal(before.value.jobs[0].provenance,'synthetic');
  const second=await call(env,'/jobs',jobBody(before.value.revision));
  assert.equal(second.status,200);
  assert.equal(second.value.project.id,'noor_connect_text');
  assert.deepEqual(second.value.jobs.find(job=>job.id===legacyJobId),before.value.jobs[0]);
  assert.equal(second.value.jobs[1].provenance,'manual');
  const saved=JSON.parse(sql.prepare('SELECT data FROM noor_workspaces WHERE owner_id=?').get('owner-one').data);
  assert.deepEqual(saved.projects[0],legacy.projects[0]);
  assert.deepEqual(saved.agentWork.jobs[0],legacy.agentWork.jobs[0]);
});

test('new handoffs preserve the input and approval of a pending task in the same workspace',async()=>{
  const {env}=setup();
  const first=(await call(env,'/jobs',jobBody())).value.jobs[0];
  const pending=await call(env,'/jobs/'+first.id+'/result',{operationId:op(),expectedRevision:1,name:'文字结果',content:'审阅的正文',summary:'提交结果'});
  const second=await call(env,'/jobs',{...jobBody(pending.value.revision),title:'交接'.repeat(80)});
  assert.equal(second.status,200);
  assert.deepEqual(second.value.jobs[0],pending.value.jobs[0]);
  const confirmed=await call(env,'/reviews/'+pending.value.jobs[0].review.id,{operationId:op(),expectedRevision:second.value.revision,decision:'confirmed',comment:''});
  assert.equal(confirmed.value.jobs[0].status,'confirmed');
  assert.equal(confirmed.value.jobs[1].status,'registered');
});
