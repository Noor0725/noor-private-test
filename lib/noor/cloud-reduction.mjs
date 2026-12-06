import {machineCommand,machineWorkspace} from './service.mjs';
import {BUSINESS_OWNER_ID} from './upload-workspace.mjs';
import {isPaperProject,paperOriginal} from '../../public/js/paper-reduction.js';
import {roundResults} from '../../public/js/project-rounds.js';
import {textFromBytes} from './manuscript-text.mjs';
import {readRewriteTask,rewriteAuth,submitRewrite} from './xiezuogou-client.mjs';

// One paid Xiezuogou submit per paper attempt. The workspace claim and a
// noor_operations intent row are the locks. A saved task id is only polled.
// Pages requests start the work; the scheduled worker continues after the
// isolate ends. Missing XIEZUOGOU_API_KEY leaves the attempt queued.
export const SUBMIT_GRACE_MS=90_000;
const INTENT_HASH='xiezuogou-submit-intent';
const NAMESPACE='b7e1c0a4-6d28-4f5a-9c31-0a6e8d4b2f17';
const REASONS={
 uncertain:'写作狗请求结果不明',
 failed:'写作狗降重失败',
 refunded:'写作狗已退款',
 noText:'论文正文无法提取，未向写作狗提交',
 tooLong:'论文正文超出可保存长度，未向写作狗提交',
 resultLong:'降重稿超出工作区正文长度，未保存',
 empty:'写作狗未返回降重正文',
 rejected:'写作狗拒绝了本次请求',
 auth:'写作狗密钥未通过，未保存任务编号'
};

function note(phase,attemptId,extra){
 console.log(JSON.stringify({event:'paper_reduction',phase,attemptId:attemptId||undefined,...extra}));
}
function serviceDb(env){return {...env,DB:env.DB?.withSession?.('first-primary')??env.DB};}
function delay(ms){return new Promise(resolve=>setTimeout(resolve,ms));}
function ids(attempt){return {projectId:attempt.projectId,fileId:attempt.fileId,attemptId:attempt.attemptId};}

function uuidBytes(value){
 const hex=value.replace(/-/g,'');
 return Uint8Array.from({length:16},(_,i)=>parseInt(hex.slice(i*2,i*2+2),16));
}
function formatUuid(bytes){
 const hex=[...bytes].map(byte=>byte.toString(16).padStart(2,'0')).join('');
 return hex.slice(0,8)+'-'+hex.slice(8,12)+'-'+hex.slice(12,16)+'-'+hex.slice(16,20)+'-'+hex.slice(20);
}
export async function cloudOperationId(kind,attemptId){
 const name=new TextEncoder().encode('noor-cloud-reduction:'+kind+':'+attemptId);
 const joined=new Uint8Array(16+name.length);
 joined.set(uuidBytes(NAMESPACE),0);joined.set(name,16);
 const digest=new Uint8Array(await crypto.subtle.digest('SHA-1',joined)).slice(0,16);
 digest[6]=digest[6]&0x0f|0x50;digest[8]=digest[8]&0x3f|0x80;
 return formatUuid(digest);
}

