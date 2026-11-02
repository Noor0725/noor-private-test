// Narrow, temporary synthetic-task interface. No browser identity or Origin is
// asserted. Requests are authenticated before any privileged business action.
import {createHash,createHmac,timingSafeEqual} from 'node:crypto';
import {PUBLIC_WORKSPACE_OWNER as owner} from './public-owner.mjs';
import {machineWorkspace,machineUpload,machineCommand} from './service.mjs';
import {READ_ONLY_MAINTENANCE} from './write-policy.mjs';

const PREFIX='/api/noor/agent/v1/';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const ID=/^[a-zA-Z0-9_-]{1,128}$/;
const HEX=/^[a-f0-9]{64}$/;
const LIMIT=32*1024;
const digest=b=>createHash('sha256').update(b).digest('hex');
const out=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
const fail=(status)=>out({error:'request not completed'},status);

function validGrant(raw,role,now){
 let g;try{g=JSON.parse(raw);}catch{return null;}
 if(!g || Object.keys(g).sort().join(',')!=='expiresAt,fileName,fileSha256,fileSize,grantId,jobId,key,projectId,role,validFrom' || g.role!==role || !UUID.test(g.grantId||'') || !ID.test(g.projectId||'') || !ID.test(g.jobId||'') || !HEX.test(g.key||'') || !HEX.test(g.fileSha256||'') || !Number.isSafeInteger(g.fileSize) || g.fileSize<1 || g.fileSize>LIMIT || !/^NOOR-HC-[a-zA-Z0-9_-]{1,100}\.txt$/.test(g.fileName||'') || !Number.isSafeInteger(g.validFrom) || !Number.isSafeInteger(g.expiresAt) || g.expiresAt<=g.validFrom || g.expiresAt-g.validFrom>7200000 || now<g.validFrom || now>=g.expiresAt)return null;
 return g;
}
function grantFrom(env,role,now){
 if(!['hermes','codex'].includes(role))return null;
 const hermes=validGrant(env.NOOR_MACHINE_HERMES_GRANT,'hermes',now),codex=validGrant(env.NOOR_MACHINE_CODEX_GRANT,'codex',now);
 if(!hermes||!codex||hermes.grantId===codex.grantId||hermes.key===codex.key)return null;
 for(const k of ['projectId','jobId','fileName','fileSha256','fileSize','validFrom','expiresAt'])if(hermes[k]!==codex[k])return null;
 return role==='hermes'?hermes:codex;
}

async function bytesOf(request){
 const length=Number(request.headers.get('content-length'));if(length>LIMIT)throw Object.assign(Error(),{status:413});
 if(!request.body)return Buffer.alloc(0);
 const reader=request.body.getReader(),chunks=[];let n=0;
 for(;;){const {value,done}=await reader.read();if(done)break;n+=value.byteLength;if(n>LIMIT){await reader.cancel();throw Object.assign(Error(),{status:413});}chunks.push(value);}
 return Buffer.concat(chunks,n);
}

async function claimNonce(db,g,nonce,now){
 await db.prepare('CREATE TABLE IF NOT EXISTS noor_machine_nonces (grant_id TEXT NOT NULL, nonce TEXT NOT NULL, used_at INTEGER NOT NULL, PRIMARY KEY(grant_id,nonce))').bind().run();
 const columns=(await db.prepare('PRAGMA table_info(noor_machine_nonces)').bind().all()).results;
 if(columns.length!==3 || columns[0]?.name!=='grant_id'||columns[0]?.type!=='TEXT'||columns[0]?.notnull!==1||columns[0]?.pk!==1 || columns[1]?.name!=='nonce'||columns[1]?.type!=='TEXT'||columns[1]?.notnull!==1||columns[1]?.pk!==2 || columns[2]?.name!=='used_at'||columns[2]?.type!=='INTEGER'||columns[2]?.notnull!==1||columns[2]?.pk!==0)throw Error('nonce schema mismatch');
 const r=await db.prepare('INSERT OR IGNORE INTO noor_machine_nonces(grant_id,nonce,used_at) SELECT ?,?,? WHERE (SELECT COUNT(*) FROM noor_machine_nonces WHERE grant_id=?)<100').bind(g.grantId,nonce,now,g.grantId).run();
 return r.meta.changes===1;
}

