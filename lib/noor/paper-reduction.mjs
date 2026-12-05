import {authorizeAgent,readBody} from './agent-upload.mjs';
import {machineCommand,machineUpload,machineWorkspace} from './service.mjs';
import {BUSINESS_OWNER_ID,UploadError} from './upload-workspace.mjs';
import {READ_ONLY_MAINTENANCE} from './write-policy.mjs';
import {paperAttemptId,projectPaperAttempt,roundResults} from '../../public/js/project-rounds.js';
import {isPaperProject,paperFilename,paperOriginal} from '../../public/js/paper-reduction.js';
import {WorkflowError} from '../../public/js/workflow-model.js';
import {byteLength,decodeBytes,MAX_FILE_BYTES,validateFileBytes} from '../../public/js/local-files.js';

// Bot contract (existing Grok Bot Bearer token).
// GET queue finds eligible files. POST claim with {operationId,projectId,fileId,attemptId}.
// Submit to Xiezuogou once, and only when that claim returns shouldSubmit:true.
// POST task with xiezuogou_task_id, then POST complete with the same ID and
// either {name?,content} or {file:{name,mime,base64}}. Use a fresh operationId
// per write and reuse it when retrying that same write after a transport error.
// GET running can recover an existing task ID for polling. If the ID is unknown
// or Xiezuogou fails, POST fail with reason and never submit again automatically.
const maxCompleteBytes=Math.ceil(MAX_FILE_BYTES/3)*4+32768;
const actions={claim:'roundReductionClaim',task:'roundReductionTask',complete:'roundReductionComplete',fail:'roundReductionFail'};
const identity=['projectId','fileId','attemptId'];
const requestFields={
 claim:[],task:['xiezuogou_task_id'],complete:['xiezuogou_task_id','name','content','file'],fail:['reason']
};
const reply=(data,status=200)=>Response.json(data,{status,headers:{
 'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'
}});
function requireThat(value,status,code,message){
 if(!value)throw new UploadError(status,code,message);
}
const recordFor=(data,project)=>data.projectRounds?.find(record=>record.projectId===project.id);
const taskFor=(project,file)=>({
 projectId:project.id,projectName:project.name,fileId:file.id,
 versionId:file.paperReduction.versionId,attemptId:file.paperReduction.attemptId
});

function queue(data){
 const tasks=[];
 for(const project of data.projects){
  if(!isPaperProject(project)||project.lifecycle!=='active')continue;
  const record=recordFor(data,project);
  const file=data.files.find(item=>item.id===record?.finalFileId);
  const state=file?.paperReduction;
  if(state?.status==='reducing'&&!state.claimed&&!state.xiezuogou_task_id){
   tasks.push({...taskFor(project,file),round:record.finalRound});
  }
 }
 return tasks;
}

function running(data){
 const projects=new Map(data.projects.map(project=>[project.id,project]));
 return data.files.filter(file=>file.paperReduction?.status==='reducing'&&file.paperReduction.claimed).map(file=>({
  ...taskFor(projects.get(file.projectId),file),
  xiezuogou_task_id:file.paperReduction.xiezuogou_task_id
 }));
}

function claimSource(data,{projectId,fileId}){
 const project=data.projects.find(item=>item.id===projectId),record=recordFor(data,project);
 const original=paperOriginal(roundResults(data,record.rounds[record.finalRound-1]).find(row=>row.file?.id===fileId));
 const attachment=original.attachment;
 return attachment?
  {name:original.name,mime:attachment.mime,size:attachment.size,sha256:attachment.sha256,
   ...(attachment.fileId?{download:'/api/noor/files/'+encodeURIComponent(attachment.fileId)}:{base64:attachment.base64})}:
  {name:original.name,content:original.content};
}

async function prepareDraft(env,args,body,operationId){
 const hasFile=body.file!==undefined;
 requireThat(hasFile!==(body.content!==undefined),400,'bad_draft','content 与 file 二选一');
 const {data}=await machineWorkspace(env,BUSINESS_OWNER_ID);
 const {reduction}=projectPaperAttempt(data,args);
 const seen=await operation(env.DB,operationId);
 requireThat(reduction.claimed&&reduction.xiezuogou_task_id===args.xiezuogou_task_id&&
  (reduction.status==='reducing'||seen),409,'stale_task','写作狗任务与当前降重请求不匹配');
 if(!hasFile){
  const name=body.name??'降重稿.txt',content=body.content;
  requireThat(typeof name==='string'&&/\.(?:txt|md|tex)$/i.test(name)&&name.length<=160&&
   typeof content==='string'&&content.trim()&&byteLength(content)<=30000,400,'bad_draft','请提供有效稿名及最多 30,000 UTF-8 字节的正文');
  validateFileBytes(name,'text/plain',new TextEncoder().encode(content));
  return {name,content};
 }
 const file=body.file;
 requireThat(body.name===undefined&&file&&typeof file==='object'&&Object.keys(file).every(key=>['name','mime','base64'].includes(key))&&
  paperFilename(file.name)&&typeof file.mime==='string',400,'bad_file','降重稿须为 TXT、MD、TEX、DOCX 或 PDF');
 const bytes=decodeBytes(file.base64);
 validateFileBytes(file.name,file.mime,bytes,{allowOffice:true});
 const upload=await machineUpload(env,BUSINESS_OWNER_ID,{operationId:args.attemptId,name:file.name,mime:file.mime,bytes},{allowOffice:true});
 const receipt=await upload.json();
 requireThat(upload.ok,upload.status,'draft_upload_failed',receipt.error);
 return {name:file.name,attachment:receipt.attachment,...(receipt.content===undefined?{}:{content:receipt.content})};
}

