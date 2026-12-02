import {WorkflowError,addEvent,decide,fileVersion,currentReviews} from './workflow-model.js';

export const ROUND_AGENTS={codex:'CODEX',antigravity:'ANTIGRAVITY'};
const check=(condition,message)=>{if(!condition)throw new WorkflowError(message);};
const safe=(value,max)=>typeof value==='string'&&value.trim().length>0&&value.length<=max;
const fields=(value,names)=>value&&typeof value==='object'&&Object.keys(value).sort().join()===names.split(' ').sort().join();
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
 return {...assignment,delivery,file,version,review,source,sourceVersion};
});
export function projectPhase(data,project){
 const record=projectRounds(data,project.id);
 if(record) {
  if(record.finalRound)return 'delivered';
  const latest=record.rounds.at(-1);
  const pending=new Set(currentReviews(data,project.id).filter(review=>review.status==='pending').map(review=>review.id));
  return latest.assignments.length&&roundResults(data,latest).every(result=>pending.has(result.review?.id))?'review':'working';
 }
 if(project.lifecycle==='done'||data.workspace.handoffs.some(item=>item.projectId===project.id))return 'delivered';
 return currentReviews(data,project.id).some(review=>review.status==='pending')?'review':'working';
}
export const phaseLabel={working:'智能体协作中',review:'待我审批',delivered:'已交付'};

// The workflow rail reports round activity. A recorded legacy delivery still
// has an archive, even if the project predates numbered rounds.
export function workflowPhase(data,project){
 const phase=projectPhase(data,project);
 return phase==='delivered'||projectRounds(data,project.id)?phase:'unstarted';
}
export const workflowPhaseLabel={...phaseLabel,unstarted:'暂无轮次'};
export const agentName=id=>({codex:'Codex',antigravity:'Antigravity'})[id?.toLowerCase()]||id;
export function resultFormat({file,version,sourceVersion}){
 const name=(sourceVersion?.attachment||version?.attachment)?.name||file.name;
 return /\.([a-z0-9]{1,9})$/i.exec(name)?.[1].toUpperCase()||(file.type==='text'?'TXT':'');
}

export function startProjectRounds(data,projectId,brief,now){
 check(data.projects.some(project=>project.id===projectId&&project.lifecycle==='active'),'项目不存在或已关闭');
 check(!projectRounds(data,projectId),'此项目已有轮次');
 check(safe(brief,2000),'请填写需求（最多 2000 字）');
 const record={projectId,finalRound:null,rounds:[{brief:brief.trim(),assignments:[],requestedAt:now,decision:null}]};
 (data.projectRounds??=[]).push(record);
 return record;
}

export function assignProjectRound(data,{projectId,round,assignments},now,uid){
 const record=projectRounds(data,projectId);
 const current=record?.rounds.at(-1);
 check(current&&!record.finalRound&&record.rounds.length===round&&!current.assignments.length,'此轮已派单或不是当前轮次');
 check(Array.isArray(assignments)&&assignments.length>=1&&assignments.length<=2,'请派单给 Codex 或 Antigravity');
 const used=new Set();
 data.agentWork??={schema:1,jobs:[]};
 for(const entry of assignments){
  check(fields(entry,'agent instruction')&&Object.hasOwn(ROUND_AGENTS,entry.agent)&&safe(entry.instruction,2000)&&!used.has(entry.agent),'派单智能体或指令无效');
  used.add(entry.agent);
  const jobId='asset_upload_'+uid+'_'+entry.agent;
  current.assignments.push({agent:entry.agent,jobId,instruction:entry.instruction.trim()});
  data.agentWork.jobs.push({id:jobId,projectId,agent:ROUND_AGENTS[entry.agent],title:roundName(round),externalTaskId:'',taskUrl:'',provenance:'upload',note:'',status:'registered',reason:'',attempt:1,createdAt:now,updatedAt:now,observedAt:now,inputs:[],deliveries:[]});
 }
 addEvent(data,{projectId,title:roundName(round)+' 派单',actor:'Grok Bot',type:'任务',result:'已派单',detail:assignments.map(item=>ROUND_AGENTS[item.agent]).join(' · ')},now,uid+'-assigned');
 return {projectId,round,assignments:current.assignments};
}