async function scopedJob(env,g){
 const state=await machineWorkspace(env,owner), job=state.data.agentWork?.jobs?.find(j=>j.id===g.jobId&&j.projectId===g.projectId&&j.provenance==='synthetic');
 return job?{...state,job}:null;
}

// Rebuild the original expectedRevision for idempotent replay, otherwise use
// current revision. No global workspace state or revision is sent to the caller.
async function commit(env,action,args,operationId){
 for(let i=0;i<3;i++){
  const existing=await env.DB.prepare('SELECT revision FROM noor_operations WHERE owner_id=? AND operation_id=?').bind(owner,operationId).first();
  const state=await machineWorkspace(env,owner);
  const expectedRevision=existing ? existing.revision-1 : state.revision;
  const response=await machineCommand(env,owner,{operationId,expectedRevision,action,args});
  if(response.status===409&&!existing&&i<2)continue;
  return response;
 }
 return fail(409);
}

async function priorOperation(env,action,args,operationId){
 const saved=await env.DB.prepare('SELECT revision,request_hash FROM noor_operations WHERE owner_id=? AND operation_id=?').bind(owner,operationId).first();
 if(!saved)return false;
 const body={operationId,expectedRevision:saved.revision-1,action,args};
 return saved.request_hash===digest(Buffer.from(JSON.stringify(body)))?true:'conflict';
}

function scopedInput(state,g){
 const input=state.job.inputs.at(-1),material=state.data.workspace.materials.find(m=>m.id===input?.materialId);
 const version=material?.versions.find(v=>v.id===input?.versionId),a=version?.attachment;
 return a&&a.name===g.fileName&&a.size===g.fileSize&&a.sha256===g.fileSha256?{material,version,a}:null;
}

function scopedResult(state){
 const delivery=state.job.deliveries.at(-1),file=state.data.files.find(f=>f.id===delivery?.fileId&&f.projectId===state.job.projectId);
 const version=file?.versions.find(v=>v.id===delivery?.versionId),review=state.data.approvals.find(a=>a.id===delivery?.approvalId&&a.fileId===file?.id&&a.versionId===version?.id);
 return version&&review?{file,version,review}:null;
}

