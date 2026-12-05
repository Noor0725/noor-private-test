import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {CONNECT_AUTH_SCHEMA,CONNECT_OWNER_ID} from '../../lib/noor/connect-auth.mjs';
import worker,{BUSINESS_OWNER_ID} from '../../worker/showcase.mjs';
import {machineWorkspace} from '../../lib/noor/service.mjs';
import {setup,req,pdf} from '../upload/harness.mjs';
import {projectPhase,projectState} from '../../public/js/workflow-model.js';
import {workspaceLetters} from '../../public/js/letter-state.js';
import {archiveEntries} from '../../public/js/source-archive.js';

const origin='https://business.ethansilas.com';
const root='/api/noor/agent-upload/v1/';
const uuid=()=>crypto.randomUUID();

function harness(){
 const {env,sql}=setup();
 sql.exec(CONNECT_AUTH_SCHEMA);
 const sid=uuid().replaceAll('-','')+'s'.repeat(11),at=Date.now();
 const hash=value=>createHash('sha256').update(value).digest('hex');
 sql.prepare('INSERT INTO noor_connect_sessions(session_hash,owner_id,expires_at,created_at) VALUES(?,?,?,?)')
  .run(hash(origin+'\n'+sid),CONNECT_OWNER_ID,at+600000,at);
 Object.assign(env,{GITHUB_CLIENT_ID:'SyntheticClientId1234',GITHUB_CLIENT_SECRET:'synthetic-client-secret'});
 sql.exec(readFileSync(new URL('../../drizzle/0101_agent_uploads.sql',import.meta.url),'utf8'));
 const batch=env.DB.batch.bind(env.DB);
 let lastBatch=Promise.resolve();
 // Model D1's serialized transactions while keeping concurrent reads possible.
 env.DB.batch=items=>{
  const next=lastBatch.then(()=>batch(items));lastBatch=next.catch(()=>{});return next;
 };
 Object.assign(env,{NOOR_DB:env.DB,NOOR_UPLOADS:env.BUCKET,NOOR_UPLOAD_TOKEN_GROK_BOT:uuid(),
  NOOR_UPLOAD_TOKEN_CODEX:uuid(),NOOR_UPLOAD_TOKEN_ANTIGRAVITY:uuid()});
 async function agent(agent,route,input,token=env['NOOR_UPLOAD_TOKEN_'+agent.replace('-','_').toUpperCase()]){
  const headers={'Content-Type':'application/json'};
  if(token)headers.Authorization='Bearer '+token;
  const response=await worker.fetch(new Request(origin+root+agent+'/'+route,{
   method:input===undefined?'GET':'POST',headers,body:input===undefined?undefined:JSON.stringify(input)
  }),env);
  return {status:response.status,payload:await response.json()};
 }
 const read=()=>machineWorkspace(env,BUSINESS_OWNER_ID);
 const reductions=(action,body,token)=>agent('grok-bot','reductions/'+action,body,token);
 async function command(action,args,{operationId=uuid(),guest=false,revision}={}){
  const body={operationId,expectedRevision:revision??(await read()).revision,action,args};
  const headers={'X-Noor-Request':'1','Content-Type':'application/json',Origin:origin};
  if(!guest){headers.Cookie='__Host-noor-session='+sid;headers['X-Noor-CSRF']=hash('csrf\n'+sid);}
  const response=await worker.fetch(new Request(origin+'/api/noor/command',{
   method:'POST',headers,body:JSON.stringify(body)
  }),env);
  return {status:response.status,payload:await response.json()};
 }
 async function project(category,agents=['codex','antigravity']){
  const intake=await agent('grok-bot','dispatch',{operationId:uuid(),name:'合成验收 '+category,category,
   brief:'合成资料',assignments:agents.map(agent=>({agent,instruction:'提交稿件'}))});
  assert.equal(intake.status,201,JSON.stringify(intake.payload));
  const {projectId,assignments}=intake.payload;
  const files=[];
  for(const {jobId,agent:writer} of assignments){
   const payload=writer==='codex'?{content:'合成论文 A 原稿'}:
    {file:{name:'原稿B.pdf',mime:'application/pdf',base64:pdf(900,'paper B').toString('base64')}};
   const uploaded=await agent(writer,'artifact',{visibility:'workspace',projectId,round:1,jobId,
    title:writer==='codex'?'稿件A.txt':'稿件B.pdf',idempotencyKey:uuid(),...payload});
   assert.equal(uploaded.status,201,JSON.stringify(uploaded.payload));
   files.push(uploaded.payload.upload.workspace);
  }
  return {projectId,files};
 }
 return {env,command,read,reductions,project};
}

const status=(data,projectId)=>projectState(data,data.projects.find(project=>project.id===projectId));
const withoutWriteFields=({projectId,fileId,attemptId})=>({projectId,fileId,attemptId});

