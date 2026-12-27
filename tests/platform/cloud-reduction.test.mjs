import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {deflateRawSync} from 'node:zlib';
import worker,{BUSINESS_OWNER_ID} from '../../worker/showcase.mjs';
import schedule from '../../worker/reduction-schedule.mjs';
import {machineWorkspace} from '../../lib/noor/service.mjs';
import {runCloudReductions,SUBMIT_GRACE_MS} from '../../lib/noor/cloud-reduction.mjs';
import {extractDocxText,extractPdfText} from '../../lib/noor/manuscript-text.mjs';
import {paperDraft,paperFinalReduction} from '../../public/js/paper-reduction.js';
import {reviewedDeck} from './synthetic-slides.mjs';
import {setup,pdf} from '../upload/harness.mjs';

const origin='https://business.ethansilas.com';
const root='/api/noor/agent-upload/v1/';
const uuid=()=>crypto.randomUUID();
const USER_AGENT='NOOR-Workspace-Upload/1.0 (+https://business.ethansilas.com/)';

function json(status,body,headers={}){
 return new Response(JSON.stringify(body??{}),{status,headers:{'Content-Type':'application/json',...headers}});
}

function database(){
 const {env,sql}=setup();
 sql.exec(readFileSync(new URL('../../drizzle/0101_agent_uploads.sql',import.meta.url),'utf8'));
 Object.assign(env,{NOOR_DB:env.DB,NOOR_UPLOADS:env.BUCKET,NOOR_UPLOAD_TOKEN_GROK_BOT:uuid(),
  NOOR_UPLOAD_TOKEN_CODEX:uuid(),NOOR_UPLOAD_TOKEN_ANTIGRAVITY:uuid()});
 const read=()=>machineWorkspace(env,BUSINESS_OWNER_ID);
 async function agent(name,route,input,token=env['NOOR_UPLOAD_TOKEN_'+name.replace('-','_').toUpperCase()]){
  const headers={'Content-Type':'application/json'};
  if(token)headers.Authorization='Bearer '+token;
  const response=await worker.fetch(new Request(origin+root+name+'/'+route,{
   method:input===undefined?'GET':'POST',headers,body:input===undefined?undefined:JSON.stringify(input)
  }),env);
  return {status:response.status,payload:await response.json()};
 }
 async function command(action,args,{operationId=uuid(),revision}={}){
  const body={operationId,expectedRevision:revision??(await read()).revision,action,args};
  const tasks=[];
  const response=await worker.fetch(new Request(origin+'/api/noor/command',{
   method:'POST',headers:{'X-Noor-Request':'1','Content-Type':'application/json',Origin:origin},body:JSON.stringify(body)
  }),env,{waitUntil(task){tasks.push(task);}});
  await Promise.all(tasks);
  return {status:response.status,payload:await response.json()};
 }
 return {env,agent,command,read};
}

async function publish(category,content){
 const {env,agent,command,read}=database();
 const intake=await agent('grok-bot','dispatch',{operationId:uuid(),name:'合成验收 '+category,category,
  brief:'合成资料',assignments:[{agent:'codex',instruction:'提交稿件'}]});
 assert.equal(intake.status,201,JSON.stringify(intake.payload));
 const {projectId,assignments}=intake.payload;
 const [{jobId}]=assignments;
 const uploaded=await agent('codex','artifact',{visibility:'workspace',projectId,round:1,jobId,
  title:content.file?'稿件.pdf':'稿件A.txt',idempotencyKey:uuid(),...content});
 assert.equal(uploaded.status,201,JSON.stringify(uploaded.payload));
 return {env,agent,command,read,projectId};
}

