import {projectRounds} from '../../public/js/project-rounds.js';
import {agentDeliver,agentJobState,agentRegister} from '../../public/js/agent-work.js';
import {emptyPersonalWorkspace,createPersonalProject} from '../../public/js/personal-workspace.js';
import {strictPersonal} from '../../public/js/personal-schema.js';
import {createSource} from '../../public/js/workspace-model.js';
import {decide} from '../../public/js/workflow-model.js';
import {agentSpec} from '../../public/js/agent-spec.js';

// This migration is applied by the authenticated Worker setup, never by a request.
export const CONNECT_TEXT_SCHEMA = `
CREATE TABLE IF NOT EXISTS noor_workspaces (
  owner_id TEXT PRIMARY KEY NOT NULL,
  revision INTEGER NOT NULL DEFAULT 0,
  data TEXT NOT NULL,
  last_operation TEXT,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS noor_operations (
  owner_id TEXT NOT NULL,
  operation_id TEXT NOT NULL,
  request_hash TEXT NOT NULL,
  revision INTEGER NOT NULL,
  result TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (owner_id, operation_id)
);`;

const ROOT='/api/noor/connect/v1';
const PROJECT_ID='noor_connect_text';
const PROJECT_NAME='文字交接';
const LEGACY_PROJECT_ID='noor_connect_synthetic';
const isConnectProject=id=>id===PROJECT_ID||id===LEGACY_PROJECT_ID;
const isConnectJob=job=>job.projectId===PROJECT_ID&&['manual','upload'].includes(job.provenance)
  ||job.projectId===LEGACY_PROJECT_ID&&job.provenance==='synthetic';
const MAX_BODY=32*1024;
const MAX_DATA=1024*1024;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
class ConnectError extends Error {constructor(status,code,message,revision){super(message);this.status=status;this.code=code;this.revision=revision;}}
const fail=(status,code,message,revision)=>{throw new ConnectError(status,code,message,revision);};
const requireThat=(condition,status,code,message,revision)=>{if(!condition)fail(status,code,message,revision);};
const query=(db,sql,...args)=>db.prepare(sql).bind(...args);
const respond=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','x-content-type-options':'nosniff','vary':'Cookie'}});
const errorResponse=error=>respond({error:{code:error.code,message:error.message,...(error.revision===undefined?{}:{revision:error.revision})}},error.status);
const own=(object,keys)=>object&&typeof object==='object'&&!Array.isArray(object)&&Object.keys(object).length===keys.length&&keys.every(k=>Object.hasOwn(object,k));

