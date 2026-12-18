import {pendingLabel,roleName,stages} from './order-policy.js';
import {agentName} from './upload-contract.js';
import {paperFinalChoices,roundResults,roundName,projectPhase} from './project-rounds.js';
import {isPaperProject,paperFinalReduction,paperDraft,paperOriginal} from './paper-reduction.js';
import {reviewContextCurrent} from './input-context.js';
import {agentSpec} from './agent-spec.js';

const REVIEW_STATES={pending:'pending_review',confirmed:'confirmed',returned:'returned',superseded:'superseded'};
export const letterStatusGroup=value=>({superseded:'returned',reducing:'registered',reduction_review:'pending_review',
 reduction_failed:'pending_review',delivered:'confirmed'})[value]||value;
const workspaceError=()=>Error('工作区回执不完整，请刷新后重试。');

function storedInput(data,ref){
 if(!ref)return null;
 const material=data.workspace?.materials?.find(item=>item.id===ref.materialId);
 const version=material?.versions?.find(item=>item.id===ref.versionId);
 if(!version)return null;
 return {name:material.name,content:version.content||'',materialId:material.id,materialVersionId:version.id,attachment:version.attachment};
}

// Project previews and authoritative inbox reads use the same round and version bindings.
export function roundLetter(data,project,record,index,results=roundResults(data,record.rounds[index])){
 const round=record.rounds[index],number=index+1,latest=number===record.rounds.length;
 const reduction=record.finalRound===number?paperFinalReduction(data,record):null;
 const status=reduction?.status||(record.finalRound===number?'confirmed':round.decision?.status==='superseded'?'superseded':round.decision?.status==='returned'?'returned':
  ['confirmed','advanced'].includes(round.decision?.status)?'confirmed':
  latest&&projectPhase(data,project)==='review'&&!record.finalRound?'pending_review':'registered');
 const delivered=results.filter(item=>item.version);
 const documents=delivered.map(item=>({name:(round.plan?roleName(round.plan,item.agent)+' · ':'')+item.file.name,versionLabel:item.version.label,content:item.version.content,
  summary:item.version.summary,agent:item.agent,fileId:item.file.id,versionId:item.version.id,
  materialId:item.source?.id,materialVersionId:item.sourceVersion?.id,attachment:item.sourceVersion?.attachment||item.version.attachment,...agentSpec(item)}));
 for(const row of results)if(row.previewVersion){
  const file=storedInput(data,row.preview);
  if(file)documents.push({...file,name:'预览件 · '+file.name,agent:row.agent,versionLabel:row.previewVersion.label});
 }
 const submissions=results.map(({agent,delivery,missing})=>({agent,submittedAt:missing?.length?null:delivery?.at||null,
  ...(round.plan&&missing?.length?{missing:pendingLabel(round.plan,agent,missing)}:{})}));
 let paper;
 if(isPaperProject(project)){
  const choices=paperFinalChoices(data,project,record,number,results).map(({fileId,name,agent})=>({fileId,name,agent:agentName(agent)}));
  paper={choices,selectedFileId:record.finalFileId};
  if(reduction){
   const original=paperOriginal(delivered.find(row=>row.file.id===record.finalFileId));
   const draft=paperDraft(data,reduction);
   Object.assign(paper,{attemptId:reduction.attemptId,error:reduction.error,original,
    draft:draft&&{name:draft.name,content:draft.content,attachment:draft.attachment}});
  }
 }
 return {id:'round:'+number,title:[roundName(number),stages[round.plan?.stage],project.name].filter(Boolean).join(' · '),
  ...(round.plan?{stage:round.plan.stage,platformReceipt:project.order?.channel==='qwj'}:{}),projectId:project.id,
  owner:project.owner,submissions,roundCount:record.rounds.length,previousComment:record.rounds[index-1]?.decision?.comment||'',
  createdAt:round.requestedAt,at:delivered[0]?.version.at||round.requestedAt,status,source:'round',round:number,
  input:{name:'本轮指令',content:round.brief},documents,canSubmit:false,
  canDecide:latest&&status==='pending_review'&&!record.finalRound,roundNote:round.decision?.comment||'',...(paper?{paper}:{})};
}

