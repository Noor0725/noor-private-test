import {UPLOAD_IDENTITIES} from '../../public/js/upload-contract.js';
import {previewTypes,supporting} from '../../public/js/order-policy.js';
import {addEvent} from '../../public/js/workflow-model.js';
import {projectRounds,roundInputsChanged} from '../../public/js/project-rounds.js';
import {checkConnectWorkspace} from './connect-text.mjs';
import {CONNECT_OWNER_ID} from './connect-auth.mjs';
import {agentDeliver, agentJobState} from '../../public/js/agent-work.js';
import {readWorkspace} from './workspace-store.mjs';
import {createPersonalProject} from '../../public/js/personal-workspace.js';
import {strictPersonal} from '../../public/js/personal-schema.js';
import {createSource, linkMaterial, saveFileSource} from '../../public/js/workspace-model.js';
import {validateFileBytes, roundDownloadName, validateRoundDownload, MAX_CLOUD_FILES_BYTES} from '../../public/js/local-files.js';
import {READ_ONLY_MAINTENANCE} from './write-policy.mjs';
import {agentSpec} from '../../public/js/agent-spec.js';

export const BUSINESS_OWNER_ID = CONNECT_OWNER_ID + '#business';
export const GLOBAL_TEXT_PROJECT = 'noor_connect_text';
const safeId = /^[a-zA-Z0-9_-]{1,128}$/;
export class UploadError extends Error {
  constructor(status,code,message){super(message);this.status=status;this.code=code;}
}
const bad = (status,code,message) => {throw new UploadError(status,code,message);};
export function workspaceIntent(body, target, projectId) {
  const visibility = body.visibility ?? 'private';
  if (!['private','workspace'].includes(visibility)) bad(400,'bad_visibility','visibility 无效');
  if (visibility === 'private') {
    if (body.projectName !== undefined || body.jobId !== undefined || body.round !== undefined || body.role !== undefined || body.host !== undefined) bad(400,'visibility_required','关联工作区须明确指定 visibility 为 workspace');
    return null;
  }
  if (body.projectId!=null && (typeof body.projectId!=='string'||!projectId)) bad(400,'bad_project','无效的业务项目 ID');
  if (projectId && (!safeId.test(projectId) || ['noor_connect_text','noor_connect_synthetic'].includes(projectId))) bad(400,'bad_project','无效的业务项目 ID');
  if (body.projectName !== undefined && (!projectId || typeof body.projectName !== 'string' || !body.projectName.trim() || body.projectName.trim().length > 160)) bad(400,'bad_project_name','同步项目须提供项目 ID 和有效名称');
  if (body.jobId !== undefined && (target === 'library' || typeof body.jobId !== 'string' || !safeId.test(body.jobId))) bad(400,'bad_job','无效的交接任务 ID');
  const {role,host}=body;
  if (role!==undefined && (!['main','preview'].includes(role)||body.round===undefined||!body.file)) bad(400,'bad_role','轮次文件类型应为 main 或 preview');
  if (host!==undefined && (!['grok','mac'].includes(host)||body.round===undefined)) bad(400,'bad_host','请选择本轮执行设备');
  if (body.round!==undefined&&(!Number.isSafeInteger(body.round)||body.round<1||target!=='artifact'||!projectId||(!body.jobId&&!role))) bad(400,'bad_round','轮次成果须提供 projectId、round 和 jobId');
  return {visibility, projectName:body.projectName?.trim() || '', jobId:body.jobId ?? '',...(body.round===undefined?{}:{round:body.round}),
    ...(role?{role}:{}),...(host?{host}:{})};
}

function ensureProject(data, id, name, at, global) {
  const p = data.projects.find(project=>project.id === id);
  if (p) {
    if (p.lifecycle !== 'active') bad(409,'project_closed','项目已结束');
    if (name && p.name !== name) bad(409,'project_conflict','现有项目名称与提交不符');
    return;
  }
  if (!name && !global) bad(404,'unknown_project','项目不存在；首次同步须提供 projectName');
  createPersonalProject(data,{name:global?'文字交接':name,category:'个人项目',owner:'本人'},at,id);
}

