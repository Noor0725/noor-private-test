import {reviewContextCurrent} from '../js/input-context.js';

const REVIEW_STATES={pending:'pending_review',confirmed:'confirmed',returned:'returned',superseded:'superseded'};
const workspaceError=()=>Error('工作区回执不完整，请刷新后重试。');

function storedInput(data,ref){
 if(!ref)return null;
 const material=data.workspace?.materials?.find(item=>item.id===ref.materialId);
 const version=material?.versions?.find(item=>item.id===ref.versionId);
 if(!version)return null;
 return {name:material.name,content:version.content||'',materialId:material.id,materialVersionId:version.id,attachment:version.attachment};
}

// Each immutable approval gets one letter. Its most recent agent delivery keeps
// the existing jobId so links from project pages still open that same letter.
export function workspaceLetters(data,projectId=null){
 if(data?.isDemo===true||!Array.isArray(data?.projects)||!Array.isArray(data?.approvals)||!Array.isArray(data?.files))throw workspaceError();
 const active=new Set(data.projects.filter(project=>project.lifecycle==='active').map(project=>project.id));
 const jobs=(data.agentWork?.jobs||[]).filter(j=>!projectId||j.projectId===projectId);
 const byApproval=new Map();
 const letters=[];
 for(const job of jobs){
  const deliveries=job.deliveries||[];
  deliveries.forEach((delivery,index)=>byApproval.set(delivery.approvalId,{job,delivery,latest:index===deliveries.length-1}));
  if(!deliveries.length&&/^ct_(job|upload)_/.test(job.id)){
   letters.push({id:job.id,title:job.title,status:'registered',agent:job.agent,projectId:job.projectId,
    createdAt:job.createdAt,at:job.updatedAt||job.createdAt,source:'task',canSubmit:active.has(job.projectId),input:storedInput(data,job.inputs?.[0])});
  }
 }
 for(const approval of data.approvals){
  if(projectId&&projectId!==approval.projectId)continue;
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
   result:{name:file.name,versionLabel:version.label,fileId:file.id,versionId:version.id,content:version.content||'',summary:version.summary||'',
    materialId:delivery?.materialId,materialVersionId:delivery?.materialVersionId,attachment:material?.attachment},
   review:{id:approval.id,status:approval.status,kind:approval.kind,question:approval.question,comment:approval.comment||''}
  });
 }
 return letters;
}

export function selectLetters(letters,filter='all',q=''){
 const query=q.trim().toLocaleLowerCase();
 return letters.filter(row=>{
  const status=row.status==='superseded'?'returned':row.status;
  if(filter==='done'?!['confirmed','returned'].includes(status):filter!=='all'&&filter!==status)return false;
  return !query||[row.title,row.result?.name,row.projectName,row.review?.kind,row.agent].filter(Boolean).join(' ').toLocaleLowerCase().includes(query);
 });
}

export function composeLetterState(business,general,projectId=null){
 if(!Number.isSafeInteger(business?.revision)||business.revision<0)throw workspaceError();
 const data=business.data,projectRows=workspaceLetters(data,projectId);
 const project=projectId?data.projects.find(p=>p.id===projectId):null;
 if(projectId&&!project)throw Error('项目不存在。');
 if(!projectId&&(!Array.isArray(general?.jobs)||!Number.isSafeInteger(general.revision)||general.revision<0))throw workspaceError();
 const projectNames=new Map(data.projects.map(p=>[p.id,p.name]));
 const jobs=projectRows.map(job=>({...job,revision:business.revision,projectName:projectNames.get(job.projectId)}));
 if(!projectId)jobs.push(...general.jobs.map(job=>({...job,source:'task',projectId:null,revision:general.revision})));
 jobs.sort((a,b)=>String(b.at||b.createdAt||'').localeCompare(String(a.at||a.createdAt||'')));
 return {revision:projectId?business.revision:general.revision,project,projects:data.projects.map(({id,name})=>({id,name})),jobs,
  readOnly:business.publicReadOnly===true||business.maintenanceReadOnly===true,canCompose:!project||project.lifecycle==='active'};
}

export function cloudLetters(client){
 const root='/api/noor/connect/v1';
 return {
  async read(projectId){
   const [biz,general]=await Promise.all([
    client.request('/api/noor/state'),
    projectId?null:client.request(root+'/state')
   ]);
   return composeLetterState(biz,general,projectId);
  },
  async write({path,projectId,body,job}){
   if(path.startsWith('/reviews/')&&job?.projectId){
    const {decision,comment,operationId,expectedRevision}=JSON.parse(body);
    const receipt=await client.request('/api/noor/command',{method:'POST',body:JSON.stringify({operationId,expectedRevision,action:'reviewDecide',args:{approvalId:job.review.id,decision,comment}})});
    if(receipt?.result?.id!==job.review.id||!Number.isSafeInteger(receipt.revision))throw workspaceError();
    return;
   }
   const suffix=projectId?'?'+new URLSearchParams({projectId}):'';
   const receipt=await client.request(root+path+suffix,{method:'POST',body});
   if(!Number.isSafeInteger(receipt?.revision)||!Array.isArray(receipt.jobs))throw workspaceError();
   if(path==='/jobs')return 'ct_job_'+JSON.parse(body).operationId;
  }
 };
}