export async function handleMachineV1(request,env,{now=Date.now()}={}){
 try{
  if(READ_ONLY_MAINTENANCE)return fail(423);
  if(!env?.DB||!env?.BUCKET)return fail(503);
  const url=new URL(request.url),path=url.pathname;
  if(url.search || !path.startsWith(PREFIX))return fail(404);
  const endpoint=path.slice(PREFIX.length),role=request.headers.get('x-noor-machine-role'),g=grantFrom(env,role,now);
  if(!g)return fail(401);
  const allowed=(role==='hermes'&&((request.method==='POST'&&endpoint==='input')||(request.method==='GET'&&endpoint==='result'))) || (role==='codex'&&((request.method==='GET'&&endpoint==='input')||(request.method==='POST'&&endpoint==='result')));
  if(!allowed)return fail(403);
  const ts=request.headers.get('x-noor-machine-time'),nonce=request.headers.get('x-noor-machine-nonce'),op=request.headers.get('x-noor-machine-operation'),sig=request.headers.get('x-noor-machine-signature');
  if(!/^\d{13}$/.test(ts||'')||Math.abs(now-Number(ts))>60000||!UUID.test(nonce||'')||!UUID.test(op||'')||!/^v1=[a-f0-9]{64}$/.test(sig||''))return fail(401);
  const body=await bytesOf(request),canonical=[request.method,path,role,ts,nonce,op,digest(body)].join('\n');
  const expected='v1='+createHmac('sha256',Buffer.from(g.key,'hex')).update(canonical).digest('hex');
  if(!timingSafeEqual(Buffer.from(sig),Buffer.from(expected)))return fail(401);
  const state=await scopedJob(env,g);if(!state)return fail(403);
  if(!await claimNonce(env.DB,g,nonce,now))return fail(409);
  if(role==='hermes'&&endpoint==='input'){
   if(body.length!==g.fileSize||digest(body)!==g.fileSha256)return fail(400);
   const args={jobId:g.jobId,fileId:'f_'+op,name:g.fileName,source:'合成测试 · Hermes',summary:'限定任务合成附件'};
   const prior=await priorOperation(env,'agentUpload',args,op);if(prior==='conflict'||(state.job.deliveries.length&&!prior))return fail(409);
   const uploaded=await machineUpload(env,owner,{operationId:op,name:g.fileName,bytes:body});if(!uploaded.ok)return fail(uploaded.status);
   const a=(await uploaded.json()).attachment;if(a?.fileId!=='f_'+op||a.sha256!==g.fileSha256||a.size!==g.fileSize)return fail(409);
   const r=await commit(env,'agentUpload',args,op);
   if(!r.ok)return fail(r.status);
   const saved=await r.json();if(saved.result?.id!==g.jobId||saved.result?.projectId!==g.projectId)return fail(409);
   const input=scopedInput({job:saved.result,data:saved.data},g);if(!input||input.a.fileId!==a.fileId)return fail(409);
   return out({jobId:g.jobId,projectId:g.projectId,fileId:a.fileId,materialId:input.material.id,versionId:input.version.id,size:a.size,sha256:a.sha256});
  }
  if(role==='codex'&&endpoint==='input'){
   if(body.length)return fail(400);const input=scopedInput(state,g);if(!input)return fail(404);
   const row=await env.DB.prepare("SELECT * FROM noor_files WHERE owner_id=? AND file_id=? AND status='ready'").bind(owner,input.a.fileId).first();
   if(!row||row.sha256!==g.fileSha256||row.size!==g.fileSize)return fail(409);
   const object=await env.BUCKET.get(row.object_key);if(!object)return fail(503);
   const copy=Buffer.from(await new Response(object.body).arrayBuffer());if(copy.length!==g.fileSize||digest(copy)!==g.fileSha256)return fail(503);
   return new Response(copy,{headers:{'Content-Type':'text/plain','Content-Length':String(copy.length),'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Noor-File-Id':row.file_id,'X-Noor-Sha256':g.fileSha256}});
  }
  if(role==='codex'&&endpoint==='result'){
   if(!scopedInput(state,g))return fail(409);let data;try{data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(body));}catch{return fail(400);}
   if(!data||Object.keys(data).sort().join(',')!=='content' || typeof data.content!=='string' || !data.content.trim() || data.content.length>10000)return fail(400);
   const args={jobId:g.jobId,name:'NOOR-HC 合成验算结果',content:data.content,summary:'合成测试结果待核验',kind:'内容审核',question:'请人工核对'};
   const prior=await priorOperation(env,'agentDeliver',args,op);if(prior==='conflict'||(state.job.deliveries.length&&!prior))return fail(409);
   const r=await commit(env,'agentDeliver',args,op);
   if(!r.ok)return fail(r.status);const saved=await r.json();if(saved.result?.id!==g.jobId||saved.result?.projectId!==g.projectId)return fail(409);
   const result=scopedResult({job:saved.result,data:saved.data});if(!result)return fail(409);
   return out({jobId:g.jobId,projectId:g.projectId,fileId:result.file.id,versionId:result.version.id,approvalId:result.review.id,status:result.review.status});
  }
  if(role==='hermes'&&endpoint==='result'){
   if(body.length)return fail(400);const result=scopedResult(state);if(!result)return fail(404);
   return out({jobId:g.jobId,projectId:g.projectId,fileId:result.file.id,versionId:result.version.id,approvalId:result.review.id,status:result.review.status,content:result.version.content});
  }
  return fail(404);
 }catch(error){return fail(error?.status===413?413:503);}
}