function provider(handlers){
 const calls={rewrite:0,task:0,balance:0,modes:[],contents:[]};
 const fetchImpl=async(url,init)=>{
  const href=String(url);
  assert.equal(new URL(href).origin,'https://open.xiezuogou.com');
  assert.equal(init.redirect,'manual');
  assert.equal(init.headers['User-Agent'],USER_AGENT);
  assert.equal(init.headers.Authorization,'Bearer test-key');
  if(href.endsWith('/api/v1/balance')){calls.balance+=1;return handlers.balance?handlers.balance():json(200,{data:{}});}
  if(href.endsWith('/api/v1/rewrite')){
   calls.rewrite+=1;
   const body=JSON.parse(init.body);
   calls.modes.push(body.mode);calls.contents.push(body.content);
   return handlers.rewrite(body,calls.rewrite);
  }
  if(href.includes('/api/v1/tasks/')){calls.task+=1;return handlers.task(decodeURIComponent(href.split('/tasks/')[1]),calls.task);}
  throw new Error('unexpected Xiezuogou path');
 };
 return {fetchImpl,calls};
}

const run=(env,fetchImpl,extra)=>runCloudReductions(env,{fetchImpl,pollWaitMs:0,budgetMs:20_000,...extra});
const stateOf=(data,projectId)=>paperFinalReduction(data,data.projectRounds.find(record=>record.projectId===projectId));

test('docx and pdf text can be read without a paid request',async()=>{
 const xml='<w:document><w:p><w:r><w:t>合成&amp;降重原文</w:t></w:r></w:p></w:document>';
 const docx=zipDocx(Buffer.from(xml),8);
 assert.equal(await extractDocxText(docx),'合成&降重原文');
 assert.equal(await extractPdfText(Buffer.from(tinyPdf('Hello paper'))),'Hello paper');
});

test('a locked paper is rewritten once and becomes reduction_review',async()=>{
 const {env,command,read,projectId}=await publish('paper',{content:'合成论文 A 原稿'});
 const locked=await command('roundDecide',{projectId,round:1,decision:'confirmed'});
 assert.equal(locked.payload.result.status,'reducing');
 assert.equal((await stateOf((await read()).data,projectId)).claimed,false);
 const api=provider({
  rewrite:()=>json(202,{data:{id:'task-1',status:'processing'}}),
  task:(id,n)=>json(200,{data:{id,status:n===1?'processing':'completed',result:'降重后的正文'}})
 });
 env.XIEZUOGOU_API_KEY='test-key';
 await run(env,api.fetchImpl);
 const data=(await read()).data;
 const reduction=stateOf(data,projectId);
 assert.equal(reduction.status,'reduction_review');
 assert.equal(reduction.xiezuogou_task_id,'task-1');
 assert.equal(paperDraft(data,reduction).content,'降重后的正文');
 assert.deepEqual(api.calls.modes,['zh:aigc:cnki']);
 assert.deepEqual(api.calls.contents,['合成论文 A 原稿']);
 assert.equal(api.calls.rewrite,1);
 await run(env,api.fetchImpl);
 assert.equal(api.calls.rewrite,1);
 assert.equal(stateOf((await read()).data,projectId).status,'reduction_review');
});

test('the site hook and the minute worker both finish a paper without a second submit',async()=>{
 const {env,command,read,projectId}=await publish('paper',{content:'钩子原稿'});
 env.XIEZUOGOU_API_KEY='test-key';
 const api=provider({
  rewrite:()=>json(202,{data:{id:'task-hook'}}),
  task:id=>json(200,{data:{id,status:'completed',result:'钩子降重稿'}})
 });
 const previous=globalThis.fetch;
 globalThis.fetch=api.fetchImpl;
 try{
  const decided=await command('roundDecide',{projectId,round:1,decision:'confirmed'});
  assert.equal(decided.payload.result.status,'reducing');
  assert.equal(stateOf((await read()).data,projectId).status,'reduction_review');
  assert.equal(api.calls.rewrite,1);
  await schedule.scheduled({cron:'* * * * *'},env);
  assert.equal(api.calls.rewrite,1);
  assert.equal(stateOf((await read()).data,projectId).status,'reduction_review');
 }finally{globalThis.fetch=previous;}
});

