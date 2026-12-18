export const PROJECT_ENTRY_TTL=30*60*1000;
export const projectEntryKey=id=>'noor.project-entry.v1:'+id;

export function projectEntryId(hash){
 const match=/^#\/projects\/([^/?#]+)(?:\?|$)/.exec(hash);
 try{return match?decodeURIComponent(match[1]):null;}catch{return null;}
}

export function validProjectPalette(value){
 return typeof value?.rgb==='string'&&/^\d{1,3} \d{1,3} \d{1,3}$/.test(value.rgb)&&
  value.rgb.split(' ').every(channel=>Number(channel)<=255)&&
  typeof value.opacity==='string'&&/^0\.\d{3}$/.test(value.opacity);
}

export function readProjectEntry(storage,id,now=Date.now()){
 try{
  const entry=JSON.parse(storage.getItem(projectEntryKey(id))),age=now-entry?.at;
  if(entry?.id===id&&age>=0&&age<PROJECT_ENTRY_TTL&&entry.data?.projects?.some(project=>project.id===id))return entry;
 }catch{}
 return null;
}

// Keep the records that the detail renderer and its linked previews use.
// The ordered project headers also determine the project's photograph.
export function cacheProjectEntry(storage,id,data,scene,palette){
 const forProject=rows=>(rows||[]).filter(row=>row.projectId===id);
 const jobs=forProject(data.agentWork?.jobs),activities=forProject(data.activities);
 const references=forProject(data.workspace.references);
 const materials=new Set(references.map(ref=>ref.materialId));
 for(const job of jobs)for(const ref of [...(job.inputs||[]),...(job.deliveries||[])])materials.add(ref.materialId);
 for(const event of activities)materials.add(event.workspace?.materialId||event.materialId);
 const projectData={
  isDemo:false,projects:data.projects,tasks:forProject(data.tasks),files:forProject(data.files),approvals:forProject(data.approvals),
  activities,preferences:data.preferences,projectRounds:forProject(data.projectRounds),agentWork:{jobs},
  workspace:{schema:data.workspace.schema,references,plans:forProject(data.workspace.plans),handoffs:forProject(data.workspace.handoffs),materials:data.workspace.materials.filter(material=>materials.has(material.id))}
 };
 try{
  const payload=JSON.stringify({id,at:Date.now(),scene,palette,data:projectData});
  if(payload.length<=250000)storage.setItem(projectEntryKey(id),payload);
 }catch{}
}

// Run in the shell head so the first paint cannot fall through to Projects'
// list cover or the home Hero while the workspace module is downloading.
export function bootProjectEntry(win,entry){
 const root=win.document.documentElement;
 root.dataset.projectEntry='';
 if(entry&&entry.palette){
  root.style.setProperty('--round-scene-rgb',entry.palette.rgb);
  root.style.setProperty('--round-panel-opacity',entry.palette.opacity);
 }
 if(root.dataset.showcase==='true'&&win.location.hostname==='business.ethansilas.com'){
  win.noorProjectRead=win.fetch('/api/noor/state',{
   credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout?.(12000)
  }).catch(()=>null);
 }
}
