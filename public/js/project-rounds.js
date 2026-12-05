import {WorkflowError,addEvent,decide,fileVersion} from './workflow-model.js';
import {reviewContextCurrent} from './input-context.js';
import {createSource,saveFileSource} from './workspace-model.js';
import {isPaperProject,paperDraft,paperFinalReduction,paperOriginal,paperReductionLabels} from './paper-reduction.js';
import {agentSpec,validAgentSpec} from './agent-spec.js';
export {projectPhase,phaseLabel} from './workflow-model.js';

export const ROUND_AGENTS={codex:'CODEX',antigravity:'ANTIGRAVITY'};
const check=(condition,message,status=400)=>{if(!condition)throw Object.assign(new WorkflowError(message),{status});};
const safe=(value,max)=>typeof value==='string'&&value.trim().length>0&&value.length<=max;
const fields=(value,names)=>value&&typeof value==='object'&&Object.keys(value).sort().join()===names.split(' ').sort().join();
export const paperAttemptId=value=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
export const projectRounds=(data,id)=>data.projectRounds?.find(record=>record.projectId===id);
export const roundName=number=>'Round '+String(number).padStart(2,'0');
export const roundResults=(data,round)=>round.assignments.map(assignment=>{
 const job=data.agentWork?.jobs.find(job=>job.id===assignment.jobId);
 const delivery=job?.deliveries.at(-1);
 const file=data.files.find(file=>file.id===delivery?.fileId);
 const version=fileVersion(data,delivery?.fileId,delivery?.versionId);
 const review=data.approvals.find(review=>review.id===delivery?.approvalId);
 const source=data.workspace.materials.find(source=>source.id===delivery?.materialId);
 const sourceVersion=source?.versions.find(version=>version.id===delivery.materialVersionId);
 return {...assignment,assignedAt:job?.createdAt,delivery,file,version,review,source,sourceVersion,...agentSpec(delivery)};
});
export const agentName=id=>({codex:'Codex',antigravity:'Antigravity',grok:'Grok Bot','grok bot':'Grok Bot','grok-bot':'Grok Bot'})[id?.toLowerCase()]||id;
export function resultFormat({file,version,sourceVersion,name=(sourceVersion?.attachment||version?.attachment)?.name||file?.name}){
 return /\.([a-z0-9]{1,9})$/i.exec(name)?.[1].toUpperCase()||(file?.type==='text'?'TXT':'');
}

export function startProjectRounds(data,projectId,brief,now){
 check(data.projects.some(project=>project.id===projectId&&project.lifecycle==='active'),'项目不存在或已关闭');
 check(!projectRounds(data,projectId),'此项目已有轮次');
 check(safe(brief,2000),'请填写需求（最多 2000 字）');
 const record={projectId,finalRound:null,rounds:[{brief:brief.trim(),assignments:[],requestedAt:now,decision:null}]};
 (data.projectRounds??=[]).push(record);
 return record;
}

export function assignProjectRound(data,{projectId,round,assignments,model,reasoningEffort},now,uid){
 const record=projectRounds(data,projectId);
 const current=record?.rounds.at(-1);
 check(current&&!record.finalRound&&record.rounds.length===round&&!current.assignments.length,'此轮已派单或不是当前轮次');
 check(Array.isArray(assignments)&&assignments.length>=1&&assignments.length<=2,'请派单给 Codex 或 Antigravity');
 const spec=agentSpec({model,reasoningEffort});
 check(model===undefined||spec.model,'model 须为不超过 80 个字符的英文型号');
 check(reasoningEffort===undefined||spec.reasoningEffort,'reasoningEffort 须为 LOW、MEDIUM、HIGH 或 XHIGH');
 const used=new Set();
 data.agentWork??={schema:1,jobs:[]};
 for(const entry of assignments){
  check(fields(entry,'agent instruction')&&Object.hasOwn(ROUND_AGENTS,entry.agent)&&safe(entry.instruction,2000)&&!used.has(entry.agent),'派单智能体或指令无效');
  used.add(entry.agent);
  const jobId='asset_upload_'+uid+'_'+entry.agent;
  current.assignments.push({agent:entry.agent,jobId,instruction:entry.instruction.trim()});
  data.agentWork.jobs.push({id:jobId,projectId,agent:ROUND_AGENTS[entry.agent],title:roundName(round),externalTaskId:'',taskUrl:'',provenance:'upload',note:'',status:'registered',reason:'',attempt:1,createdAt:now,updatedAt:now,observedAt:now,inputs:[],deliveries:[]});
 }
 Object.assign(current,spec);
 addEvent(data,{projectId,title:roundName(round)+' 派单',actor:'Grok Bot',type:'任务',result:'已派单',detail:assignments.map(item=>ROUND_AGENTS[item.agent]).join(' · '),...spec},now,uid+'-assigned');
 return {projectId,round,assignments:current.assignments,...spec};
}

