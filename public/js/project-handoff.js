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

export function projectHandoffLink(data,projectId,{label='文字交接',jobId='',hostname=globalThis.location?.hostname}={}){
 if(!projectId||!data.projects?.some(project=>project.id===projectId))return '';
 if(hostname==='127.0.0.1'||hostname==='localhost'){
  return `<button type="button" class="text-link project-handoff" data-noor-connect data-project="${escape(projectId)}">${escape(label)} ↗</button>`;
 }
 const params=new URLSearchParams({projectId});if(jobId)params.set('jobId',jobId);
 return `<a class="text-link project-handoff" href="/connect/?${escape(params)}">${escape(label)} ↗</a>`;
}