function deliveryJob(data, input, agent, pid, id, at) {
  const prefix = input.target === 'handoff' ? 'ct_upload_' : 'asset_upload_';
  const reference = input.workspace.jobId;
  data.agentWork ??= {schema:1,jobs:[]};
  let job = data.agentWork.jobs.find(x=>x.id===reference && x.projectId===pid);
  if (reference) {
    if (!job) bad(404,'unknown_job','项目中没有该任务');
    const manual = job.id.startsWith('ct_job_') && input.target==='handoff';
    if (!(job.id.startsWith(prefix) || manual)) bad(409,'job_target_mismatch','任务去向不匹配');
    if (job.provenance==='upload' && job.agent!==UPLOAD_IDENTITIES[agent].identity) bad(409,'job_agent_mismatch','此任务属于另一个智能体');
    if (job.provenance!=='upload' && (!manual || job.provenance!=='manual' || job.deliveries.length)) bad(409,'job_conflict','此任务已有其他来源的结果');
    if (job.deliveries.length) {
      if (!['returned','outdated'].includes(agentJobState(data,job).key)) bad(409,'job_not_returned','当前版本尚未退回或已确认');
      job.attempt++;
    }
    job.agent=UPLOAD_IDENTITIES[agent].identity;
    job.provenance='upload';
  } else {
    job={id:prefix+id.slice(4),projectId:pid,agent:UPLOAD_IDENTITIES[agent].identity,title:input.title,externalTaskId:'',taskUrl:'',provenance:'upload',
      note:'',status:'registered',reason:'',attempt:1,createdAt:at,updatedAt:at,observedAt:at,inputs:[],deliveries:[]};
    data.agentWork.jobs.push(job);
  }
  return job;
}