function operationRow(env,id){
 return env.DB.prepare('SELECT revision,result,created_at FROM noor_operations WHERE owner_id=? AND operation_id=?').bind(BUSINESS_OWNER_ID,id).first();
}
function markerJson(attemptId,state,taskId){
 return JSON.stringify({kind:INTENT_HASH,attemptId,state,taskId:taskId??null});
}
async function readMarker(env,attemptId){
 const row=await operationRow(env,await cloudOperationId('intent',attemptId));
 if(!row)return null;
 try{
  const parsed=JSON.parse(row.result);
  if(parsed.kind!==INTENT_HASH||parsed.attemptId!==attemptId)return {state:'uncertain',taskId:null,createdAt:row.created_at};
  return {state:parsed.state,taskId:parsed.taskId||null,createdAt:row.created_at};
 }catch{return {state:'uncertain',taskId:null,createdAt:row.created_at};}
}
async function putMarker(env,attemptId,state,taskId,options={}){
 const id=await cloudOperationId('intent',attemptId);
 const next=markerJson(attemptId,state,taskId);
 const existing=await operationRow(env,id);
 if(!options.onlyFrom){
  if(existing)return false;
  const inserted=await env.DB.prepare('INSERT OR IGNORE INTO noor_operations(owner_id,operation_id,request_hash,revision,result,created_at) VALUES(?,?,?,?,?,?)')
   .bind(BUSINESS_OWNER_ID,id,INTENT_HASH,0,next,new Date(options.now()).toISOString()).run();
  return inserted?.meta?.changes===1;
 }
 if(!existing)return false;
 let parsed;try{parsed=JSON.parse(existing.result);}catch{return false;}
 if(parsed.state!==options.onlyFrom)return false;
 const updated=await env.DB.prepare('UPDATE noor_operations SET result=? WHERE owner_id=? AND operation_id=? AND result=?')
  .bind(next,BUSINESS_OWNER_ID,id,existing.result).run();
 return updated?.meta?.changes===1;
}

function locate(data,projectId,fileId){
 const project=data.projects.find(item=>item.id===projectId);
 const file=data.files.find(item=>item.id===fileId);
 const record=data.projectRounds?.find(item=>item.projectId===projectId);
 const reduction=file?.paperReduction;
 if(!isPaperProject(project)||project.lifecycle!=='active'||record?.finalFileId!==fileId||reduction?.status!=='reducing')return null;
 return {data,project,file,record,reduction};
}
function reducingPapers(data){
 const found=[];
 for(const project of data.projects){
  if(!isPaperProject(project)||project.lifecycle!=='active')continue;
  const record=data.projectRounds?.find(item=>item.projectId===project.id);
  const located=locate(data,project.id,record?.finalFileId);
  if(located)found.push(located);
 }
 return found;
}

async function readBytes(object){
 if(!object)return null;
 if(typeof object.arrayBuffer==='function')return new Uint8Array(await object.arrayBuffer());
 const body=object.body??object;
 return new Uint8Array(await new Response(body).arrayBuffer());
}
async function manuscriptText(env,data,file){
 const record=data.projectRounds?.find(item=>item.projectId===file.projectId);
 const round=record?.rounds?.[record.finalRound-1];
 const row=round&&roundResults(data,round).find(item=>item.file?.id===file.id);
 const original=paperOriginal(row);
 if(!original)return '';
 if(typeof original.content==='string'&&original.content.trim())return original.content.trim();
 const attachment=original.attachment;
 if(!attachment?.fileId)return '';
 // null means storage could not be read. Leave the attempt queued instead of failing it.
 if(!env.BUCKET)return null;
 let stored;
 try{
  stored=await env.DB.prepare("SELECT object_key,content,mime,name FROM noor_files WHERE owner_id=? AND file_id=? AND status='ready'")
   .bind(BUSINESS_OWNER_ID,attachment.fileId).first();
 }catch{return null;}
 if(!stored)return '';
 if(typeof stored.content==='string'&&stored.content.trim())return stored.content.trim();
 try{
  const bytes=await readBytes(await env.BUCKET.get(stored.object_key));
  return bytes?await textFromBytes(stored.name||attachment.name,stored.mime||attachment.mime,bytes):'';
 }catch{return null;}
}

