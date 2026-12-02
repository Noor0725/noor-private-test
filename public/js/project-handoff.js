const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function handoffJobId(data,field,id){
 // The text workspace opens the latest delivery of a handoff. An older
 // approval stays accessible in its own review detail and links to its project.
 const job=data.agentWork?.jobs?.find(job=>{
  const tracked=/^ct_(?:job|upload)_/.test(job.id)||(job.provenance==='upload'&&job.id.startsWith('asset_upload_'));
  return tracked&&job.deliveries?.at(-1)?.[field]===id;
 });
 return job?.id;
}

export function letterUrl(params={},hostname=globalThis.location?.hostname){
 const local=['localhost','127.0.0.1','[::1]'].includes(hostname);
 const query=new URLSearchParams();
 for(const [key,value] of Object.entries(params))if(value!==undefined&&value!==null&&value!=='')query.set(key,value);
 return (local?'/connect/index.html':'/connect/')+(query.size?'?'+query:'');
}

// Keep the source page even when a project tab links to an approval or a different round.
export function projectLetterHref(href,id,query){
 const target=new URL(href,globalThis.location.origin);
 target.searchParams.set('from','project');
 if(target.searchParams.get('projectId')!==id)target.searchParams.set('fromProject',id);
 if(query.size)target.searchParams.set('projectQuery',query.toString());
 return target.pathname+target.search+target.hash;
}

export function legacyApprovalLetter(href,hostname){
 if(typeof href!=='string'||!/^#\/approvals(?:\?|$)/.test(href))return null;
 const q=new URLSearchParams(href.split('?')[1]);
 const status=q.get('status');
 return letterUrl({projectId:q.get('project'),approvalId:q.get('selected'),q:q.get('q'),
  filter:status==='done'?'done':status==='all'?'all':'pending_review'},hostname);
}

export function projectHandoffLink(data,projectId,{label='文字交接',jobId='',hostname}={}){
 if(!projectId||!data.projects?.some(project=>project.id===projectId))return '';
 return `<a class="text-link project-handoff" href="${escape(letterUrl({projectId,jobId},hostname))}">${escape(label)} ↗</a>`;
}