test('provider failure, refund, refusal, and an uncertain submit never resubmit',async()=>{
 const cases=[
  ['failed',{rewrite:()=>json(202,{data:{id:'task-f'}}),task:id=>json(200,{data:{id,status:'failed'}})},'写作狗降重失败'],
  ['refunded',{rewrite:()=>json(202,{data:{id:'task-r'}}),task:id=>json(200,{data:{id,status:'refunded'}})},'写作狗已退款'],
  ['rejected',{rewrite:()=>json(400,{error:{code:'BAD_MODE',message:'ignored manuscript'}})},'写作狗拒绝了本次请求（BAD_MODE）'],
  ['uncertain',{rewrite:()=>{throw new Error('socket');}},'写作狗请求结果不明']
 ];
 for(const [label,handlers,error] of cases){
  const {env,command,read,projectId}=await publish('paper',{content:'原稿 '+label});
  await command('roundDecide',{projectId,round:1,decision:'confirmed'});
  env.XIEZUOGOU_API_KEY='test-key';
  const api=provider(handlers);
  await run(env,api.fetchImpl);
  const reduction=stateOf((await read()).data,projectId);
  assert.equal(reduction.status,'reduction_failed',label);
  assert.equal(reduction.error,error,label);
  await run(env,api.fetchImpl);
  assert.equal(api.calls.rewrite,1,label);
  assert.equal(stateOf((await read()).data,projectId).status,'reduction_failed',label);
 }
});

test('a dropped poll resumes the saved task id and does not submit again',async()=>{
 const {env,command,read,projectId}=await publish('paper',{content:'续查原稿'});
 await command('roundDecide',{projectId,round:1,decision:'confirmed'});
 env.XIEZUOGOU_API_KEY='test-key';
 let drop=true;
 const api=provider({
  rewrite:()=>json(202,{data:{id:'task-resume'}}),
  task:()=>{
   if(drop)throw new Error('isolate dropped');
   return json(200,{data:{status:'completed',result:'续上的降重稿'}});
  }
 });
 await run(env,api.fetchImpl);
 assert.equal(stateOf((await read()).data,projectId).xiezuogou_task_id,'task-resume');
 assert.equal(stateOf((await read()).data,projectId).status,'reducing');
 drop=false;
 await run(env,api.fetchImpl);
 const finished=await read();
 const reduction=stateOf(finished.data,projectId);
 assert.equal(api.calls.rewrite,1);
 assert.equal(reduction.status,'reduction_review');
 assert.equal(paperDraft(finished.data,reduction).content,'续上的降重稿');
});

test('an in-flight submit and a stale submit each allow only one paid call',async()=>{
 const {env,command,read,projectId}=await publish('paper',{content:'并发原稿'});
 await command('roundDecide',{projectId,round:1,decision:'confirmed'});
 env.XIEZUOGOU_API_KEY='test-key';
 let release;const hung=new Promise(resolve=>{release=resolve;});
 let entered;const gate=new Promise(resolve=>{entered=resolve;});
 const api=provider({
  rewrite:()=>{entered();return hung;},
  task:id=>json(200,{data:{id,status:'completed',result:'不应该被采用'}})
 });
 const first=run(env,api.fetchImpl);
 await gate;
 await run(env,api.fetchImpl);
 assert.equal(api.calls.rewrite,1);
 assert.equal(stateOf((await read()).data,projectId).status,'reducing');
 const stale=provider({
  rewrite:()=>{throw new Error('must not submit');},
  task:()=>{throw new Error('must not poll a task that was never stored');}
 });
 await run(env,stale.fetchImpl,{now:()=>Date.now()+SUBMIT_GRACE_MS+5_000});
 assert.equal(stale.calls.rewrite,0);
 assert.equal(stateOf((await read()).data,projectId).status,'reduction_failed');
 assert.equal(stateOf((await read()).data,projectId).error,'写作狗请求结果不明');
 release(json(202,{data:{id:'task-late'}}));
 await first;
 assert.equal(api.calls.rewrite,1);
 assert.equal(stateOf((await read()).data,projectId).status,'reduction_failed');
});

