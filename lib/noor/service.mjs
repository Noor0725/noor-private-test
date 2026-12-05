import {fileDisposition,issueOfficeLink,readLetterFile,signedPreviewMime} from './letter-preview.mjs';
import {assignProjectRound,changePaperReduction,decideProjectRound,startProjectRounds} from '../../public/js/project-rounds.js';
import {paperReductionSnapshot} from '../../public/js/paper-reduction.js';
import {READ_ONLY_MAINTENANCE} from './write-policy.mjs';
import {agentRegister,agentReport,agentLink,agentUpdate,agentRetry,agentAttach,agentDeliver,AGENT_COMMAND_FIELDS} from '../../public/js/agent-work.js';
import {createHash} from './bytes.mjs';
import {manifestReadable} from './manifest-offline.mjs';
import {buildManifest,MANIFEST_MAGIC} from '../../public/js/manifest-format.js';
import {handleMultipart} from './multipart.mjs';
import {emptyPersonalWorkspace,createPersonalProject,editPersonalProject,saveTask,registerTextArtifact,savePersonalVersion,submitVersion} from '../../public/js/personal-workspace.js';
import {createSource,updateSource,linkMaterial,setTemplate,recordHandoff,saveFileSource} from '../../public/js/workspace-model.js';
import {decide,WorkflowError} from '../../public/js/workflow-model.js';
import {strictPersonal,walk} from '../../public/js/personal-schema.js';
import {validateFileBytes,MAX_FILE_BYTES,MAX_CLOUD_FILES_BYTES,MAX_WORKSPACE_BYTES,roundDownloadName,validateRoundDownload,MAX_ROUND_DOWNLOAD_BYTES} from '../../public/js/local-files.js';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const fileId=/^f_[a-f0-9-]{36}$/;
class ApiError extends Error{constructor(status,message){super(message);this.status=status;}}
const ensure=(v,status,message)=>{if(!v)throw new ApiError(status,message);};
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Vary':'Cookie','Content-Type':'application/json; charset=utf-8'};
const json=(v,status=200)=>new Response(JSON.stringify(v),{status,headers});
const now=()=>new Date().toISOString();
const hash=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',typeof bytes==='string'?new TextEncoder().encode(bytes):bytes)),x=>x.toString(16).padStart(2,'0')).join('');
const stmt=(db,sql,...args)=>db.prepare(sql).bind(...args);
const reductionFields=['projectId','fileId','attemptId'];
const paperCommands={
 roundReductionClaim:reductionFields,
 roundReductionTask:[...reductionFields,'xiezuogou_task_id'],
 roundReductionComplete:[...reductionFields,'xiezuogou_task_id','name','content','attachment'],
 roundReductionFail:[...reductionFields,'reason'],
 roundReductionRetry:[...reductionFields,'confirmCost'],
 roundReductionDeliver:reductionFields
};
async function boundedBytes(request,max){const declared=Number(request.headers.get('content-length'));ensure(!declared||declared<=max,413,'请求超过应用容量上限');ensure(request.body,400,'请求内容为空');const reader=request.body.getReader(),bytes=new Uint8Array(max);let size=0;try{for(;;){const {done,value}=await reader.read();if(done)break;ensure(size+value.byteLength<=max,413,'请求超过应用容量上限');bytes.set(value,size);size+=value.byteLength;}}catch(e){await reader.cancel().catch(()=>{});throw e;}return bytes.subarray(0,size);}
async function bodyJson(request){ensure(request.headers.get('content-type')?.startsWith('application/json'),415,'需要 JSON 请求');try{const result=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await boundedBytes(request,MAX_WORKSPACE_BYTES+65536)));walk(result);return result;}catch(e){if(e instanceof ApiError)throw e;throw new ApiError(400,'请求 JSON 格式无效');}}
function only(o,allowed){ensure(o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>allowed.includes(k)),400,'包含未知字段');}
async function current(db,owner){const row=await stmt(db,'SELECT revision,data FROM noor_workspaces WHERE owner_id=?',owner).first();return row?{revision:row.revision,data:strictPersonal(JSON.parse(row.data))}:{revision:0,data:emptyPersonalWorkspace()};}
function attachment(row){return {fileId:row.file_id,name:row.name,mime:row.mime,size:row.size,sha256:row.sha256};}
async function ownFile(db,owner,id){ensure(typeof id==='string'&&fileId.test(id),404,'文件不存在');const row=await stmt(db,"SELECT * FROM noor_files WHERE owner_id=? AND file_id=? AND status='ready'",owner,id).first();ensure(row,404,'文件不存在或不可访问');return row;}
async function validateOwnedFiles(db,owner,data){const all=await stmt(db,"SELECT * FROM noor_files WHERE owner_id=? AND status='ready'",owner).all();const map=new Map(all.results.map(r=>[r.file_id,r]));for(const m of data.workspace.materials)for(const v of m.versions)if(v.attachment){const a=v.attachment,r=map.get(a.fileId);ensure(r&&Object.entries(attachment(r)).every(([k,v])=>a[k]===v),403,'资料文件归属或元数据不符');if(a.mime==='text/plain')ensure(r.content===v.content,400,'文字附件内容不符');}}
async function command(data,action,args,id,db,owner){only(args,({...AGENT_COMMAND_FIELDS,...paperCommands,roundStart:['projectId','brief'],roundAssign:['projectId','round','assignments','model','reasoningEffort'],roundIntake:['name','category','deadline','brief','assignments','model','reasoningEffort'],roundDecide:['projectId','round','decision','comment','fileId'],projectCreate:['name','category','owner','stage','next','deadline','description','acceptance'],projectEdit:['projectId','values'],taskSave:['projectId','id','title','owner','status'],artifactCreate:['projectId','name','content','summary'],versionCreate:['fileId','content','summary'],reviewSubmit:['fileId','versionId','kind','question'],reviewDecide:['approvalId','decision','comment'],sourceCreate:['name','source','content'],sourceVersion:['materialId','content','summary'],sourceFile:['materialId','name','source','summary','fileId','archiveShelf'],referenceSave:['materialId','versionId','projectId'],templateSave:['projectId','templateId'],handoffSave:['projectId','recipient','note'],preferences:['density','reducedMotion']})[action]||[]);const t=now(),uid=action+'-'+id;
 if(Object.hasOwn(paperCommands,action))return changePaperReduction(data,action,args,t,uid,id);
 const managed=data.projectRounds?.flatMap(record=>record.rounds.flatMap(round=>round.assignments.map(item=>item.jobId)))||[];
 if(args.jobId&&managed.includes(args.jobId))throw new ApiError(409,'轮次任务需要通过智能体交付接口推进');
 if(['versionCreate','reviewSubmit'].includes(action)&&managed.some(id=>data.agentWork.jobs.find(job=>job.id===id)?.deliveries.some(row=>row.fileId===args.fileId)))throw new ApiError(409,'请在下一轮提交新版本');
 switch(action){
 case 'agentReport':return agentReport(data,args,t,uid);
 case 'agentLink':return agentLink(data,args,t,uid);
 case 'agentRegister':return agentRegister(data,args,t,uid);
 case 'agentUpdate':return agentUpdate(data,args,t,uid);
 case 'agentRetry':return agentRetry(data,args,t,uid);
 case 'agentAttach':return agentAttach(data,args,t,uid);
 case 'agentDeliver':return agentDeliver(data,args,t,uid);
 case 'agentUpload':{const f=await ownFile(db,owner,args.fileId);const m=saveFileSource(data,{name:args.name,source:args.source,summary:args.summary,attachment:attachment(f),content:f.content??undefined},uid);return agentAttach(data,{jobId:args.jobId,materialId:m.id,versionId:m.currentVersionId},t,uid+'-link');}
 case 'roundStart':return startProjectRounds(data,args.projectId,args.brief,t);
 case 'roundAssign':return assignProjectRound(data,args,t,id);
 case 'roundIntake':{
  const projectId='NOOR-'+t.slice(0,4)+'-'+id;
  createPersonalProject(data,{name:args.name,category:args.category,deadline:args.deadline,description:args.brief,owner:'Grok Bot'},t,projectId);
  startProjectRounds(data,projectId,args.brief,t);
  return assignProjectRound(data,{...args,projectId,round:1},t,id);
 }
 case 'roundDecide':return decideProjectRound(data,args,t,uid,id);
 case 'projectCreate':return createPersonalProject(data,args,t,uid);
 case 'projectEdit':return editPersonalProject(data,args.projectId,args.values,t,uid);
 case 'taskSave':return saveTask(data,args,t,uid);
 case 'artifactCreate':return registerTextArtifact(data,args,t,uid);
 case 'versionCreate':return savePersonalVersion(data,args.fileId,args.content,args.summary,t,uid);
 case 'reviewSubmit':return submitVersion(data,args,t,uid);
 case 'reviewDecide':ensure(!data.projectRounds?.some(record=>record.rounds.some(round=>round.assignments.some(item=>data.agentWork.jobs.find(job=>job.id===item.jobId)?.deliveries.some(result=>result.approvalId===args.approvalId)))),409,'请在轮次信纸中统一审核本轮成果');decide(data,args.approvalId,args.decision,args.comment,t,uid);return {id:args.approvalId};
 case 'sourceCreate':return createSource(data,args,uid);
 case 'sourceVersion':return updateSource(data,args.materialId,args.content,args.summary,uid);
 case 'sourceFile':{const f=await ownFile(db,owner,args.fileId);return saveFileSource(data,{...args,attachment:attachment(f),content:f.content??undefined},uid);}
 case 'referenceSave':linkMaterial(data,args,t,uid);return {};
 case 'templateSave':setTemplate(data,args.projectId,args.templateId,t,uid);return {};
 case 'handoffSave':recordHandoff(data,args.projectId,args.recipient,args.note,t,uid);return {};
 case 'preferences':data.preferences={...data.preferences,...args};return {};
 default:throw new ApiError(400,'操作不存在');
 }
}
async function mutate(request,env,owner,restore,{roundAuthority='owner'}={}){const body=await bodyJson(request);only(body,restore?['operationId','expectedRevision','data','receiptId','confirmed']:['operationId','expectedRevision','action','args']);ensure(uuid.test(body.operationId)&&Number.isSafeInteger(body.expectedRevision)&&body.expectedRevision>=0,400,'操作标识或版本无效');if(!restore&&String(body.action).startsWith('round')){
  const allowed={agent:['roundAssign','roundIntake'],owner:['roundStart','roundDecide','roundReductionRetry','roundReductionDeliver'],
   reduction:['roundReductionClaim','roundReductionTask','roundReductionComplete','roundReductionFail']}[roundAuthority]??[];
  ensure(allowed.includes(body.action),403,'请使用该轮次操作的授权入口');
 }
 const requestHash=await hash(JSON.stringify(body));const seen=await stmt(env.DB,'SELECT * FROM noor_operations WHERE owner_id=? AND operation_id=?',owner,body.operationId).first();if(seen){ensure(seen.request_hash===requestHash,409,'操作标识已用于其他内容');return json({...await current(env.DB,owner),result:JSON.parse(seen.result),replayed:true});}
 const before=await current(env.DB,owner);ensure(before.revision===body.expectedRevision,409,'云端记录已在其他会话变化；请先保留当前表单，再刷新核对');const next=structuredClone(before.data);let result={};
 if(restore){ensure(roundAuthority==='owner'||!before.data.projectRounds?.length&&!body.data?.projectRounds?.length,403,'项目轮次备份仅由工作区所有者恢复');ensure(body.confirmed===true&&uuid.test(body.receiptId),400,'请先下载当前完整备份，并明确确认替换');const receipt=await stmt(env.DB,'SELECT * FROM noor_backup_receipts WHERE owner_id=? AND receipt_id=?',owner,body.receiptId).first();ensure(receipt&&!receipt.consumed&&receipt.revision===before.revision&&receipt.expires_at>Date.now(),409,'当前备份确认已过期，请重新预览与下载');strictPersonal(body.data);ensure(paperReductionSnapshot(before.data)===paperReductionSnapshot(body.data),409,'备份中的论文降重记录与当前记录不一致');for(const key of Object.keys(next))delete next[key];Object.assign(next,body.data);}
 else result=await command(next,body.action,body.args,body.operationId,env.DB,owner);
 strictPersonal(next);await validateOwnedFiles(env.DB,owner,next);const serialized=JSON.stringify(next),t=now();ensure(new TextEncoder().encode(serialized).length<=MAX_WORKSPACE_BYTES-256,413,'结构化记录超过 1 MiB 应用上限');
 await stmt(env.DB,'INSERT OR IGNORE INTO noor_workspaces(owner_id,revision,data,updated_at) VALUES(?,0,?,?)',owner,JSON.stringify(emptyPersonalWorkspace()),t).run();
 const guard='EXISTS(SELECT 1 FROM noor_workspaces WHERE owner_id=? AND revision=? AND last_operation=?)';const guardArgs=[owner,before.revision+1,body.operationId];
 const batch=[stmt(env.DB,'UPDATE noor_workspaces SET data=?,revision=revision+1,last_operation=?,updated_at=? WHERE owner_id=? AND revision=?',serialized,body.operationId,t,owner,before.revision),stmt(env.DB,`INSERT INTO noor_operations(owner_id,operation_id,request_hash,revision,result,created_at) SELECT ?,?,?,?,?,? WHERE ${guard}`,owner,body.operationId,requestHash,before.revision+1,JSON.stringify(result??{}),t,...guardArgs)];
 if(restore){batch.push(stmt(env.DB,`INSERT INTO noor_restore_history(owner_id,operation_id,revision,data,created_at) SELECT ?,?,?,?,? WHERE ${guard}`,owner,body.operationId,before.revision,JSON.stringify(before.data),t,...guardArgs));batch.push(stmt(env.DB,`UPDATE noor_backup_receipts SET consumed=1 WHERE owner_id=? AND receipt_id=? AND ${guard}`,owner,body.receiptId,...guardArgs));}
 let rows;try{rows=await env.DB.batch(batch);}catch{const again=await stmt(env.DB,'SELECT * FROM noor_operations WHERE owner_id=? AND operation_id=?',owner,body.operationId).first();if(again&&again.request_hash===requestHash)return json({...await current(env.DB,owner),result:JSON.parse(again.result),replayed:true});throw new ApiError(503,'保存暂未完成；原记录保留，请使用同一操作重试');}
 if(!rows[0].meta.changes){const again=await stmt(env.DB,'SELECT * FROM noor_operations WHERE owner_id=? AND operation_id=?',owner,body.operationId).first();if(again&&again.request_hash===requestHash)return json({...await current(env.DB,owner),result:JSON.parse(again.result),replayed:true});throw new ApiError(409,'云端版本冲突，原记录未被覆盖；请刷新核对');}
 return json({revision:before.revision+1,data:next,result:result??{},replayed:false});
}
async function upload(request,env,owner,appendOnly=false,allowRoundDownload=false,{allowOffice=false}={}){const op=request.headers.get('x-upload-id');ensure(uuid.test(op),400,'上传标识无效');let name;try{name=decodeURIComponent(request.headers.get('x-file-name')||'');}catch{throw new ApiError(400,'文件名无效');}const restricted=roundDownloadName(name);ensure(!restricted||allowRoundDownload,403,'该附件需由工作区所有者恢复');const bytes=await boundedBytes(request,restricted?MAX_ROUND_DOWNLOAD_BYTES:MAX_FILE_BYTES),checked=restricted?validateRoundDownload(name,bytes):validateFileBytes(name,request.headers.get('content-type')||'',bytes,{allowOffice}),sha=await hash(bytes),id='f_'+op;
 const duplicate=await stmt(env.DB,"SELECT * FROM noor_files WHERE owner_id=? AND sha256=? AND name=? AND mime=? AND size=? AND status='ready'",owner,sha,name,checked.mime,bytes.length).first();if(duplicate&&!appendOnly)return json({attachment:attachment(duplicate),content:duplicate.content??undefined,replayed:true});
 let row=await stmt(env.DB,'SELECT * FROM noor_files WHERE owner_id=? AND file_id=?',owner,id).first();if(appendOnly&&row)ensure(row.object_key.startsWith((await hash(owner))+'/public/'),409,'公开上传不能覆盖已有文件');if(row)ensure(row.sha256===sha&&row.name===name&&row.mime===checked.mime,409,'上传标识已用于其他文件');
 const key=(await hash(owner))+(appendOnly?'/public/':'/')+id+'/'+sha;
 if(!row){await stmt(env.DB,'INSERT OR IGNORE INTO noor_files(owner_id,file_id,object_key,name,mime,size,sha256,content,status,created_at) SELECT ?,?,?,?,?,?,?,?,\'pending\',? WHERE (SELECT COALESCE(SUM(size),0) FROM noor_files WHERE owner_id=?) + ? <= ?',owner,id,key,name,checked.mime,bytes.length,sha,checked.content??null,now(),owner,bytes.length,MAX_CLOUD_FILES_BYTES).run();row=await stmt(env.DB,'SELECT * FROM noor_files WHERE owner_id=? AND file_id=?',owner,id).first();ensure(row,413,'文件历史与待绑定文件已达到 100 MiB 候选上限');ensure(row.sha256===sha&&row.name===name,409,'上传标识冲突');}
 if(row.status!=='ready'){try{await env.BUCKET.put(row.object_key,bytes,{httpMetadata:{contentType:checked.mime}});await stmt(env.DB,"UPDATE noor_files SET status='ready' WHERE owner_id=? AND file_id=? AND sha256=?",owner,id,sha).run();}catch{throw new ApiError(503,'文件尚未保存完整，工作区未改变；请用同一上传重试');}}
 return json({attachment:attachment(row),content:checked.content,replayed:false});
}

