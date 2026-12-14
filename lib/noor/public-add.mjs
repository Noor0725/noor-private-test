import {OPERATION_UUID as uuid} from './workspace-store.mjs';
import {readBoundedBytes} from './bytes.mjs';
// Narrow append-only browser boundary. Never expose a general command or owner selector.
import {handleNoor} from './service.mjs';
import {PUBLIC_WORKSPACE_OWNER as owner} from './public-owner.mjs';
import {READ_ONLY_MAINTENANCE} from './write-policy.mjs';
const json=(v,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});

function internal(request,path,body){return new Request(new URL('/api/noor/'+path,request.url),{method:'POST',headers:{'Content-Type':'application/json','Origin':new URL(request.url).origin,'X-Noor-Request':'1'},body:JSON.stringify(body)});}
async function append(request,env,operationId,action,args){
 // Repeated completion reads its original receipt; it cannot create a second material.
 const saved=await env.DB.prepare('SELECT result FROM noor_operations WHERE owner_id=? AND operation_id=?').bind(owner,operationId).first();
 if(saved){const result=JSON.parse(saved.result),v=result.versions?.[0],clean=s=>String(s||'').split('\n').filter(x=>!x.startsWith('接收时间：')).join('\n');if(result.source!==args.source||result.name!==args.name||(action==='sourceFile'?v?.attachment?.fileId!==args.fileId:clean(v?.content)!==clean(args.content)))return json({error:'提交标识已用于其他内容'},409);return json({ok:true,result,replayed:true});}
 for(let attempt=0;attempt<3;attempt++){
  const state=await env.DB.prepare('SELECT revision FROM noor_workspaces WHERE owner_id=?').bind(owner).first();
  const r=await handleNoor(internal(request,'command',{operationId,expectedRevision:state?.revision??0,action,args}),env,owner);
  if(r.status===409&&attempt<2)continue;
  const b=await r.json();return json(r.ok?{ok:true,result:b.result,revision:b.revision}:b,r.status);
 }
}
async function attach(request,env,r,operationId){
 if(!r.ok)return r;const uploaded=await r.json();const a=uploaded.attachment;
 if(!a)return json({error:'文件尚未完成'},409);
 const linked=await append(request,env,operationId,'sourceFile',{fileId:a.fileId,name:a.name,source:'公开浏览器上传 · 未核验',summary:'公开访客新增文件；未覆盖已有资料或版本。'});
 const b=await linked.json();return json(linked.ok?{...b,attachment:a}:b,linked.status);
}
export async function handlePublicAdd(request,env){try{
 const url=new URL(request.url),p=url.pathname.slice('/api/noor/public/'.length);
 if(READ_ONLY_MAINTENANCE)return json({error:'只读维护中'},423);
 if(request.method!=='POST')return json({error:'只允许明确新增提交'},405);
 if(url.search||request.headers.get('origin')!==url.origin||request.headers.get('x-noor-request')!=='1'||request.headers.get('sec-fetch-site')==='cross-site')return json({error:'来源或查询参数无效'},403);
 if(p==='report'){
  if(!request.headers.get('content-type')?.startsWith('application/json'))return json({error:'需要 JSON'},415);
  if(!request.body)return json({error:'缺少内容'},400);
  const overflow=Error('自报超过大小限制');
  let bytes;
  try{bytes=await readBoundedBytes(request.body,8192,()=>overflow);}
  catch(error){if(error===overflow)return json({error:overflow.message},413);throw error;}
  let b;try{b=JSON.parse(Buffer.from(bytes).toString('utf8'));}catch{return json({error:'JSON 无效'},400);}
  if(!b||Object.keys(b).sort().join(',')!=='agent,observedAt,reportId,status,summary,taskId'||!uuid.test(b.reportId)||!['GROK BOT','CODEX','HERMES','DEEPSEEK HARNESS'].includes(b.agent)||!['queued','running','blocked','completed','failed','cancelled'].includes(b.status)||typeof b.taskId!=='string'||b.taskId.length<1||b.taskId.length>160||typeof b.summary!=='string'||b.summary.length<1||b.summary.length>4000||typeof b.observedAt!=='string'||!Number.isFinite(Date.parse(b.observedAt))||Date.parse(b.observedAt)>Date.now()+30000)return json({error:'自报字段无效；不接受身份或权限参数'},400);
  const content=['浏览器状态自报 · 未核验','这不是签名服务上报，不证明 Agent 身份或任务实际执行。','提交标识：'+b.reportId,'自称来源：'+b.agent,'任务标识：'+b.taskId,'自报状态：'+b.status,'观察时间：'+new Date(b.observedAt).toISOString(),'接收时间：'+new Date().toISOString(),'说明：'+b.summary].join('\n');
  return append(request,env,b.reportId,'sourceCreate',{name:'浏览器自报 · '+b.agent+' · '+b.status,source:'公开浏览器状态自报 · 未核验',content});
 }
 if(p==='files'){
  const id=request.headers.get('x-upload-id');if(!uuid.test(id||''))return json({error:'上传标识无效'},400);
  const forwarded=new Request(new URL('/api/noor/files',url),request);
  return attach(request,env,await handleNoor(forwarded,env,owner,{appendOnly:true}),id);
 }
 if(p==='uploads/start'||/^uploads\/[a-f0-9-]{36}\/(parts\/[1-9][0-9]*|complete)$/.test(p)){
  const forwarded=new Request(new URL('/api/noor/'+p,url),request);
  const r=await handleNoor(forwarded,env,owner,{appendOnly:true});
  return p.endsWith('/complete')?attach(request,env,r,p.split('/')[1]):r;
 }
 return json({error:'公开入口不允许删除、覆盖、恢复、审批或其他修改'},403);
}catch{return json({error:'新增尚未完成；请保留提交标识后重试'},503);}}