async function write(env,action,operationId,args){
 for(let i=0;i<3;i++){
  const saved=await operationRow(env,operationId);
  const expectedRevision=saved?saved.revision-1:(await machineWorkspace(env,BUSINESS_OWNER_ID)).revision;
  const response=await machineCommand(env,BUSINESS_OWNER_ID,{operationId,expectedRevision,action,args},{roundAuthority:'reduction'});
  if(response.status===409&&!saved&&i<2&&(await machineWorkspace(env,BUSINESS_OWNER_ID)).revision!==expectedRevision)continue;
  return response;
 }
}
async function currentReduction(env,attempt){
 const located=locate((await machineWorkspace(env,BUSINESS_OWNER_ID)).data,attempt.projectId,attempt.fileId);
 return located?.reduction?.attemptId===attempt.attemptId?located.reduction:null;
}
async function fail(env,attempt,reason){
 const current=await currentReduction(env,attempt);
 if(!current?.claimed)return false;
 const response=await write(env,'roundReductionFail',await cloudOperationId('fail',attempt.attemptId),{...ids(attempt),reason});
 if(response?.ok)note('reduction_failed',attempt.attemptId,{});
 return Boolean(response?.ok);
}
async function saveTask(env,attempt,taskId){
 const response=await write(env,'roundReductionTask',await cloudOperationId('task',attempt.attemptId),{...ids(attempt),xiezuogou_task_id:taskId});
 if(response?.ok)return true;
 return (await currentReduction(env,attempt))?.xiezuogou_task_id===taskId;
}
async function complete(env,attempt,taskId,content){
 const response=await write(env,'roundReductionComplete',await cloudOperationId('complete',attempt.attemptId),{
  ...ids(attempt),xiezuogou_task_id:taskId,name:'降重稿.txt',content
 });
 if(response?.ok){note('reduction_review',attempt.attemptId,{});return;}
 if(response?.status>=500||response?.status===423)return;
 const current=await currentReduction(env,attempt);
 if(current?.status==='reducing')await fail(env,attempt,content.length>30000?REASONS.resultLong:REASONS.empty);
}
async function claim(env,attempt){
 const response=await write(env,'roundReductionClaim',await cloudOperationId('claim',attempt.attemptId),ids(attempt));
 if(!response?.ok)return {ok:false};
 const body=await response.json();
 return {ok:true,replayed:body.replayed===true};
}

async function poll(env,options,attempt,taskId,deadline){
 const fetchImpl=options.fetchImpl??fetch;
 let polls=0;
 const maxPolls=options.maxPolls??8;
 for(;;){
  const task=await readRewriteTask(fetchImpl,env.XIEZUOGOU_API_KEY,taskId);
  if(task.kind==='completed'){
   const text=task.text.trim();
   if(!text||text.length>30000){await fail(env,attempt,text?REASONS.resultLong:REASONS.empty);return;}
   await complete(env,attempt,taskId,text);
   return;
  }
  if(task.kind==='failed'){await fail(env,attempt,REASONS.failed);return;}
  if(task.kind==='refunded'){await fail(env,attempt,REASONS.refunded);return;}
  if(task.kind==='empty'){await fail(env,attempt,REASONS.empty);return;}
  polls+=1;
  if(polls>=maxPolls||options.now()>=deadline)return;
  const wait=Math.min(options.pollWaitMs??4000,deadline-options.now());
  if(wait>0)await delay(wait);
 }
}

async function finishSubmit(env,options,attempt,deadline){
 const marker=await readMarker(env,attempt.attemptId);
 if(!marker)return;
 if(marker.taskId){
  if(await saveTask(env,attempt,marker.taskId))await poll(env,options,attempt,marker.taskId,deadline);
  return;
 }
 if(marker.state==='rejected'){await fail(env,attempt,REASONS.rejected);return;}
 if(marker.state==='uncertain'){await fail(env,attempt,REASONS.uncertain);return;}
 if(options.now()-Date.parse(marker.createdAt)<SUBMIT_GRACE_MS)return;
 if(await putMarker(env,attempt.attemptId,'uncertain',null,{onlyFrom:'started',now:options.now}))await fail(env,attempt,REASONS.uncertain);
}