function operation(db,id){
 return db.prepare('SELECT revision FROM noor_operations WHERE owner_id=? AND operation_id=?').bind(BUSINESS_OWNER_ID,id).first();
}

async function write(env,action,operationId,args){
 for(let i=0;i<3;i++){
  const saved=await operation(env.DB,operationId);
  const expectedRevision=saved?saved.revision-1:(await machineWorkspace(env,BUSINESS_OWNER_ID)).revision;
  const response=await machineCommand(env,BUSINESS_OWNER_ID,{operationId,expectedRevision,action,args},{roundAuthority:'reduction'});
  if(response.status===409&&!saved&&i<2&&(await machineWorkspace(env,BUSINESS_OWNER_ID)).revision!==expectedRevision)continue;
  return response;
 }
}

export async function handlePaperReduction(request,env,action){
 try{
  await authorizeAgent(request,env,'grok-bot');
  // Read and update the same D1 workspace as /api/noor/command.
  const db=env.DB;
  requireThat(db,503,'db_unbound','降重工作区暂不可用');
  const serviceEnv={...env,DB:db.withSession?.('first-primary')??db};
  if(request.method==='GET'&&['queue','running'].includes(action)){
   const {data}=await machineWorkspace(serviceEnv,BUSINESS_OWNER_ID);
   return action==='queue'?reply({queue:queue(data)}):reply({running:running(data)});
  }
  requireThat(Object.hasOwn(actions,action),404,'unknown_action','未知的降重入口');
  requireThat(request.method==='POST',405,'bad_method','降重回写仅接受 POST');
  requireThat(!READ_ONLY_MAINTENANCE,423,'maintenance','工作区正在只读维护');
  requireThat(request.headers.get('Content-Type')?.startsWith('application/json'),415,'json_required','需要 JSON 请求');
  const body=await readBody(request,action==='complete'?maxCompleteBytes:4096);
  const allowed=['operationId',...identity,...requestFields[action]];
  requireThat(body&&typeof body==='object'&&!Array.isArray(body)&&Object.keys(body).every(key=>allowed.includes(key))&&
   paperAttemptId(body.operationId)&&paperAttemptId(body.attemptId)&&[body.projectId,body.fileId].every(id=>typeof id==='string'&&/^[\w-]{1,128}$/.test(id)),
   400,'bad_fields','需要有效的 operationId、projectId、fileId 和 attemptId');
  const args=Object.fromEntries(identity.map(key=>[key,body[key]]));
  if(['task','complete'].includes(action)){
   requireThat(typeof body.xiezuogou_task_id==='string'&&body.xiezuogou_task_id.trim()&&body.xiezuogou_task_id.length<=200,
    400,'bad_task_id','需要有效的写作狗任务 ID');
   args.xiezuogou_task_id=body.xiezuogou_task_id;
  }
  if(action==='complete')Object.assign(args,await prepareDraft(serviceEnv,args,body,body.operationId));
  if(action==='fail')args.reason=body.reason??'';
  const response=await write(serviceEnv,actions[action],body.operationId,args);
  if(!response.ok)return response;
  const {data,result,replayed}=await response.json();
  if(action==='claim'){
   // A replay can confirm the claim was stored, but never grants another paid submission.
   return reply({ok:true,...result,shouldSubmit:!replayed,...(replayed?{}:{source:claimSource(data,args)})},replayed?200:201);
  }
  return reply({ok:true,...result,replayed});
 }catch(error){
  if(error instanceof UploadError)return reply({error:{code:error.code,message:error.message}},error.status);
  if(error instanceof WorkflowError||error.name==='FileValidationError')return reply({error:error.message},error.status??400);
  return reply({error:{code:'reduction_unavailable',message:'降重记录暂不可用'}},503);
 }
}