// Internal service methods: only server-side authenticated adapters may call
// these. No request Origin or platform user header is forged or bypassed.
export async function machineWorkspace(env,owner){return current(env.DB,owner);}
export async function machineUpload(env,owner,{operationId,name,bytes,mime='text/plain'},options){
 try{if(READ_ONLY_MAINTENANCE)throw new ApiError(423,'只读维护中');
  const request=new Request('https://internal.invalid/files',{method:'POST',headers:{'X-Upload-Id':operationId,'X-File-Name':encodeURIComponent(name),'Content-Type':mime},body:bytes});
  return await upload(request,env,owner,false,false,options);
 }catch(error){return json({error:'机器文件操作未完成'},error instanceof ApiError?error.status:400);}
}
export async function machineCommand(env,owner,body,options){
 try{if(READ_ONLY_MAINTENANCE)throw new ApiError(423,'只读维护中');
  const request=new Request('https://internal.invalid/command',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  return await mutate(request,env,owner,false,{roundAuthority:options?.roundAuthority||'none'});
 }catch(error){return json({error:error instanceof ApiError||error instanceof WorkflowError?error.message:'机器任务操作未完成'},error.status??400);}
}
export async function handleNoor(request,env,owner,options={}){try{
 ensure(typeof owner==='string'&&owner.length>0&&owner.length<256,401,'请使用 ChatGPT 登录');const readOnly=READ_ONLY_MAINTENANCE||options.readOnly===true;ensure(!readOnly||['GET','HEAD'].includes(request.method),423,'只读维护中，所有写入已暂停；原记录保持不变');ensure(env.DB&&env.BUCKET,503,'云端存储尚未就绪');const url=new URL(request.url),path=url.pathname.replace(/^\/api\/noor\/?/,'');
 ensure(['GET','HEAD','POST'].includes(request.method),405,'不支持此方法');
 if(request.method==='POST'){ensure(request.headers.get('origin')===url.origin&&request.headers.get('x-noor-request')==='1'&&request.headers.get('sec-fetch-site')!=='cross-site',403,'跨来源写入已拒绝');}
 if(path.startsWith('uploads/'))return await handleMultipart(request,env,owner,path,{appendOnly:options.appendOnly===true});
 if(path==='state'&&request.method==='GET')return json({...await current(env.DB,owner),authenticated:true,maintenanceReadOnly:readOnly,limits:{fileBytes:MAX_FILE_BYTES,filesBytes:MAX_CLOUD_FILES_BYTES,recordBytes:MAX_WORKSPACE_BYTES,multipartFileBytes:50*1024*1024,multipartPartBytes:5*1024*1024}});
 if(path==='maintenance-backup'&&request.method==='GET'&&readOnly){
  const snapshot=await current(env.DB,owner);await validateOwnedFiles(env.DB,owner,snapshot.data);
  const stream=manifestReadable(snapshot.data,async a=>{const f=await ownFile(env.DB,owner,a.fileId),object=await env.BUCKET.get(f.object_key);ensure(object,503,'备份文件暂不可读取');return object.body;});
  return new Response(stream,{headers:{'Content-Type':'application/octet-stream','Content-Disposition':`attachment; filename="NOOR-maintenance-r${snapshot.revision}.noor2"`,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Vary':'Cookie','Content-Security-Policy':"default-src 'none'; sandbox"}});
 }
 if(path==='files/lookup'&&request.method==='POST'){
  const wanted=await bodyJson(request);only(wanted,['name','mime','size','sha256']);ensure(typeof wanted.sha256==='string'&&/^[a-f0-9]{64}$/.test(wanted.sha256)&&typeof wanted.name==='string'&&typeof wanted.mime==='string'&&Number.isSafeInteger(wanted.size),400,'文件查找字段无效');
  const f=await stmt(env.DB,"SELECT * FROM noor_files WHERE owner_id=? AND name=? AND mime=? AND size=? AND sha256=? AND status='ready'",owner,wanted.name,wanted.mime,wanted.size,wanted.sha256).first();if(!f)return json({attachment:null});
  const object=await env.BUCKET.get(f.object_key);ensure(object,503,'已存文件暂不可读取');const digest=createHash('sha256');let size=0;for await(const bytes of object.body){size+=bytes.length;ensure(size<=f.size,503,'已存文件长度不符');digest.update(bytes);}ensure(size===f.size&&digest.digest('hex')===f.sha256,503,'已存文件校验不符');return json({attachment:attachment(f)});
 }
 if(path.startsWith('backup-stream/')&&request.method==='GET'){
  const receiptId=path.slice(14);ensure(uuid.test(receiptId),404,'备份不存在');const receipt=await stmt(env.DB,'SELECT * FROM noor_backup_receipts WHERE owner_id=? AND receipt_id=?',owner,receiptId).first();ensure(receipt&&!receipt.consumed&&receipt.expires_at>Date.now(),409,'备份确认已过期');const snapshot=await current(env.DB,owner);ensure(snapshot.revision===receipt.revision,409,'工作区版本已变化，请重新导出');await validateOwnedFiles(env.DB,owner,snapshot.data);
  const manifest=buildManifest(snapshot.data),length=new TextEncoder().encode(MANIFEST_MAGIC).length+4+new TextEncoder().encode(JSON.stringify(manifest)).length+manifest.files.reduce((n,f)=>n+f.size,0);
  const body=manifestReadable(snapshot.data,async a=>{const f=await ownFile(env.DB,owner,a.fileId),object=await env.BUCKET.get(f.object_key);ensure(object,503,'备份文件暂不可读取');return object.body;});
  return new Response(body,{headers:{'Content-Type':'application/octet-stream','Content-Length':String(length),'Content-Disposition':`attachment; filename="NOOR-full-v2-r${snapshot.revision}.noor2"`,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Vary':'Cookie','Content-Security-Policy':"default-src 'none'; sandbox"}});
 }
 if(path==='command'&&request.method==='POST')return await mutate(request,env,owner,false,{roundAuthority:options.roundAuthority});
 if(path==='restore'&&request.method==='POST')return await mutate(request,env,owner,true,{roundAuthority:options.roundAuthority});
 if(path==='files'&&request.method==='POST')return await upload(request,env,owner,options.appendOnly===true,options.roundAuthority==='owner');
 const officeGrant=/^files\/(f_[a-f0-9-]{36})\/office-preview$/.exec(path);
 if(officeGrant&&request.method==='POST')return await issueOfficeLink(request,env.DB,owner,await ownFile(env.DB,owner,officeGrant[1]));
 if(path.startsWith('files/')&&['GET','HEAD'].includes(request.method)){const f=await ownFile(env.DB,owner,path.slice(6));
  if(url.searchParams.get('view')==='letter'){
   const mime=signedPreviewMime(f)==='application/pdf'?'application/pdf':f.mime;
   if(['application/pdf','video/mp4','image/png','image/jpeg','image/webp'].includes(mime))return await readLetterFile(request,env.BUCKET,f,mime);
  }
  const object=await env.BUCKET.get(f.object_key);ensure(object,503,'文件暂不可读取，记录保留');const inline=url.searchParams.get('preview')==='1'&&f.mime.startsWith('image/');return new Response(request.method==='HEAD'?null:object.body,{headers:{'Content-Type':f.mime,'Content-Length':String(f.size),'Content-Disposition':fileDisposition(inline?'inline':'attachment',f.name),'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox",'Vary':'Cookie','ETag':'"'+f.sha256+'"'}});}
 if(path==='backup'&&request.method==='POST'){const body=await bodyJson(request);only(body,['expectedRevision']);const snapshot=await current(env.DB,owner);ensure(snapshot.revision===body.expectedRevision,409,'记录已变化，请重新预览后备份');const receiptId=crypto.randomUUID();await stmt(env.DB,'INSERT INTO noor_backup_receipts(owner_id,receipt_id,revision,expires_at) VALUES(?,?,?,?)',owner,receiptId,snapshot.revision,Date.now()+30*60*1000).run();return json({...snapshot,receiptId});}
 throw new ApiError(404,'接口不存在');
 }catch(error){if(error instanceof ApiError)return json({error:error.message},error.status);if(error instanceof WorkflowError||error.name==='FileValidationError'||/字段|版本|审批|资料|项目|文字|图片|文件|PNG|JPEG|WebP|PDF|内容|备份|长度|容量|上限|必须|重复|请选择|请填写|来源|交接|操作/.test(error.message||''))return json({error:error.message},error.status??400);return json({error:'服务暂不可用；已保存记录未删除，请稍后重试'},503);}}