test('paper selection and paid submission are bound to one file and each attempt can be claimed only once',async()=>{
 const {env,command,read,reductions,project}=harness();
 const {projectId,files:[a,b]}=await project('paper');
 const choose=(fileId,options)=>command('roundDecide',{projectId,round:1,decision:'confirmed',...(fileId?{fileId}:{})},options);
 assert.equal((await reductions('queue',undefined,null)).status,401);
 assert.equal((await reductions('queue',undefined,env.NOOR_UPLOAD_TOKEN_CODEX)).status,401);
 assert.equal((await choose(a.fileId,{guest:true})).status,403);
 assert.equal((await choose()).status,400);
 assert.equal((await choose(a.fileId)).status,200);
 let data=(await read()).data;
 assert.equal(status(data,projectId),'降重中');
 assert.equal(data.projects[0].lifecycle,'active');
 assert.equal(data.files.find(file=>file.id===b.fileId).paperReduction,undefined);
 const [queued]= (await reductions('queue')).payload.queue;
 assert.equal(queued.fileId,a.fileId);
 const attemptA=withoutWriteFields(queued),claim={...attemptA,operationId:uuid()};
 assert.equal((await reductions('task',{...claim,xiezuogou_task_id:'outside-claim'})).status,409);
 const claimInputs=[claim,claim,{...claim,operationId:uuid()}];
 const claims=await Promise.all(claimInputs.map(input=>reductions('claim',input)));
 assert.equal(claims.filter(result=>result.payload.shouldSubmit===true).length,1);
 assert.ok(claims.some(result=>result.status===409));
 assert.equal(claims.find(result=>result.status===201).payload.source.content,'合成论文 A 原稿');
 const replay=await reductions('claim',claimInputs[claims.findIndex(result=>result.status===201)]);
 assert.equal(replay.status,200);
 assert.equal(replay.payload.shouldSubmit,false);
 assert.equal(replay.payload.source,undefined);
 assert.deepEqual((await reductions('queue')).payload.queue,[]);
 assert.equal((await reductions('running')).payload.running[0].xiezuogou_task_id,null);
 const taskA={...attemptA,operationId:uuid(),xiezuogou_task_id:'provider-A'};
 assert.equal((await reductions('task',taskA)).status,200);
 assert.equal((await reductions('task',{...taskA,operationId:uuid(),xiezuogou_task_id:'different-A'})).status,409);
 assert.equal((await reductions('complete',{...taskA,operationId:uuid(),xiezuogou_task_id:'different-A',content:'另一份稿件'})).status,409);
 assert.equal((await reductions('running')).payload.running[0].xiezuogou_task_id,'provider-A');
 assert.equal((await choose(b.fileId)).status,200);
 const [queuedB]=(await reductions('queue')).payload.queue;
 assert.equal(queuedB.fileId,b.fileId);
 const attemptB=withoutWriteFields(queuedB);
 assert.notEqual(attemptB.attemptId,attemptA.attemptId);
 assert.equal((await reductions('fail',{...attemptA,operationId:uuid(),reason:'写作狗请求结果不明'})).status,200);
 assert.equal(status((await read()).data,projectId),'降重中');
 const claimedB=await reductions('claim',{...attemptB,operationId:uuid()});
 assert.equal(claimedB.status,201);
 assert.equal(claimedB.payload.source.download,'/api/noor/files/'+b.attachmentId);
 assert.equal((await reductions('fail',{...attemptB,operationId:uuid(),reason:'写作狗接口异常'})).status,200);
 assert.deepEqual((await reductions('queue')).payload.queue,[]);
 assert.deepEqual((await reductions('running')).payload.running,[]);
 assert.equal(status((await read()).data,projectId),'降重失败');
 assert.equal((await choose(a.fileId)).status,200);
 assert.equal(status((await read()).data,projectId),'降重失败');
 assert.deepEqual((await reductions('queue')).payload.queue,[]);
 assert.equal((await command('roundReductionRetry',{...attemptA,confirmCost:false})).status,400);
 assert.equal((await command('roundReductionRetry',{...attemptA,confirmCost:true},{guest:true})).status,403);
 assert.equal((await choose(b.fileId)).status,200);
 const beforeRetry=await read();
 assert.equal((await command('roundReductionRetry',{...attemptB,confirmCost:true})).status,200);
 const [nextB]=(await reductions('queue')).payload.queue;
 assert.equal(nextB.fileId,b.fileId);
 assert.notEqual(nextB.attemptId,attemptB.attemptId);
 assert.equal((await reductions('fail',{...attemptB,operationId:uuid(),reason:'旧任务的迟到回写'})).status,409);
 const next=withoutWriteFields(nextB);
 assert.equal((await reductions('claim',{...next,operationId:uuid()})).status,201);
 assert.equal((await command('roundReductionDeliver',next)).status,409);
 assert.equal((await reductions('task',{...next,operationId:uuid(),xiezuogou_task_id:'provider-B-2'})).status,200);
 const bytes=pdf(1000,'reduced B');
 const complete={...next,operationId:uuid(),xiezuogou_task_id:'provider-B-2',
  file:{name:'降重稿B.pdf',mime:'application/pdf',base64:bytes.toString('base64')}};
 const completed=await reductions('complete',complete);
 assert.equal(completed.status,200,JSON.stringify(completed.payload));
 const duplicate=await reductions('complete',complete);
 assert.equal(duplicate.status,200,JSON.stringify(duplicate.payload));
 assert.equal(duplicate.payload.replayed,true);
 data=(await read()).data;
 assert.equal(status(data,projectId),'待确认降重稿');
 assert.equal(data.projects[0].lifecycle,'active');
 const letter=workspaceLetters(data,projectId)[0];
 assert.equal(letter.paper.original.attachment.fileId,b.attachmentId);
 assert.equal(letter.paper.draft.name,'降重稿B.pdf');
 assert.equal(letter.paper.error,'');
 const readyRetry=await command('roundReductionRetry',{...next,confirmCost:false});
 assert.equal(readyRetry.status,400);
 assert.ok(!archiveEntries(data).some(entry=>entry.title==='降重稿B.pdf'&&entry.shelf==='final'));
 assert.equal((await command('roundReductionDeliver',next,{guest:true})).status,403);
 assert.equal((await command('roundReductionDeliver',next)).status,200);
 const deliveredState=await read();
 assert.equal(status(deliveredState.data,projectId),'已交付');
 assert.equal(deliveredState.data.projects[0].lifecycle,'done');
 assert.equal(archiveEntries(deliveredState.data).filter(entry=>entry.shelf==='final').at(-1).title,'降重稿B.pdf');
 const attachment=await worker.fetch(new Request(origin+'/api/noor/files/'+letter.paper.draft.attachment.fileId),env);
 assert.deepEqual(Buffer.from(await attachment.arrayBuffer()),bytes);
 const backup=await req(env,'backup',{expectedRevision:deliveredState.revision},BUSINESS_OWNER_ID);
 assert.equal(backup.status,200);
 const rollback=await req(env,'restore',{operationId:uuid(),expectedRevision:deliveredState.revision,
  receiptId:backup.value.receiptId,confirmed:true,data:beforeRetry.data},BUSINESS_OWNER_ID);
 assert.equal(rollback.status,409);
 assert.deepEqual((await reductions('queue')).payload.queue,[]);
});