async function beginSubmit(env,options,attempt,content,deadline){
 const won=await putMarker(env,attempt.attemptId,'started',null,{now:options.now});
 if(!won)return finishSubmit(env,options,attempt,deadline);
 const outcome=await submitRewrite(options.fetchImpl??fetch,env.XIEZUOGOU_API_KEY,content);
 if(outcome.kind==='accepted'){
  const stored=await putMarker(env,attempt.attemptId,'accepted',outcome.taskId,{onlyFrom:'started',now:options.now});
  if(!stored)return;
  note('submitted',attempt.attemptId,{});
  if(await saveTask(env,attempt,outcome.taskId))await poll(env,options,attempt,outcome.taskId,deadline);
  return;
 }
 const closed=await putMarker(env,attempt.attemptId,outcome.kind==='rejected'||outcome.kind==='auth'?'rejected':'uncertain',null,{onlyFrom:'started',now:options.now});
 if(!closed)return;
 if(outcome.kind==='auth'){await fail(env,attempt,REASONS.auth);return;}
 if(outcome.kind==='rejected'){
  const reason=/^[A-Z0-9_]{1,40}$/.test(outcome.code||'')?REASONS.rejected+'（'+outcome.code+'）':REASONS.rejected;
  await fail(env,attempt,reason);
  return;
 }
 await fail(env,attempt,REASONS.uncertain);
}

async function processOne(env,options,located,deadline,allowSubmit){
 const reduction=located.reduction;
 const attempt={projectId:located.project.id,fileId:located.file.id,attemptId:reduction.attemptId};
 if(reduction.xiezuogou_task_id){await poll(env,options,attempt,reduction.xiezuogou_task_id,deadline);return;}
 const owned=Boolean(await operationRow(env,await cloudOperationId('claim',attempt.attemptId)));
 if(reduction.claimed&&!owned)return;
 const marker=owned?await readMarker(env,attempt.attemptId):null;
 if(!allowSubmit&&!marker?.taskId){
  const stale=marker?.state==='started'&&options.now()-Date.parse(marker.createdAt)>=SUBMIT_GRACE_MS;
  if(marker&&(marker.state==='uncertain'||marker.state==='rejected'||stale))await finishSubmit(env,options,attempt,deadline);
  return;
 }
 const extracted=await manuscriptText(env,located.data,located.file);
 if(extracted===null)return;
 const text=extracted.trim();
 if(!text||text.length>30000){
  if(!reduction.claimed&&!(await claim(env,attempt)).ok)return;
  await fail(env,attempt,text?REASONS.tooLong:REASONS.noText);
  return;
 }
 if(!reduction.claimed&&!(await claim(env,attempt)).ok)return;
 await beginSubmit(env,options,attempt,text,deadline);
}

export async function runCloudReductions(env,options={}){
 if(!env?.XIEZUOGOU_API_KEY||!env.DB)return {skipped:'unconfigured'};
 const service=serviceDb(env);
 const clock=options.now??Date.now;
 const opts={...options,now:clock};
 const deadline=clock()+(options.budgetMs??25_000);
 let data;try{data=(await machineWorkspace(service,BUSINESS_OWNER_ID)).data;}catch{return {skipped:'unavailable'};}
 const items=reducingPapers(data).sort((a,b)=>Number(Boolean(b.reduction.xiezuogou_task_id))-Number(Boolean(a.reduction.xiezuogou_task_id)));
 if(!items.length)return {skipped:'idle'};
 let allowSubmit=true;
 if(items.some(item=>!item.reduction.xiezuogou_task_id)){
  const auth=await rewriteAuth(options.fetchImpl??fetch,env.XIEZUOGOU_API_KEY);
  if(auth==='rejected'){allowSubmit=false;note('auth_rejected','',{});}
 }
 for(const item of items){
  if(clock()>=deadline)break;
  try{
   const fresh=locate((await machineWorkspace(service,BUSINESS_OWNER_ID)).data,item.project.id,item.file.id);
   if(fresh)await processOne(service,opts,fresh,deadline,allowSubmit);
  }catch(error){note('error',item.reduction.attemptId,{name:error?.name||'Error'});}
 }
 return {ok:true};
}

export function kickCloudReduction(response,env){
 if(!env?.XIEZUOGOU_API_KEY)return Promise.resolve();
 let copy;try{copy=response.clone();}catch{return Promise.resolve();}
 return (async()=>{
  let body;try{body=await copy.json();}catch{return;}
  if(body?.result?.status!=='reducing')return;
  try{await runCloudReductions(env,{budgetMs:25_000});}catch(error){note('error','',{name:error?.name||'Error'});}
 })();
}