export function paperFinalChoices(data,project,record,number,results){
 const round=record?.rounds[number-1];
 if(!isPaperProject(project)||project.lifecycle!=='active'||!round||(record.finalRound&&!record.finalFileId))return [];
 const rows=results??roundResults(data,round);
 if(!rows.length||!rows.every(({file,version,review})=>version&&review&&(round.decision||
   review.status==='pending'&&file.currentVersionId===version.id&&reviewContextCurrent(data,review))))return [];
 return rows.flatMap(row=>{
  const original=paperOriginal(row);
  return original?[{...original,agent:row.agent}]:[];
 });
}

function confirmRoundResults(data,entry,results,decision,comment,now,uid){
 for(const [index,row] of results.entries()){
  check(row.review.status==='pending','本轮存在需要重新提交的成果');
  decide(data,row.review.id,decision,comment,now,uid+'-review-'+index);
 }
 entry.decision={status:decision,comment:comment.trim(),at:now};
}

function closeOtherRounds(data,record,round){
 for(const [i,other] of record.rounds.entries())if(i+1!==round&&!other.decision){
  for(const row of roundResults(data,other))if(row.review?.status==='pending'){
   row.review.status='superseded';row.review.supersededReason='已选择其他轮次为终版';
  }
 }
}

function newPaperAttempt(versionId,attemptId){
 return {versionId,attemptId,status:'reducing',claimed:false,xiezuogou_task_id:null,draft:null,error:''};
}

export function decideProjectRound(data,{projectId,round,decision,comment='',fileId},now,uid,operationId){
 const record=projectRounds(data,projectId),entry=record?.rounds[round-1],latest=record?.rounds.length;
 const project=data.projects.find(project=>project.id===projectId);
 if(decision==='confirmed'&&isPaperProject(project)){
  check(typeof comment==='string'&&comment.length<=2000,'批注最多 2000 字');
  const choices=paperFinalChoices(data,project,record,round);
  const choice=fileId===undefined&&choices.length===1?choices[0]:choices.find(item=>item.fileId===fileId);
  check(choice,'请选择本轮已交齐成果中的一份论文终版文件');
  const file=data.files.find(file=>file.id===choice.fileId);
  if(!entry.decision)confirmRoundResults(data,entry,roundResults(data,entry),decision,comment,now,uid);
  file.paperReduction??=newPaperAttempt(choice.versionId,operationId);
  if(record.finalFileId!==file.id){
   record.finalRound=round;record.finalFileId=file.id;
   addEvent(data,{projectId,fileId:file.id,versionId:choice.versionId,title:'选定论文终版',type:'审批',
    result:paperReductionLabels[file.paperReduction.status],detail:choice.name},now,uid+'-round');
  }
  return {projectId,round,finalRound:record.finalRound,fileId:file.id,status:file.paperReduction.status};
 }
 check(fileId===undefined,'此轮次确认按整轮交付');
 check(entry&&!record.finalRound&&['returned','confirmed'].includes(decision),'项目或轮次无法审批');
 check(typeof comment==='string'&&comment.length<=2000,'批注最多 2000 字');
 const results=roundResults(data,entry);
 check(results.length&&results.every(result=>result.review&&result.version),'本轮成果尚未交齐');
 if(decision==='returned')check(latest<500&&round===latest&&!entry.decision&&safe(comment,2000),'请填写当前轮次的修改意见，并核对轮次数量');
 if(entry.decision)check(decision==='confirmed'&&entry.decision.status==='returned','此轮已经审核');
 else confirmRoundResults(data,entry,results,decision,comment,now,uid);
 if(decision==='returned'){
  record.rounds.push({brief:comment.trim(),assignments:[],requestedAt:now,decision:null});
 }else{
  record.finalRound=round;
  project.lifecycle='done';
  closeOtherRounds(data,record,round);
 }
 addEvent(data,{projectId,title:roundName(round)+(decision==='returned'?' 提出修改意见':' 确认终版'),type:'审批',result:decision==='returned'?'进入 '+roundName(round+1):'已交付',detail:comment.trim()||'已选定交付版本'},now,uid+'-round');
 return {projectId,round:decision==='returned'?round+1:round,finalRound:record.finalRound};
}