export function decideProjectRound(data,{projectId,round,decision,comment=''},now,uid){
 const record=projectRounds(data,projectId),entry=record?.rounds[round-1],latest=record?.rounds.length;
 check(entry&&!record.finalRound&&['returned','confirmed'].includes(decision),'项目或轮次无法审批');
 check(typeof comment==='string'&&comment.length<=2000,'批注最多 2000 字');
 const results=roundResults(data,entry);
 check(results.length&&results.every(result=>result.review&&result.version),'本轮成果尚未交齐');
 if(decision==='returned')check(latest<500&&round===latest&&!entry.decision&&safe(comment,2000),'请填写当前轮次的修改意见，并核对轮次数量');
 if(entry.decision)check(decision==='confirmed'&&entry.decision.status==='returned','此轮已经审核');
 else {
  for(const [index,row] of results.entries()){
   check(row.review.status==='pending','本轮存在需要重新提交的成果');
   decide(data,row.review.id,decision,comment,now,uid+'-review-'+index);
  }
  entry.decision={status:decision,comment:comment.trim(),at:now};
 }
 if(decision==='returned'){
  record.rounds.push({brief:comment.trim(),assignments:[],requestedAt:now,decision:null});
 }else{
  record.finalRound=round;
  data.projects.find(project=>project.id===projectId).lifecycle='done';
  for(const [i,other] of record.rounds.entries())if(i+1!==round&&!other.decision){
   for(const row of roundResults(data,other))if(row.review?.status==='pending'){
    row.review.status='superseded';row.review.supersededReason='已选择其他轮次为终版';
   }
  }
 }
 addEvent(data,{projectId,title:roundName(round)+(decision==='returned'?' 提出修改意见':' 确认终版'),type:'审批',result:decision==='returned'?'进入 '+roundName(round+1):'已交付',detail:comment.trim()||'已选定交付版本'},now,uid+'-round');
 return {projectId,round:decision==='returned'?round+1:round,finalRound:record.finalRound};
}

export function validateProjectRounds(data){
 if(data.projectRounds===undefined)return;
 check(Array.isArray(data.projectRounds)&&data.projectRounds.length<=500,'项目轮次列表无效');
 const projects=new Set(),jobs=new Set();
 for(const record of data.projectRounds){
  check(fields(record,'projectId finalRound rounds')&&!projects.has(record.projectId)&&data.projects.some(project=>project.id===record.projectId)&&Array.isArray(record.rounds)&&record.rounds.length>0&&record.rounds.length<=500,'项目轮次无效');
  projects.add(record.projectId);
  check(record.finalRound===null||Number.isSafeInteger(record.finalRound)&&record.rounds[record.finalRound-1]?.decision,'终版轮次无效');
  for(const round of record.rounds){
   check(fields(round,'brief assignments requestedAt decision')&&safe(round.brief,2000)&&Number.isFinite(Date.parse(round.requestedAt))&&Array.isArray(round.assignments)&&round.assignments.length<=2,'轮次内容无效');
   const agents=new Set();
   for(const assignment of round.assignments){
    const job=data.agentWork?.jobs.find(job=>job.id===assignment.jobId);
    check(fields(assignment,'agent jobId instruction')&&Object.hasOwn(ROUND_AGENTS,assignment.agent)&&!agents.has(assignment.agent)&&!jobs.has(assignment.jobId)&&safe(assignment.instruction,2000)&&job?.projectId===record.projectId&&job.agent===ROUND_AGENTS[assignment.agent]&&job.provenance==='upload','轮次任务无效');
    agents.add(assignment.agent);jobs.add(assignment.jobId);
   }
   if(round.decision!==null)check(fields(round.decision,'status comment at')&&['returned','confirmed'].includes(round.decision.status)&&typeof round.decision.comment==='string'&&round.decision.comment.length<=2000&&Number.isFinite(Date.parse(round.decision.at)),'轮次审批无效');
  }
 }
}