test('a rejected key leaves the queue unclaimed and a bot claim blocks the paid call',async()=>{
 const {env,agent,command,read,projectId}=await publish('paper',{content:'待领取原稿'});
 await command('roundDecide',{projectId,round:1,decision:'confirmed'});
 env.XIEZUOGOU_API_KEY='test-key';
 const denied=provider({balance:()=>json(401,{error:{code:'KEY_INVALID'}}),rewrite:()=>{throw new Error('must not rewrite');}});
 await run(env,denied.fetchImpl);
 assert.equal(denied.calls.rewrite,0);
 assert.equal(stateOf((await read()).data,projectId).claimed,false);
 const queued=await agent('grok-bot','reductions/queue');
 assert.equal(queued.status,200);
 const [item]=queued.payload.queue;
 const operationId=uuid();
 const claimBody={operationId,projectId:item.projectId,fileId:item.fileId,attemptId:item.attemptId};
 const claim=await agent('grok-bot','reductions/claim',claimBody);
 assert.equal(claim.status,201);
 assert.equal(claim.payload.shouldSubmit,true);
 const replay=await agent('grok-bot','reductions/claim',claimBody);
 assert.equal(replay.status,200);
 assert.equal(replay.payload.shouldSubmit,false);
 const blocked=provider({rewrite:()=>{throw new Error('must not rewrite a bot claim');}});
 await run(env,blocked.fetchImpl);
 assert.equal(blocked.calls.rewrite,0);
 assert.equal(stateOf((await read()).data,projectId).status,'reducing');
});

test('a non-paper confirmation and an unreadable pdf do not submit',async()=>{
 const slides=database();
 slides.env.XIEZUOGOU_API_KEY='test-key';
 const slideApi=provider({rewrite:()=>{throw new Error('slides must not be rewritten');}});
 const previous=globalThis.fetch;
 globalThis.fetch=slideApi.fetchImpl;
 try{
  const {projectId,round}=await reviewedDeck(slides.agent,slides.command,'PPT');
  const decided=await slides.command('roundDecide',{projectId,round,decision:'confirmed'});
  assert.equal(decided.payload.result.finalRound,2);
  assert.equal(slideApi.calls.rewrite,0);
  assert.equal(slideApi.calls.balance,0);
 }finally{globalThis.fetch=previous;}

 const binary=await publish('paper',{file:{name:'原稿B.pdf',mime:'application/pdf',base64:pdf(900,'paper B').toString('base64')}});
 await binary.command('roundDecide',{projectId:binary.projectId,round:1,decision:'confirmed'});
 binary.env.XIEZUOGOU_API_KEY='test-key';
 const pdfApi=provider({rewrite:()=>{throw new Error('unreadable pdf must not be rewritten');}});
 await run(binary.env,pdfApi.fetchImpl);
 assert.equal(pdfApi.calls.rewrite,0);
 const failed=stateOf((await binary.read()).data,binary.projectId);
 assert.equal(failed.status,'reduction_failed');
 assert.equal(failed.error,'论文正文无法提取，未向写作狗提交');
});

test('owner retry is a new attempt and can submit once',async()=>{
 const {env,command,read,projectId}=await publish('paper',{content:'重试原稿'});
 await command('roundDecide',{projectId,round:1,decision:'confirmed'});
 env.XIEZUOGOU_API_KEY='test-key';
 const api=provider({rewrite:()=>{throw new Error('down');}});
 await run(env,api.fetchImpl);
 const snapshot=await read();
 const failed=stateOf(snapshot.data,projectId);
 const fileId=snapshot.data.projectRounds.find(record=>record.projectId===projectId).finalFileId;
 assert.equal(failed.status,'reduction_failed');
 delete env.XIEZUOGOU_API_KEY;
 const retry=await command('roundReductionRetry',{projectId,fileId,attemptId:failed.attemptId,confirmCost:true});
 assert.equal(retry.status,200,JSON.stringify(retry.payload));
 assert.equal(retry.payload.result.status,'reducing');
 assert.notEqual(retry.payload.result.attemptId,failed.attemptId);
 env.XIEZUOGOU_API_KEY='test-key';
 const again=provider({
  rewrite:()=>json(202,{data:{id:'task-retry'}}),
  task:id=>json(200,{data:{id,status:'completed',result:'第二次降重稿'}})
 });
 await run(env,again.fetchImpl);
 assert.equal(again.calls.rewrite,1);
 assert.equal(stateOf((await read()).data,projectId).status,'reduction_review');
 assert.equal(paperDraft((await read()).data,stateOf((await read()).data,projectId)).content,'第二次降重稿');
});