export function projectPaperAttempt(data,{projectId,fileId,attemptId}){
 const project=data.projects.find(item=>item.id===projectId);
 const file=data.files.find(item=>item.id===fileId&&item.projectId===projectId);
 const reduction=file?.paperReduction;
 check(isPaperProject(project)&&reduction&&reduction.attemptId===attemptId,'论文文件或降重请求已变更，请刷新核对',409);
 return {project,file,reduction,record:projectRounds(data,projectId)};
}

export function changePaperReduction(data,action,args,now,uid,operationId){
 const {project,file,reduction,record}=projectPaperAttempt(data,args);
 const {projectId,fileId}=args;
 const selected=record.finalFileId===fileId&&project.lifecycle==='active';
 switch(action){
 case 'roundReductionClaim':
  check(selected&&reduction.status==='reducing'&&!reduction.claimed,'降重请求已被领取或终版已变更',409);
  reduction.claimed=true;
  break;
 case 'roundReductionTask':
  check(reduction.status==='reducing'&&reduction.claimed,'降重请求当前不可回写',409);
  check(safe(args.xiezuogou_task_id,200),'需要有效的写作狗任务 ID');
  check(!reduction.xiezuogou_task_id||reduction.xiezuogou_task_id===args.xiezuogou_task_id,'已锁定另一个写作狗任务 ID',409);
  reduction.xiezuogou_task_id=args.xiezuogou_task_id;
  break;
 case 'roundReductionComplete':{
  check(reduction.status==='reducing'&&reduction.claimed&&reduction.xiezuogou_task_id&&
   reduction.xiezuogou_task_id===args.xiezuogou_task_id,'写作狗任务与当前降重请求不匹配',409);
  const source='文章降重专员',summary='写作狗降重稿';
  const draft=args.attachment?saveFileSource(data,{name:args.name,source,summary,attachment:args.attachment,content:args.content},uid):
   createSource(data,{name:args.name,source,content:args.content},uid);
  draft.versions[0].summary=summary;
  reduction.draft={materialId:draft.id,versionId:draft.currentVersionId};
  reduction.status='reduction_review';
  break;
 }
 case 'roundReductionFail':
  check(reduction.status==='reducing'&&reduction.claimed,'降重请求当前不可标记失败',409);
  check(safe(args.reason,1000),'请提供降重失败原因（最多 1000 字）');
  reduction.error=args.reason.trim();reduction.status='reduction_failed';
  break;
 case 'roundReductionRetry':
  check(selected&&['reduction_review','reduction_failed'].includes(reduction.status),'仅当前待确认或失败的终版可以重新降重',409);
  check(args.confirmCost===true,'重新降重需要确认再次扣费');
  file.paperReduction=newPaperAttempt(reduction.versionId,operationId);
  break;
 case 'roundReductionDeliver':
  check(selected&&reduction.status==='reduction_review'&&paperDraft(data,reduction),'仅当前待确认的降重稿可以交付',409);
  reduction.status='delivered';project.lifecycle='done';
  closeOtherRounds(data,record,record.finalRound);
  break;
 }
 const next=file.paperReduction;
 if(!['roundReductionClaim','roundReductionTask'].includes(action)){
  const title={roundReductionComplete:'保存降重稿',roundReductionFail:'论文降重失败',roundReductionRetry:'重新降重',roundReductionDeliver:'确认降重稿并交付'}[action];
  addEvent(data,{projectId,fileId,versionId:next.versionId,title,type:'交付',result:paperReductionLabels[next.status],
   actor:action==='roundReductionFail'||action==='roundReductionComplete'?'文章降重专员':'本人',detail:next.error||file.name},now,uid+'-event');
 }
 return {projectId,fileId,attemptId:next.attemptId,status:next.status};
}