// Each immutable approval gets one letter. Its most recent agent delivery keeps
// the existing jobId so links from project pages still open that same letter.
export function workspaceLetters(data,projectId=null){
 if(data?.isDemo===true||!Array.isArray(data?.projects)||!Array.isArray(data?.approvals)||!Array.isArray(data?.files))throw workspaceError();
 const active=new Set(data.projects.filter(project=>project.lifecycle==='active').map(project=>project.id));
 const jobs=(data.agentWork?.jobs||[]).filter(j=>!projectId||j.projectId===projectId);
 const byApproval=new Map();
 const letters=[];
 const managed=new Set();
 for(const record of data.projectRounds||[]){
  if(projectId&&projectId!==record.projectId)continue;
  const project=data.projects.find(item=>item.id===record.projectId);
  for(const [index,round] of record.rounds.entries()){
   const results=roundResults(data,round);
   for(const item of results)if(item.review)managed.add(item.review.id);
   letters.push(roundLetter(data,project,record,index,results));
  }
 }
 for(const job of jobs){
  const deliveries=job.deliveries||[];
  deliveries.forEach((delivery,index)=>byApproval.set(delivery.approvalId,{job,delivery,latest:index===deliveries.length-1}));
  if(!deliveries.length&&/^ct_(job|upload)_/.test(job.id)){
   letters.push({id:job.id,title:job.title,status:'registered',agent:job.agent,projectId:job.projectId,
    createdAt:job.createdAt,at:job.updatedAt||job.createdAt,source:'task',canSubmit:active.has(job.projectId),input:storedInput(data,job.inputs?.[0])});
  }
 }
 for(const approval of data.approvals){
  if(managed.has(approval.id)||projectId&&projectId!==approval.projectId)continue;
  const file=data.files.find(f=>f.id===approval.fileId);
  const version=file?.versions.find(v=>v.id===approval.versionId);
  if(!version||!Object.hasOwn(REVIEW_STATES,approval.status))throw workspaceError();
  const context=byApproval.get(approval.id);
  const job=context?.job,delivery=context?.delivery;
  const status=approval.status==='pending'&&(file.currentVersionId!==version.id||!reviewContextCurrent(data,approval))?'superseded':REVIEW_STATES[approval.status];
  const material=delivery?.materialId&&storedInput(data,{materialId:delivery.materialId,versionId:delivery.materialVersionId});
  const input=job?.inputs?.find(r=>r.materialId!==delivery?.materialId);
  letters.push({
   id:context?.latest?job.id:'review:'+approval.id,projectId:approval.projectId,title:job?.title||file.name,
   agent:job?.agent||approval.applicant,createdAt:approval.createdAt,at:approval.decidedAt||approval.createdAt,
   status,source:'review',canSubmit:active.has(approval.projectId),input:storedInput(data,input),
   result:{name:file.name,versionLabel:version.label,fileId:file.id,versionId:version.id,content:version.content||'',summary:version.summary||'',...agentSpec(delivery),
    materialId:delivery?.materialId,materialVersionId:delivery?.materialVersionId,attachment:material?.attachment||version.attachment},
   review:{id:approval.id,status:approval.status,kind:approval.kind,question:approval.question,comment:approval.comment||''}
  });
 }
 return letters;
}

export function selectLetters(letters,filter='all',q=''){
 const query=q.trim().toLocaleLowerCase();
 return letters.filter(row=>{
  const status=letterStatusGroup(row.status);
  if(filter==='done'?!['confirmed','returned'].includes(status):filter!=='all'&&filter!==status)return false;
  return !query||[row.title,row.result?.name,row.projectName,row.review?.kind,row.agent].filter(Boolean).join(' ').toLocaleLowerCase().includes(query);
 });
}

export const newestLetterFirst=(a,b)=>String(b.at||b.createdAt||'').localeCompare(String(a.at||a.createdAt||''));
export function composeLetterState(business,general,projectId=null){
 if(!Number.isSafeInteger(business?.revision)||business.revision<0)throw workspaceError();
 const data=business.data,projectRows=workspaceLetters(data,projectId);
 const project=projectId?data.projects.find(p=>p.id===projectId):null;
 if(projectId&&!project)throw Error('项目不存在。');
 if(!projectId&&(!Array.isArray(general?.jobs)||!Number.isSafeInteger(general.revision)||general.revision<0))throw workspaceError();
 const projectNames=new Map(data.projects.map(p=>[p.id,p.name]));
 const jobs=projectRows.map(job=>({...job,revision:business.revision,projectName:projectNames.get(job.projectId)}));
 if(!projectId)jobs.push(...general.jobs.map(job=>({...job,source:'task',projectId:null,revision:general.revision})));
 jobs.sort(newestLetterFirst);
 return {revision:projectId?business.revision:general.revision,project,projects:data.projects.map(({id,name})=>({id,name})),jobs,
  readOnly:business.publicReadOnly===true||business.maintenanceReadOnly===true,canCompose:!project||project.lifecycle==='active'&&!data.projectRounds?.some(record=>record.projectId===project.id)};
}