test('all six non-paper categories preserve direct delivery and never enqueue writing-dog tasks',async()=>{
 const {command,read,reductions,project}=harness();
 for(const category of ['PPT','课程作业','CAD','视频制作','精品课','演讲稿']){
  const {projectId}=await project(category,['codex']);
  const result=await command('roundDecide',{projectId,round:1,decision:'confirmed'});
  assert.equal(result.status,200,JSON.stringify(result.payload));
  const {data}=await read();
  assert.equal(projectPhase(data,data.projects.find(project=>project.id===projectId)),'delivered');
  assert.equal(workspaceLetters(data,projectId)[0].status,'confirmed');
  assert.ok(data.files.filter(file=>file.projectId===projectId).every(file=>!file.paperReduction));
 }
 assert.deepEqual((await reductions('queue')).payload.queue,[]);
});

test('confirmed re-reduction replaces a ready draft only for the selected file and rejects old callbacks',async()=>{
 const {command,read,reductions,project}=harness();
 const {projectId,files:[original]}=await project('论文',['codex']);
 const selection=await command('roundDecide',{projectId,round:1,decision:'confirmed'});
 assert.equal(selection.status,200);
 const [queued]=(await reductions('queue')).payload.queue;
 const attempt=withoutWriteFields(queued),xiezuogou_task_id='first-reduction-id';
 assert.equal((await reductions('claim',{...attempt,operationId:uuid()})).status,201);
 assert.equal((await reductions('task',{...attempt,operationId:uuid(),xiezuogou_task_id})).status,200);
 const callback={...attempt,operationId:uuid(),xiezuogou_task_id,content:'从合成原文改写得到的第一份正文'};
 assert.equal((await reductions('complete',callback)).status,200);
 const paper=workspaceLetters((await read()).data,projectId)[0].paper;
 assert.equal(paper.original.content,'合成论文 A 原稿');
 assert.equal(paper.draft.content,callback.content);
 assert.equal((await command('roundReductionRetry',{...attempt,confirmCost:true})).status,200);
 const [next]=(await reductions('queue')).payload.queue;
 assert.equal(next.fileId,original.fileId);
 assert.notEqual(next.attemptId,attempt.attemptId);
 assert.equal((await reductions('complete',callback)).status,409);
 assert.equal((await command('roundReductionDeliver',attempt)).status,409);
 assert.equal(workspaceLetters((await read()).data,projectId)[0].paper.draft,null);
});