export function validateProjectRounds(data){
 check(data.projectRounds===undefined||Array.isArray(data.projectRounds)&&data.projectRounds.length<=500,'项目轮次列表无效');
 const projects=new Set(),jobs=new Set(),paperFiles=new Map();
 for(const record of data.projectRounds||[]){
  const project=data.projects.find(project=>project.id===record.projectId);
  check((fields(record,'projectId finalRound rounds')||fields(record,'projectId finalRound finalFileId rounds'))&&
   !projects.has(record.projectId)&&project&&Array.isArray(record.rounds)&&record.rounds.length>0&&record.rounds.length<=500,'项目轮次无效');
  projects.add(record.projectId);
  check(record.finalRound===null||Number.isSafeInteger(record.finalRound)&&record.rounds[record.finalRound-1]?.decision,'终版轮次无效');
  for(const round of record.rounds){
   const {model,reasoningEffort,...core}=round;
   check(fields(core,'brief assignments requestedAt decision')&&validAgentSpec({model,reasoningEffort})&&safe(round.brief,2000)&&Number.isFinite(Date.parse(round.requestedAt))&&Array.isArray(round.assignments)&&round.assignments.length<=2,'轮次内容无效');
   const agents=new Set();
   for(const assignment of round.assignments){
    const job=data.agentWork?.jobs.find(job=>job.id===assignment.jobId);
    check(fields(assignment,'agent jobId instruction')&&Object.hasOwn(ROUND_AGENTS,assignment.agent)&&!agents.has(assignment.agent)&&!jobs.has(assignment.jobId)&&safe(assignment.instruction,2000)&&job?.projectId===record.projectId&&job.agent===ROUND_AGENTS[assignment.agent]&&job.provenance==='upload','轮次任务无效');
    agents.add(assignment.agent);jobs.add(assignment.jobId);
   }
   if(round.decision!==null)check(fields(round.decision,'status comment at')&&['returned','confirmed'].includes(round.decision.status)&&typeof round.decision.comment==='string'&&round.decision.comment.length<=2000&&Number.isFinite(Date.parse(round.decision.at)),'轮次审批无效');
   if(isPaperProject(project)&&round.decision)for(const row of roundResults(data,round)){
    if(row.file?.paperReduction)paperFiles.set(row.file.id,paperOriginal(row));
   }
  }
  if(Object.hasOwn(record,'finalFileId')){
   const selected=record.finalRound&&roundResults(data,record.rounds[record.finalRound-1]).find(row=>row.file?.id===record.finalFileId);
   const reduction=paperFinalReduction(data,record);
   check(isPaperProject(project)&&selected?.version?.id===reduction?.versionId&&reduction&&
    (reduction.status==='delivered'?project.lifecycle==='done':project.lifecycle==='active'),'选定论文终版无效');
  }
 }
 for(const file of data.files)if(Object.hasOwn(file,'paperReduction')){
  const item=file.paperReduction;
  check(fields(item,'versionId attemptId status claimed xiezuogou_task_id draft error')&&paperFiles.get(file.id)?.versionId===item.versionId&&
   paperAttemptId(item.attemptId)&&Object.hasOwn(paperReductionLabels,item.status)&&typeof item.claimed==='boolean'&&
   (item.xiezuogou_task_id===null||item.claimed&&safe(item.xiezuogou_task_id,200)),'论文文件降重记录无效');
  const hasDraft=['reduction_review','delivered'].includes(item.status);
  check(hasDraft?item.xiezuogou_task_id&&fields(item.draft,'materialId versionId')&&paperDraft(data,item):item.draft===null,'降重稿文件关联无效');
  check(item.status==='reduction_failed'?item.claimed&&safe(item.error,1000):item.error==='','降重失败原因无效');
 }
}
