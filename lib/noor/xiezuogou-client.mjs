// Xiezuogou rewrite client. Never log the key, request bodies, or response bodies.
export const XIEZUOGOU_ORIGIN='https://open.xiezuogou.com';
export const XIEZUOGOU_API=XIEZUOGOU_ORIGIN+'/api/v1';
export const XIEZUOGOU_MODE='zh:aigc:cnki';
export const XIEZUOGOU_USER_AGENT='NOOR-Workspace-Upload/1.0 (+https://business.ethansilas.com/)';

const idKeys=['id','task_id','taskId'];
function object(value){return value&&typeof value==='object'&&!Array.isArray(value)?value:null;}
function endpoint(path){return XIEZUOGOU_API+(path.startsWith('/')?path:'/'+path);}

export function readTaskId(body){
 const piles=[object(body),object(body?.data),object(body?.error),object(body?.data?.task),object(body?.task)];
 for(const pile of piles){
  if(!pile)continue;
  for(const key of idKeys){
   const value=pile[key];
   if(typeof value==='string'&&value.trim()&&value.trim().length<=200&&!/[\u0000-\u001f]/.test(value))return value.trim();
  }
 }
 return null;
}

export function readTaskStatus(body){
 for(const pile of [object(body?.data),object(body),object(body?.data?.task)]){
  if(typeof pile?.status==='string'&&pile.status.trim())return pile.status.trim().toLowerCase();
 }
 return '';
}

export function readResultText(body){
 const piles=[body?.data?.result,body?.result,body?.data?.content,body?.data?.output,body?.data?.text];
 for(const value of piles){
  if(typeof value==='string'&&value.trim())return value;
  const nested=object(value);
  if(!nested)continue;
  for(const key of ['content','text','output','rewritten']){
   if(typeof nested[key]==='string'&&nested[key].trim())return nested[key];
  }
 }
 return '';
}

function errorCode(body){return typeof body?.error?.code==='string'?body.error.code:'';}

async function callApi(fetchImpl,apiKey,path,{method,body}={}){
 const url=endpoint(path);
 if(new URL(url).origin!==XIEZUOGOU_ORIGIN)throw new Error('xiezuogou_origin');
 const response=await fetchImpl(url,{
  method,redirect:'manual',signal:AbortSignal.timeout(20_000),
  headers:{
   Authorization:'Bearer '+apiKey,Accept:'application/json','User-Agent':XIEZUOGOU_USER_AGENT,
   ...(body===undefined?{}:{'Content-Type':'application/json'})
  },
  ...(body===undefined?{}:{body:JSON.stringify(body)})
 });
 if(response.status>=300&&response.status<400)return {status:response.status,body:null,redirected:true};
 let parsed=null;
 const raw=await response.text();
 if(raw){try{parsed=JSON.parse(raw);}catch{parsed=null;}}
 return {status:response.status,body:parsed,redirected:false};
}

export async function rewriteAuth(fetchImpl,apiKey){
 try{
  const response=await callApi(fetchImpl,apiKey,'/balance',{method:'GET'});
  if(response.status===401||response.status===403)return 'rejected';
  return 'ok';
 }catch{return 'unavailable';}
}

// accepted: a task id was returned and must be polled, never resubmitted.
// rejected: the provider refused before creating a task.
// uncertain: the paid call may have been accepted. Do not submit again.
// auth: the key was refused and no task id was returned.
export async function submitRewrite(fetchImpl,apiKey,content){
 let response;
 try{
  response=await callApi(fetchImpl,apiKey,'/rewrite',{method:'POST',body:{mode:XIEZUOGOU_MODE,content}});
 }catch{return {kind:'uncertain'};}
 const taskId=readTaskId(response.body);
 if(taskId)return {kind:'accepted',taskId};
 if(response.redirected||errorCode(response.body)==='TASK_UNCERTAIN')return {kind:'uncertain'};
 if(response.status===401||response.status===403)return {kind:'auth'};
 if(response.status>=400&&response.status<500)return {kind:'rejected',code:errorCode(response.body)};
 return {kind:'uncertain'};
}

export async function readRewriteTask(fetchImpl,apiKey,taskId){
 let response;
 try{response=await callApi(fetchImpl,apiKey,'/tasks/'+encodeURIComponent(taskId),{method:'GET'});}
 catch{return {kind:'retry'};}
 if(response.status===401||response.status===403)return {kind:'auth'};
 const status=readTaskStatus(response.body);
 if(status==='processing'||status==='pending'||status==='queued'||status==='running')return {kind:'processing'};
 if(status==='completed'){
  const text=readResultText(response.body);
  return text?{kind:'completed',text}:{kind:'empty'};
 }
 if(status==='failed')return {kind:'failed'};
 if(status==='refunded')return {kind:'refunded'};
 return {kind:'retry'};
}