test('an uncertain response that still returns a task id is polled, not resubmitted',async()=>{
 const {env,command,read,projectId}=await publish('paper',{content:'不确定但有编号'});
 await command('roundDecide',{projectId,round:1,decision:'confirmed'});
 env.XIEZUOGOU_API_KEY='test-key';
 const api=provider({
  rewrite:()=>json(409,{error:{code:'TASK_UNCERTAIN',task_id:'task-kept'}}),
  task:id=>json(200,{data:{id,status:'completed',result:'核对后的降重稿'}})
 });
 await run(env,api.fetchImpl);
 await run(env,api.fetchImpl);
 const finished=await read();
 assert.equal(api.calls.rewrite,1);
 assert.equal(stateOf(finished.data,projectId).status,'reduction_review');
 assert.equal(stateOf(finished.data,projectId).xiezuogou_task_id,'task-kept');
});

test('a missing file binding leaves a binary paper queued',async()=>{
 const binary=await publish('paper',{file:{name:'原稿B.pdf',mime:'application/pdf',base64:pdf(900,'paper B').toString('base64')}});
 await binary.command('roundDecide',{projectId:binary.projectId,round:1,decision:'confirmed'});
 binary.env.XIEZUOGOU_API_KEY='test-key';
 delete binary.env.BUCKET;
 const api=provider({rewrite:()=>{throw new Error('must not rewrite without the file');}});
 await run(binary.env,api.fetchImpl);
 assert.equal(api.calls.rewrite,0);
 const reduction=stateOf((await binary.read()).data,binary.projectId);
 assert.equal(reduction.status,'reducing');
 assert.equal(reduction.claimed,false);
});

function zipDocx(xml,method){
 const data=Buffer.from(xml);
 const payload=method===8?deflateRawSync(data):data;
 const name=Buffer.from('word/document.xml');
 const local=Buffer.alloc(30);
 local.writeUInt32LE(0x04034b50,0);local.writeUInt16LE(20,4);local.writeUInt16LE(method,8);
 local.writeUInt32LE(payload.length,18);local.writeUInt32LE(data.length,22);local.writeUInt16LE(name.length,26);
 const localPart=Buffer.concat([local,name,payload]);
 const central=Buffer.alloc(46);
 central.writeUInt32LE(0x02014b50,0);central.writeUInt16LE(20,4);central.writeUInt16LE(20,6);central.writeUInt16LE(method,10);
 central.writeUInt32LE(payload.length,20);central.writeUInt32LE(data.length,24);central.writeUInt16LE(name.length,28);
 const centralPart=Buffer.concat([central,name]);
 const eocd=Buffer.alloc(22);
 eocd.writeUInt32LE(0x06054b50,0);eocd.writeUInt16LE(1,8);eocd.writeUInt16LE(1,10);
 eocd.writeUInt32LE(centralPart.length,12);eocd.writeUInt32LE(localPart.length,16);
 return Buffer.concat([localPart,centralPart,eocd]);
}
function tinyPdf(text){
 const stream=`BT (${text}) Tj ET\n`;
 const objects=[
  '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
  '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n',
  '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 300 300] /Contents 4 0 R >> endobj\n',
  `4 0 obj << /Length ${Buffer.byteLength(stream)} >> stream\n${stream}endstream\nendobj\n`
 ];
 let body='%PDF-1.4\n';const offsets=[0];
 for(const object of objects){offsets.push(Buffer.byteLength(body));body+=object;}
 return Buffer.from(body+`startxref\n${body.length}\n%%EOF\n`);
}