function validUnicode(value){
  for(let i=0;i<value.length;i++){
    const code=value.charCodeAt(i);
    if(code>=0xd800&&code<=0xdbff){if(++i>=value.length)return false;const low=value.charCodeAt(i);if(low<0xdc00||low>0xdfff)return false;}
    else if(code>=0xdc00&&code<=0xdfff)return false;
  }
  return true;
}
function field(value,label,max,{required=true,trim=true}={}){
  requireThat(typeof value==='string'&&validUnicode(value)&&value.length<=max&&(!required||value.trim().length>0),400,'invalid_field',`${label}无效或超出长度限制`);
  return trim?value.trim():value;
}
function commonBody(body,keys){
  requireThat(own(body,['operationId','expectedRevision',...keys]),400,'invalid_body','请求字段不符合接口约定');
  requireThat(UUID.test(body.operationId)&&Number.isSafeInteger(body.expectedRevision)&&body.expectedRevision>=0,400,'invalid_body','操作标识或版本无效');
  return body;
}
async function parseBody(request){
  requireThat(/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''),415,'content_type','需要 JSON 请求');
  const declared=Number(request.headers.get('content-length'));
  if(Number.isFinite(declared)&&declared>MAX_BODY)fail(413,'body_too_large','文字请求超过 32 KiB');
  requireThat(request.body,400,'invalid_body','请求内容为空');
  const reader=request.body.getReader();let size=0;const chunks=[];
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_BODY)fail(413,'body_too_large','文字请求超过 32 KiB');chunks.push(value);}}
  catch(error){await reader.cancel().catch(()=>{});throw error;}
  const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
  try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}
  catch{fail(400,'invalid_json','请求必须是有效的 UTF-8 JSON');}
}
async function digest(value){
  const bytes=new TextEncoder().encode(value);
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  return [...new Uint8Array(hash)].map(v=>v.toString(16).padStart(2,'0')).join('');
}
export function checkConnectWorkspace(data){
  strictPersonal(data);
  // Keep the existing text-handoff document isolated from the main workspace.
  const jobs=data.agentWork?.jobs||[];
  const inputIds=new Set(jobs.flatMap(j=>j.inputs.map(i=>i.materialId)));
  const outputIds=new Set(jobs.flatMap(j=>j.deliveries.map(v=>v.fileId)));
  const reviewIds=new Set(jobs.flatMap(j=>j.deliveries.map(v=>v.approvalId)));
  requireThat(data.projects.length<=2&&data.projects.every(p=>isConnectProject(p.id)&&p.lifecycle==='active'&&p.name===(p.id===PROJECT_ID?PROJECT_NAME:'NOOR 合成文字验收'))&&
    jobs.length<=40&&jobs.every(j=>isConnectJob(j)&&j.externalTaskId===''&&j.taskUrl===''&&
      (j.provenance==='upload' ? (j.id.startsWith('ct_job_')||j.id.startsWith('ct_upload_'))&&j.inputs.length<=1 : j.agent==='CODEX'&&j.id.startsWith('ct_job_')&&j.inputs.length===1&&j.deliveries.length<=1))&&
    data.tasks.length===0&&data.workspace.plans.length===0&&data.workspace.handoffs.length===0&&
    data.workspace.materials.every(m=>m.id.startsWith('ct_input_')&&inputIds.has(m.id))&&
    data.workspace.references.every(r=>isConnectProject(r.projectId)&&inputIds.has(r.materialId))&&
    data.files.every(f=>isConnectProject(f.projectId)&&outputIds.has(f.id))&&
    data.approvals.every(a=>isConnectProject(a.projectId)&&reviewIds.has(a.id))&&
    data.activities.every(a=>isConnectProject(a.projectId)),409,'workspace_conflict','此存储已有其他工作区记录；文字交接接口已停止');
  return data;
}
async function current(db,ownerId,projectId=null){
  const row=await query(db,'SELECT revision,data FROM noor_workspaces WHERE owner_id=?',ownerId).first();
  if(!row)return {revision:0,data:emptyPersonalWorkspace()};
  requireThat(Number.isSafeInteger(row.revision)&&row.revision>=0,503,'storage_invalid','云端版本无效');
  return {revision:row.revision,data:(projectId?strictPersonal:checkConnectWorkspace)(JSON.parse(row.data))};
}
function belongs(job,projectId) {
  if (!projectId) return isConnectJob(job);
  return job.projectId===projectId && (job.id.startsWith('ct_job_') || job.id.startsWith('ct_upload_') || job.provenance==='upload' && job.id.startsWith('asset_upload_'));
}
const statuses={registered:'registered',review:'pending_review',approved:'confirmed',returned:'returned',outdated:'superseded'};
function stateStatus(data,job) {
  const status=statuses[agentJobState(data,job).key];
  requireThat(status,503,'storage_invalid','任务状态无效');
  return status;
}
async function stateDto(revision,data,projectId=null){
  const project=projectId ? data.projects.find(p=>p.id===projectId) : data.projects.find(p=>p.id===PROJECT_ID)||data.projects.find(p=>p.id===LEGACY_PROJECT_ID);
  if(projectId) requireThat(project,404,'not_found','项目不存在');
  const jobs=[];
  for(const job of data.agentWork?.jobs||[]){
    if(!belongs(job,projectId))continue;
    const ref=job.inputs.find(i=>i.materialId.startsWith('ct_input_'));
    const material=data.workspace.materials.find(m=>m.id===ref?.materialId);
    const input=material?.versions.find(v=>v.id===ref?.versionId);
    requireThat(material&&input||job.provenance==='upload'&&!ref,503,'storage_invalid','输入引用无效');
    const delivery=job.deliveries.at(-1);
    const file=data.files.find(f=>f.id===delivery?.fileId);
    const version=file?.versions.find(v=>v.id===delivery?.versionId);
    const approval=data.approvals.find(a=>a.id===delivery?.approvalId);
    requireThat(!delivery||file&&version&&approval,503,'storage_invalid','结果引用无效');
    jobs.push({id:job.id,title:job.title,agent:job.agent,provenance:job.provenance,status:stateStatus(data,job),createdAt:job.createdAt,
      input:input?{name:material.name,content:input.content,sha256:await digest(input.content)}:null,
      result:version?{fileId:file.id,versionId:version.id,name:file.name,content:version.content,summary:version.summary,sha256:await digest(version.content),...agentSpec(delivery),...(delivery.materialId ? {materialId:delivery.materialId,materialVersionId:delivery.materialVersionId} : {})}:null,
      review:approval?{id:approval.id,status:approval.status,decision:approval.status==='pending'?null:approval.status,comment:approval.comment||''}:null});
  }
  return {revision,project:project?{id:project.id,name:project.name}:null,jobs};
}
function jobFor(data,id,projectId,{delivered}={}){
  const job=data.agentWork?.jobs.find(j=>j.id===id&&belongs(j,projectId));
  requireThat(job,404,'not_found','任务不存在');
  if(delivered===false)requireThat(!job.deliveries.length,409,'already_delivered','此任务已有结果，请打开原审批');
  return job;
}
function applyMutation(data,path,body,now,projectId){
  if(projectId)requireThat(!projectRounds(data,projectId),409,'round_managed','请通过项目轮次处理交接');
  if(projectId)requireThat(data.projects.some(p=>p.id===projectId&&p.lifecycle==='active'),409,'project_closed','项目不存在或已归档');
  if(path==='/jobs'){
    const title=field(body.title,'任务标题',200),instruction=field(body.instruction,'任务文字',30000,{trim:false});
    requireThat(projectId || (data.agentWork?.jobs.length||0)<40,413,'workspace_limit','任务记录已达上限');
    if(!projectId&&!data.projects.some(p=>p.id===PROJECT_ID))createPersonalProject(data,{name:PROJECT_NAME,category:'个人项目',owner:'本人',description:'文字指令与交接记录',acceptance:'审阅提交的文字结果',stage:'文字交接',next:'登记文字任务',deadline:''},now,PROJECT_ID);
    const source=createSource(data,{name:title.length<=155?`${title} · 输入`:'指令正文',source:'手工登记',content:instruction},`ct_input_${body.operationId}`);
    const job=agentRegister(data,{agent:'CODEX',projectId:projectId||PROJECT_ID,title,externalTaskId:'',provenance:'manual',note:'',taskUrl:''},now,`ct_job_${body.operationId}`);
    // Each instruction is immutable and belongs to this job. A project-wide
    // reference would supersede unrelated pending reviews on every registration.
    job.inputs.push({materialId:source.id,versionId:source.currentVersionId});
  }else if(path.startsWith('/jobs/')&&path.endsWith('/result')){
    const job=jobFor(data,path.slice(6,-7),projectId,{delivered:false});
    agentDeliver(data,{jobId:job.id,name:field(body.name,'产物名称',160),content:field(body.content,'结果正文',30000,{trim:false}),summary:field(body.summary,'结果说明',1000),kind:'内容审核',question:'请核对本次文字结果。'},now,`ct_delivery_${body.operationId}`);
  }else if(path.startsWith('/reviews/')){
    const id=path.slice(9);
    const job=(data.agentWork?.jobs||[]).find(j=>belongs(j,projectId)&&j.deliveries.some(d=>d.approvalId===id));
    requireThat(job,404,'not_found','审批不存在');
    requireThat(['confirmed','returned'].includes(body.decision),400,'invalid_field','审批决定无效');
    const comment=field(body.comment,'审批意见',2000,{required:body.decision==='returned'});
    decide(data,id,body.decision,comment,now,`ct_decision_${body.operationId}`);
  }else fail(404,'not_found','接口不存在');
}
async function mutate(request,env,ownerId,path,projectId){
  const body=await parseBody(request);
  const fields=path==='/jobs'?['title','instruction']:path.startsWith('/jobs/')&&path.endsWith('/result')?['name','content','summary']:path.startsWith('/reviews/')?['decision','comment']:null;
  requireThat(fields,404,'not_found','接口不存在');commonBody(body,fields);
  // Include route and canonical field order so a reused operation ID cannot change meaning.
  const canonical={path,...(projectId?{projectId}:{}),operationId:body.operationId,expectedRevision:body.expectedRevision};for(const key of fields)canonical[key]=body[key];
  const requestHash=await digest(JSON.stringify(canonical));
  const seen=await query(env.DB,'SELECT request_hash,result FROM noor_operations WHERE owner_id=? AND operation_id=?',ownerId,body.operationId).first();
  if(seen){requireThat(seen.request_hash===requestHash,409,'operation_conflict','操作标识已用于其他内容');return respond(JSON.parse(seen.result));}
  const before=await current(env.DB,ownerId,projectId);
  requireThat(before.revision===body.expectedRevision,409,'revision_conflict','云端记录已变化，请刷新后重试',before.revision);
  const next=structuredClone(before.data);applyMutation(next,path,body,new Date().toISOString(),projectId);(projectId?strictPersonal:checkConnectWorkspace)(next);
  const serialized=JSON.stringify(next);
  requireThat(new TextEncoder().encode(serialized).length<=MAX_DATA,413,'workspace_limit','文字交接记录已达到容量上限');
  const result=await stateDto(before.revision+1,next,projectId),now=new Date().toISOString();
  const batch=[
    query(env.DB,'INSERT OR IGNORE INTO noor_workspaces(owner_id,revision,data,updated_at) VALUES(?,0,?,?)',ownerId,JSON.stringify(emptyPersonalWorkspace()),now),
    query(env.DB,'UPDATE noor_workspaces SET data=?,revision=revision+1,last_operation=?,updated_at=? WHERE owner_id=? AND revision=?',serialized,body.operationId,now,ownerId,before.revision),
    query(env.DB,'INSERT INTO noor_operations(owner_id,operation_id,request_hash,revision,result,created_at) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM noor_workspaces WHERE owner_id=? AND revision=? AND last_operation=?)',ownerId,body.operationId,requestHash,before.revision+1,JSON.stringify(result),now,ownerId,before.revision+1,body.operationId)
  ];
  let rows;
  try{rows=await env.DB.batch(batch);}catch{
    const again=await query(env.DB,'SELECT request_hash,result FROM noor_operations WHERE owner_id=? AND operation_id=?',ownerId,body.operationId).first();
    if(again){requireThat(again.request_hash===requestHash,409,'operation_conflict','操作标识已用于其他内容');return respond(JSON.parse(again.result));}
    fail(503,'storage_unavailable','保存未完成；原记录保留，请用同一操作重试');
  }
  if(rows[1]?.meta?.changes!==1||rows[2]?.meta?.changes!==1){
    const again=await query(env.DB,'SELECT request_hash,result FROM noor_operations WHERE owner_id=? AND operation_id=?',ownerId,body.operationId).first();
    if(again){requireThat(again.request_hash===requestHash,409,'operation_conflict','操作标识已用于其他内容');return respond(JSON.parse(again.result));}
    fail(409,'revision_conflict','云端版本冲突，原记录未被覆盖',(await current(env.DB,ownerId,projectId)).revision);
  }
  return respond(result);
}

