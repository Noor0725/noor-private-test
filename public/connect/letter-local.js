import {createDiskProjectStore} from '../js/local-disk-store.js';
import {localLetterResultId,saveTextTask,textFileForTask} from '../js/local-text-tasks.js';
import {registerTextArtifact,saveTask,submitVersion} from '../js/personal-workspace.js';
import {decide} from '../js/workflow-model.js';
import {workspaceLetters} from './letter-inbox.js';

function conflict(message){
 return Object.assign(new Error(message),{status:409});
}
function activeProject(data,projectId){
 const projects=data.projects.filter(project=>project.lifecycle==='active');
 return projectId?projects.find(project=>project.id===projectId):(projects.length===1?projects[0]:null);
}

export function localLetterState({data,revision},projectId){
 const project=data.projects.find(p=>p.id===projectId)||null;
 if(projectId&&!project)throw Object.assign(new Error('项目不存在。'),{status:404});
 const jobs=workspaceLetters(data,projectId);
 const names=new Map(data.projects.map(p=>[p.id,p.name]));
 const usedReviews=new Set();
 const letters=[];
 for(const task of data.tasks){
  if(projectId&&task.projectId!==projectId)continue;
  const file=textFileForTask(data,task.id);
  const input=file?.versions.find(v=>v.id===file.currentVersionId);
  if(!input)continue;
  const review=jobs.findLast(job=>job.review?.id&&job.result?.fileId===localLetterResultId(task.id));
  if(review)usedReviews.add(review.review.id);
  const active=data.projects.some(p=>p.id===task.projectId&&p.lifecycle==='active');
  letters.push({...review,id:task.id,title:task.title,source:'task',projectId:task.projectId,
   createdAt:input.at,status:review?.status||(task.status==='done'?'confirmed':'registered'),
   input:{name:file.name,content:input.content},canSubmit:active&&task.status!=='done'&&(!review||review.status==='returned')});
 }
 const all=[...letters,...jobs.filter(job=>!usedReviews.has(job.review?.id))]
  .map(job=>({...job,revision,projectName:names.get(job.projectId)}))
  .sort((a,b)=>String(b.at||b.createdAt||'').localeCompare(String(a.at||a.createdAt||'')));
 return {revision,jobs:all,
  project,projects:data.projects.map(({id,name,lifecycle})=>({id,name,lifecycle})),canCompose:!!activeProject(data,projectId)};
}

export function createLocalLetters(store=createDiskProjectStore()){
 return {
  async read(projectId){return localLetterState(await store.read(),projectId);},
  async write({path,projectId,body}){
   const fields=typeof body==='string'?JSON.parse(body):body;
   const {operationId,expectedRevision}=fields;
   if(typeof operationId!=='string'||!Number.isSafeInteger(expectedRevision)||expectedRevision<0)
    throw new Error('操作版本无效，请重新读取。');
   const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([projectId||null,path,fields])));
   const key='letter-'+Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
   const current=await store.read(),data=current.data;
   if(data.tasks.some(t=>t.id===key))return key;
   if(data.approvals.some(a=>a.id===key)||data.activities.some(e=>e.id===key))return;
   if(current.revision!==expectedRevision)throw conflict('本机记录已更新，请重新读取。');
   const now=new Date().toISOString();
   if(path==='/jobs'){
    const project=activeProject(data,projectId);
    if(!project)throw conflict('请选择一个进行中的项目。');
    saveTextTask(data,{projectId:project.id,title:fields.title,content:fields.instruction},now,key);
   }else if(/^\/jobs\/[^/]+\/result$/.test(path)){
    const id=decodeURIComponent(path.split('/')[2]),task=data.tasks.find(t=>t.id===id&&(!projectId||t.projectId===projectId));
    if(!task||!textFileForTask(data,id)||task.status==='done'||data.files.some(file=>file.id===localLetterResultId(id)))throw conflict('这条交接当前无法提交结果。');
    const file=registerTextArtifact(data,{projectId:task.projectId,name:fields.name,content:fields.content,summary:fields.summary},now,localLetterResultId(id));
    submitVersion(data,{fileId:file.id,versionId:file.currentVersionId,kind:'内容审核',question:'请审阅本次交接结果。'},now,key);
   }else if(/^\/reviews\/[^/]+$/.test(path)){
    const id=decodeURIComponent(path.split('/')[2]),review=data.approvals.find(a=>a.id===id&&(!projectId||a.projectId===projectId));
    if(!review||!activeProject(data,review.projectId))throw conflict('当前项目无法处理这条审批。');
    decide(data,id,fields.decision,fields.comment||'',now,key);
    const task=data.tasks.find(t=>t.projectId===review.projectId&&localLetterResultId(t.id)===review.fileId);
    if(task&&fields.decision==='confirmed'&&task.status!=='done')saveTask(data,{...task,status:'done'},now,key+'-done');
   }else throw new Error('未识别的交接操作。');
   try{await store.saveData({expectedRaw:current.raw,data});}
   catch(error){if(error.code==='conflict')throw conflict(error.message);throw error;}
   if(path==='/jobs')return key;
  }
 };
}