export async function prepareWorkspace(db, agent, input, id, at, r2Key) {
  if (READ_ONLY_MAINTENANCE) bad(423,'maintenance','工作区正在只读维护');
  const global = input.target==='handoff' && !input.projectId;
  const owner = global ? CONNECT_OWNER_ID : BUSINESS_OWNER_ID;
  const projectId = global ? GLOBAL_TEXT_PROJECT : input.projectId;
  const validate = global ? checkConnectWorkspace : strictPersonal;
  const {data,revision} = await readWorkspace(db,owner,validate);
  const statements = [];
  const result = {projectId:input.projectId, target:input.target};
  try {
    const record=projectRounds(data,projectId);
    const role=input.workspace.role||'main';
    let assignment,assignedJob;
    if(input.target!=='library'&&record){
      const number=record.rounds.length, round=record.rounds.at(-1);
      assignment=round.assignments.find(item=>item.agent===agent);
      assignedJob=data.agentWork?.jobs.find(item=>item.id===assignment?.jobId);
      if(record.finalRound||round.decision||input.workspace.round!==number||!assignment||!assignedJob||
          (input.workspace.jobId&&assignment.jobId!==input.workspace.jobId))
        bad(409,'round_mismatch','请选择当前轮次分配给本智能体的待交付任务');
      if(roundInputsChanged(data,projectId,round))bad(409,'sources_changed','资料已变更，请重开一轮');
      if((round.plan?.host||'grok')!==(input.workspace.host||'grok'))bad(409,'host_mismatch','本轮执行设备已变更，请重新读取队列');
      if(role==='preview'&&supporting(round.plan,agent))bad(409,'wrong_role','配套文件请使用 main');
      if(role==='preview'&&round.plan&&!round.plan.preview)bad(409,'wrong_role','本轮只收主文件');
      if(round.plan?.preview){
        const counterpart=role==='preview'?assignedJob.deliveries[0]:assignment.preview;
        const other=counterpart&&data.workspace.materials.find(item=>item.id===counterpart.materialId)
          ?.versions.find(v=>v.id===(counterpart.materialVersionId||counterpart.versionId));
        if(other?.attachment?.sha256&&other.attachment.sha256===input.sha256)
          bad(409,'same_preview','主文件和预览件内容相同，请核对文件');
      }
      if(role==='preview'?assignment.preview:assignedJob.deliveries.length)bad(409,'role_filled','本轮此项已收件，修改请开下一轮');
      if(round.plan&&input.kind!=='file')bad(400,'file_required','此轮需提交实际文件');
      Object.assign(result,{round:number,role,jobId:assignment.jobId,host:round.plan?.host||'grok'});
    }else if(input.workspace.round!==undefined) bad(409,'round_mismatch','项目尚未启用轮次');
    if (projectId) ensureProject(data,projectId,input.workspace.projectName,at,global);
    let material, output = input.text;
    const label = UPLOAD_IDENTITIES[agent].name, summary = input.summary || label+' 提交';
    const spec = agentSpec(input);
    if (summary.length>1000) bad(400,'summary_too_long','共享工作区版本说明最多 1000 字');
    if (input.kind === 'file') {
      const checked=result.round&&roundDownloadName(input.fileName)
        ?validateRoundDownload(input.fileName,input.bytes)
        :validateFileBytes(input.fileName,input.mime,input.bytes,{allowOffice:true});
      if(role==='preview'&&!previewTypes.includes(checked.mime))bad(400,'preview_type','预览件需为 PDF、PNG、JPG、WebP 或 MP4');
      const attachment = {fileId:'f_'+id.slice(4),name:input.fileName,mime:checked.mime,size:input.size,sha256:input.sha256};
      material = saveFileSource(data,{name:input.title,source:label,summary,attachment,content:checked.content},id);
      // The R2 object is referenced directly. A NOT NULL guard aborts the whole
      // D1 transaction if outstanding or simultaneous file reservations fill the quota.
      statements.push(db.prepare(`INSERT INTO noor_files (owner_id,file_id,object_key,name,mime,size,sha256,content,status,created_at)
        VALUES (?,?,CASE WHEN (SELECT COALESCE(SUM(size),0) FROM noor_files WHERE owner_id=?) + ? <= ? THEN ? END,?,?,?,?,?,'ready',?)`)
        .bind(owner,attachment.fileId,owner,input.size,MAX_CLOUD_FILES_BYTES,r2Key,attachment.name,attachment.mime,attachment.size,attachment.sha256,checked.content??null,at));
      result.attachmentId=attachment.fileId;
      output = checked.content || [input.fileName,'SHA-256 '+input.sha256, input.summary].filter(Boolean).join('\n');
    } else if (input.target === 'library') {
      material=createSource(data,{name:input.title,source:label,content:input.text},id);
      material.versions[0].summary=summary;
    }
    if (material) {
      result.materialId=material.id;
      result.materialVersionId=material.currentVersionId;
      // A source intentionally attached to the entire project invalidates its
      // old input signature. A delivered artifact is an output, not a new input.
      if (projectId && input.target==='library') linkMaterial(data,{projectId,materialId:material.id,versionId:material.currentVersionId},at,id+'-link');
    }
    if (role==='preview') {
      const ref={materialId:material.id,versionId:material.currentVersionId};
      assignedJob.inputs.push(ref);
      assignedJob.updatedAt=at;
      assignment.preview={...ref,at};
      addEvent(data,{projectId,title:'收到预览件',type:'文件',actor:label,result:'已收件',detail:input.title,...spec},at,id+'-preview');
    } else if (input.target!=='library') {
      const job = assignedJob || deliveryJob(data,input,agent,projectId,id,at);
      if (input.instruction) {
        const source=createSource(data,{name:input.instruction.title.trim(),source:label,content:input.instruction.content},'ct_input_'+id.slice(4));
        source.versions[0].summary='项目指令';
        job.title=input.instruction.title.trim();
        job.inputs.push({materialId:source.id,versionId:source.currentVersionId});
        result.instructionId=source.id;
        result.instructionVersionId=source.currentVersionId;
      }
      if(input.workspace.completionDigest) result.completionDigest=input.workspace.completionDigest;
      if (material) job.inputs.push({materialId:material.id,versionId:material.currentVersionId});
      agentDeliver(data,{jobId:job.id,name:input.title,content:output,summary,kind:'内容审核',question:'请审阅本次提交的版本。'},at,id);
      const d = job.deliveries.at(-1);
      Object.assign(d,spec);
      if(material) Object.assign(d,{materialId:material.id,materialVersionId:material.currentVersionId});
      Object.assign(result,{jobId:job.id,fileId:d.fileId,versionId:d.versionId,approvalId:d.approvalId});
      data.approvals.find(a=>a.id===d.approvalId).applicant=label;
    }
    for(const event of data.activities.filter(e=>e.at===at && (e.id.startsWith(id)||e.id===projectId+'-event'))) {
      event.actor=label;
      if(event.id===projectId+'-event') {event.title='同步项目';event.detail=input.workspace.projectName||'文字交接';}
      else{Object.assign(event,spec);if(event.type==='文件'||event.type==='审批')event.detail=input.title;}
    }
    if (global && data.agentWork.jobs.length>40) bad(413,'workspace_limit','共享文字交接已达到任务上限');
    validate(data);
  } catch(error) {
    if(error instanceof UploadError) throw error;
    if (error.name==='WorkflowError' || error.name==='FileValidationError' || /资料|版本|有效|容量|上限|缺失/.test(error.message)) bad(400,'workspace_validation',error.message);
    throw error;
  }
  // D1 executes read/check/write under one write transaction. If the
  // snapshot has changed the NOT NULL constraint aborts the receipt, audit
  // and file rows too. On conflict the caller rebuilds against the winner.
  statements.unshift(db.prepare(`INSERT INTO noor_workspaces(owner_id,revision,data,last_operation,updated_at)
    VALUES(?,?,CASE WHEN COALESCE((SELECT revision FROM noor_workspaces WHERE owner_id=?),0)=? THEN ? END,?,?)
    ON CONFLICT(owner_id) DO UPDATE SET revision=excluded.revision,data=excluded.data,last_operation=excluded.last_operation,updated_at=excluded.updated_at`)
    .bind(owner,revision+1,owner,revision,JSON.stringify(data),id,at));
  return {statements,result,owner,revision};
}
