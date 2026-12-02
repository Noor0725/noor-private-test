import {workspaceLetters,roundLetter} from './letter-state.js';
import {navigateLetter} from './letter-navigation.js';

export const ENVELOPE_URL='/connect/letter/envelope-v1.webp';
const key='noor.letter-preview.v1';
const ttl=60000;
const short=text=>typeof text==='string'?text.slice(0,1600):'';
const documentSummary=doc=>doc&&({name:doc.name,versionLabel:doc.versionLabel,agent:doc.agent,
 content:short(doc.content),contentTruncated:(doc.content||doc.summary||'').length>1600,summary:short(doc.summary),fileId:doc.fileId,versionId:doc.versionId,
 materialId:doc.materialId,materialVersionId:doc.materialVersionId,
 attachment:doc.attachment&&{fileId:doc.attachment.fileId,name:doc.attachment.name,mime:doc.attachment.mime,size:doc.attachment.size}});

export function targetLetter(jobs,{id,approval}){
 return (approval&&jobs.find(job=>job.review?.id===approval))||(id&&jobs.find(job=>job.id===id));
}

export function saveLetterPreview(storage,target,data,revision,now=Date.now()){
 const {searchParams:q}=target,projectId=q.get('projectId');
 const project=data?.projects?.find(item=>item.id===projectId);
 if(!project||data.isDemo||!Number.isSafeInteger(revision))return;
 const wanted={id:q.get('jobId'),approval:q.get('approvalId')};
 const record=data.projectRounds?.find(row=>row.projectId===projectId);
 const number=wanted.id?Number(/^round:(\d+)$/.exec(wanted.id)?.[1]):!wanted.approval&&(record?.finalRound||record?.rounds.length);
 let job;
 if(record?.rounds[number-1])job=roundLetter(data,project,record,number-1);
 else{
  const jobs=workspaceLetters(data,projectId);
  job=targetLetter(jobs,wanted)||(!wanted.id&&!wanted.approval&&jobs.sort((a,b)=>
   String(b.at||b.createdAt||'').localeCompare(String(a.at||a.createdAt||'')))[0]);
 }
 if(!job&&(wanted.id||wanted.approval))return;
 const preview=job?{id:job.id,title:job.title,status:job.status,projectId,projectName:project.name,
  source:job.source,round:job.round,roundNote:short(job.roundNote),agent:job.agent,at:job.at,createdAt:job.createdAt,
  owner:job.owner,submissions:job.submissions,previousComment:short(job.previousComment),roundCount:job.roundCount,
  input:documentSummary(job.input),result:documentSummary(job.result),documents:job.documents?.map(documentSummary),
  review:job.review&&{id:job.review.id,status:job.review.status,question:short(job.review.question),comment:short(job.review.comment)},
  canSubmit:false,canDecide:false}:null;
 storage.setItem(key,JSON.stringify({at:now,search:target.search,revision,project:{id:projectId,name:project.name},jobs:preview?[preview]:[]}));
}

export function takeLetterPreview(storage,target,now=Date.now()){
 const raw=storage.getItem(key);
 if(!raw)return null;
 storage.removeItem(key);
 const saved=JSON.parse(raw),age=now-saved.at,pid=target.searchParams.get('projectId');
 if(!pid||!Number.isFinite(age)||age<0||age>=ttl||saved.search!==target.search||saved.project?.id!==pid||
    !Array.isArray(saved.jobs)||saved.jobs.some(job=>job.projectId!==pid))return null;
 return {...saved,projects:[saved.project],readOnly:true,canCompose:false};
}

export function mountLetterLinks(doc,getSnapshot){
 const win=doc.defaultView,prefetched=new Set();
 let pending=null;
 function link(event){
  const a=event.target.closest?.('a[href^="/connect/"]');
  return a&&a.origin===win.location.origin?a:null;
 }
 function prefetch(href,kind){
  if(prefetched.has(href))return;
  const hint=doc.createElement('link');hint.rel='prefetch';hint.as=kind;hint.href=href;
  prefetched.add(href);doc.head.append(hint);
 }
 function warm(event){
  const a=link(event);if(!a)return;
  prefetch(a.href,'document');
  prefetch(ENVELOPE_URL,'image');
 }
 doc.addEventListener('pointerover',warm,{passive:true});
 doc.addEventListener('focusin',warm);
 doc.addEventListener('pointerdown',warm,{passive:true});
 doc.addEventListener('click',event=>{
  const a=link(event);
  if(!a||event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||
     a.hasAttribute('download')||a.target&&a.target!=='_self')return;
  event.preventDefault();if(pending)return;
  pending=a;a.setAttribute('aria-busy','true');
  const target=new URL(a.href);
  try{const snapshot=getSnapshot();if(snapshot)saveLetterPreview(win.sessionStorage,target,snapshot.data,snapshot.revision);}catch{}
  let sent=false;
  const follow=()=>{if(sent)return;sent=true;win.clearTimeout(fallback);navigateLetter(doc,target.href);};
  const fallback=win.setTimeout(follow,80);
  win.requestAnimationFrame(()=>win.setTimeout(follow,0));
 });
 win.addEventListener('pageshow',()=>{pending?.removeAttribute('aria-busy');pending=null;delete doc.documentElement.dataset.letterLeave;});
 // Touch and keyboard users may open a letter without any hover interval.
 return function prepareEnvelope(){
  if(win.navigator.connection?.saveData)return;
  prefetch(ENVELOPE_URL,'image');
  prefetch('/connect/connect.css','style');
  prefetch('/connect/paper.css','style');
  const modules=doc.querySelector('meta[name="noor-letter-modules"]')?.content;
  if(modules)for(const url of modules.split(' '))prefetch(url,'script');
 };
}