export async function handleConnectText(request,env,{ownerId,csrfVerified,businessOwnerId}={}){
  try{
    requireThat(typeof ownerId==='string'&&ownerId.length>0&&ownerId.length<256,401,'not_authenticated','请先完成本人登录');
    requireThat(env?.DB&&typeof env.DB.prepare==='function'&&typeof env.DB.batch==='function',503,'storage_unavailable','文字交接存储尚未就绪');
    const url=new URL(request.url),path=url.pathname.slice(ROOT.length);
    const projectId=url.searchParams.get('projectId'), queue=url.search==='?view=queue';
    requireThat(url.pathname.startsWith(ROOT+'/')&&(!url.search||queue&&path==='/state'&&request.method==='GET'||
      businessOwnerId && [...url.searchParams.keys()].join()==='projectId' && /^[A-Za-z0-9_-]{1,128}$/.test(projectId||'')),404,'not_found','接口不存在');
    const scope=projectId?businessOwnerId:ownerId;
    let result;
    if(path==='/state'&&request.method==='GET'){
      const snapshot=await current(env.DB,scope,projectId);
      if(queue) return respond({jobs:(snapshot.data.agentWork?.jobs||[]).filter(isConnectJob).map(job=>({id:job.id,title:job.title,agent:job.agent,provenance:job.provenance,status:stateStatus(snapshot.data,job)}))});
      result=await stateDto(snapshot.revision,snapshot.data,projectId);
    } else {
      requireThat(request.method==='POST',405,'method_not_allowed','接口方法无效');
      requireThat(csrfVerified===true,403,'csrf_required','写入校验未通过');
      requireThat(path==='/jobs'||/^\/jobs\/[a-zA-Z0-9_-]{1,128}\/result$/.test(path)||/^\/reviews\/[a-zA-Z0-9_-]{1,128}$/.test(path),404,'not_found','接口不存在');
      const response=await mutate(request,env,scope,path,projectId);
      if(!businessOwnerId) return response;
      result=await response.json();
    }
    if(businessOwnerId){
      const projects=await query(env.DB,`SELECT json_extract(p.value,'$.id') AS id,json_extract(p.value,'$.name') AS name
        FROM noor_workspaces w,json_each(w.data,'$.projects') p WHERE w.owner_id=? ORDER BY CAST(p.key AS INTEGER)`,businessOwnerId).all();
      result.projects=projects.results;
    }
    return respond(result);
  }catch(error){
    if(error instanceof ConnectError)return errorResponse(error);
    if(error?.name==='WorkflowError'||/缺失|无效|审批|资料|项目|版本|重复|正文|内容|长度|请填写|不能|只支持/.test(error?.message||''))return errorResponse(new ConnectError(400,'validation_error',error.message));
    return errorResponse(new ConnectError(503,'storage_unavailable','服务暂不可用；已保存记录未删除'));
  }
}
