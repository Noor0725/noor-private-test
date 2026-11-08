import {emptyPersonalWorkspace,validatePersonalWorkspace,createPersonalProject,editPersonalProject} from './personal-workspace.js';
import {CATEGORIES} from './workflow-model.js';

// This feature never reads, migrates, replaces or resets any earlier workspace.
export const LOCAL_PROJECT_KEY='noor.business.local-projects.v1';
export const LOCAL_PROJECT_SOURCE_KEY='noor.business.project-source.v1';
export const LOCAL_PROJECT_FORMAT='noor.business.local-projects/1';
export const LOCAL_PROJECT_NOTICE='仅保存在当前浏览器，不会云端同步。清除浏览器数据可能丢失项目，请定期导出备份。';
export const LOCAL_PROJECT_UNAVAILABLE='本地模式目前仅开放项目新建、编辑与备份。任务、审批、上传和 Agent 执行尚未开放。';
const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
export class LocalProjectError extends Error {
 constructor(message,code){super(message);this.name='LocalProjectError';this.code=code;}
}
const storageError=error=>new LocalProjectError(error?.name==='QuotaExceededError'?'浏览器存储空间不足，未保存本次修改。输入仍在，请先导出备份，勿清除浏览器数据。':'无法访问浏览器存储，未保存本次修改。输入仍在，请检查浏览器的存储权限。','storage');
function rawRead(storage){try{return storage.getItem(LOCAL_PROJECT_KEY);}catch(error){throw storageError(error);}}
function decode(raw){
 if(raw===null)return {raw:null,revision:0,data:emptyPersonalWorkspace()};
 try{
  const saved=JSON.parse(raw);
  if(saved?.format!==LOCAL_PROJECT_FORMAT||!Number.isSafeInteger(saved.revision)||saved.revision<1)throw Error('format');
  validatePersonalWorkspace(saved.data);
  // A project-only namespace must not silently activate imported cloud resources.
  const d=saved.data,w=d.workspace;
  if(d.tasks.length||d.files.length||d.approvals.length||w.materials.length||w.references.length||w.plans.length||w.handoffs.length||d.agentWork)throw Error('scope');
  return {raw,revision:saved.revision,data:d};
 }catch{throw new LocalProjectError('本地项目记录无法读取，原记录未改动。请先导出原始备份，不要清除浏览器数据。','invalid');}
}
export function readLocalProjectSource(storage){try{return storage.getItem(LOCAL_PROJECT_SOURCE_KEY)==='local'?'local':'demo';}catch{return 'demo';}}
export function rememberLocalProjectSource(storage,scope){
 if(!['demo','local'].includes(scope))throw new LocalProjectError('请选择示例项目或本地项目。','scope');
 try{storage.setItem(LOCAL_PROJECT_SOURCE_KEY,scope);}catch(error){throw storageError(error);}
}
export function localProjectActionAllowed(scope,action){return scope==='local'&&['new-project','edit-project'].includes(action);}
export function localProjectFormAllowed(scope,formId){return scope==='local'&&formId==='local-project-form';}
export function localProjectRoute(data,route,{reset=false}={}){
 const path=[...(route?.path||['projects'])],q=reset?new URLSearchParams():new URLSearchParams(route?.q);
 if(reset)path.splice(1);
 else{
  const exists=(records,id)=>records?.some(record=>record.id===id);
  if(path[0]==='projects'&&path[1]&&!exists(data.projects,path[1])){path.splice(1);q.delete('tab');}
  if(q.has('project')&&!exists(data.projects,q.get('project'))){q.delete('project');q.delete('step');q.delete('view');}
  const collections={projects:data.projects,approvals:data.approvals,artifacts:data.files,library:data.workspace?.materials,activity:data.activities,agents:data.agentWork?.jobs};
  if(q.has('selected')&&!exists(collections[path[0]],q.get('selected')))for(const key of ['selected','version','tab'])q.delete(key);
  for(const [key,records] of Object.entries({projectId:data.projects,task:data.tasks,taskId:data.tasks,file:data.files,fileId:data.files,material:data.workspace?.materials,materialId:data.workspace?.materials,approval:data.approvals,approvalId:data.approvals,job:data.agentWork?.jobs,jobId:data.agentWork?.jobs}))if(q.has(key)&&!exists(records,q.get(key)))q.delete(key);
  if(q.has('version')&&![...(data.files||[]),...(data.workspace?.materials||[])].some(file=>exists(file.versions,q.get('version'))))q.delete('version');
  if(path[0]==='workflows'&&!data.projects?.length)for(const key of ['project','step','view','template'])q.delete(key);
 }
 return {path,q,hash:'#/'+path.join('/')+(q.size?'?'+q:'')};
}
export function resetProjectSourceContexts(stream){
 // Hidden chapters must not reassert IDs from the previous source on focus.
 stream?.resetStreamContexts();
}
export function revealSavedLocalProject(projectId,{capture,close,navigate}){
 if(typeof projectId!=='string'||!/^[a-zA-Z0-9_-]+$/.test(projectId))throw new LocalProjectError('项目标识无效，未跳转。','route');
 // Stop the old chapter's focus/scroll observers before closing the dialog.
 // Native close and the later close event must not restore an old route.
 capture?.();close({restoreFocus:false});return navigate('#/projects/'+projectId,{direction:'local-save'});
}
export function createLocalProjectStore({storage,locks}={}){
 return {
  read:()=>decode(rawRead(storage)),
  backup(){const raw=rawRead(storage);return raw??JSON.stringify({format:LOCAL_PROJECT_FORMAT,revision:0,data:emptyPersonalWorkspace()},null,2);},
  async importProjects({expectedRaw,text,now=new Date().toISOString()}){
   if(typeof text!=='string'||text.length>2_000_000)throw new LocalProjectError('请选择小于 2 MB 的项目备份。','invalid');
   const imported=decode(text);
   if(!locks?.request)throw new LocalProjectError('请使用支持 Web Locks 的新版浏览器导入。','lock');
   return locks.request(LOCAL_PROJECT_KEY,{mode:'exclusive'},()=>{
    const current=decode(rawRead(storage));
    if(current.raw!==expectedRaw)throw new LocalProjectError('记录已被其他标签页修改，请刷新核对后重新导入。','conflict');
    const data=structuredClone(current.data),ids=new Set([...data.projects,...data.activities].map(p=>p.id));
    for(const project of imported.data.projects){
     if(ids.has(project.id))throw new LocalProjectError('备份中存在相同项目标识，未导入。请在现有项目中编辑，或选择另一份备份。','conflict');
     createPersonalProject(data,project,now,project.id);ids.add(project.id);
    }
    validatePersonalWorkspace(data);
    if(!imported.data.projects.length)throw new LocalProjectError('备份中没有可导入的项目。','invalid');
    const revision=current.revision+1,raw=JSON.stringify({format:LOCAL_PROJECT_FORMAT,revision,data});
    try{storage.setItem(LOCAL_PROJECT_KEY,raw);}catch(error){throw storageError(error);}
    return {raw,revision,data};
   });
  },
  async saveProject({scope,expectedRaw,projectId,input,now,id}){
   if(scope!=='local')throw new LocalProjectError('示例项目保持只读，请先切换到本地项目。','scope');
   // Web Locks serialize the compare-and-write across tabs. Without a real lock
   // we fail closed rather than pretend localStorage offers transactions.
   if(!locks?.request)throw new LocalProjectError('当前浏览器不支持安全的多标签页保存。请用支持 Web Locks 的新版浏览器打开网站。输入已保留。','lock');
   return locks.request(LOCAL_PROJECT_KEY,{mode:'exclusive'},()=>{
    const current=decode(rawRead(storage));
    if(current.raw!==expectedRaw)throw new LocalProjectError('另一个标签页已修改本地项目。本次未保存，输入已保留。请刷新记录、核对最新内容后再保存。','conflict');
    const data=structuredClone(current.data);
    const project=projectId?editPersonalProject(data,projectId,input,now,id):createPersonalProject(data,input,now,id);
    validatePersonalWorkspace(data);
    const revision=current.revision+1;
    const raw=JSON.stringify({format:LOCAL_PROJECT_FORMAT,revision,data});
    try{storage.setItem(LOCAL_PROJECT_KEY,raw);}catch(error){throw storageError(error);}
    return {raw,revision,data,project};
   });
  }
 };
}
export function localProjectSourceMarkup({scope='demo',projects=[],loading=false,error=false}={}){
 const local=scope==='local',disabled=loading?' disabled':'',writeDisabled=loading||error?' disabled':'';
 return `<section class="local-project-source" data-project-source-bar aria-label="项目数据来源">
  <div class="local-project-source-main"><div class="local-project-source-toggle" role="group" aria-label="选择项目来源"><button type="button" data-project-source="demo" aria-pressed="${!local}"${disabled}>示例项目</button><button type="button" data-project-source="local" aria-pressed="${local}"${disabled}>本地项目</button></div><span class="local-project-count">${loading?'读取中':`${projects.length} 个${local?'本地':'示例'}项目`}</span>
  ${local?`<div class="local-project-buttons"><button type="button" class="primary-button" data-action="new-project"${writeDisabled}>＋ 新建项目</button>${projects.length?`<label class="local-project-edit-picker"><span>编辑项目</span><select data-local-project-editor aria-label="选择要编辑的本地项目"${writeDisabled}><option value="">选择项目…</option>${projects.map(p=>`<option value="${escape(p.id)}">${escape(p.name)}</option>`).join('')}</select></label>`:''}<button type="button" class="outline-button" data-action="local-project-backup"${disabled}>导出备份</button><button type="button" class="outline-button" data-action="local-project-refresh"${disabled}>刷新记录</button></div>`:''}</div>
  <p class="local-project-boundary">${local?LOCAL_PROJECT_NOTICE:'当前是只读合成示例。切换到“本地项目”即可新建自己的项目，示例不会混入。'}</p>
  ${local&&!projects.length&&!loading&&!error?'<p class="local-project-empty">从第一个项目开始。填写目标、阶段与下一步，项目列表和工作流会使用同一份真实记录。</p>':''}
 </section>`;
}
const renderedSourceBars=new WeakMap();
export function syncLocalProjectSourceBar(container,options){
 if(!container)return null;
 const markup=localProjectSourceMarkup(options),existing=container.querySelector(':scope > [data-project-source-bar]');
 // A stream renderer may retain an unchanged business body. Source controls
 // have their own loading/error/count state, so synchronize them independently.
 if(existing&&renderedSourceBars.get(existing)===markup)return existing;
 const active=container.ownerDocument?.activeElement;
 const focus=active&&existing?.contains(active)?{source:active.dataset.projectSource,action:active.dataset.action,editor:active.hasAttribute('data-local-project-editor')}:null;
 if(existing)existing.outerHTML=markup;else container.insertAdjacentHTML('afterbegin',markup);
 const bar=container.querySelector(':scope > [data-project-source-bar]');
 if(bar){
  renderedSourceBars.set(bar,markup);
  if(focus)for(const control of bar.querySelectorAll('[data-project-source],[data-action],[data-local-project-editor]')){
   if(focus.source&&control.dataset.projectSource===focus.source||focus.action&&control.dataset.action===focus.action||focus.editor&&control.hasAttribute('data-local-project-editor')){control.focus({preventScroll:true});break;}
  }
 }
 return bar;
}
export function localProjectForm(project){
 const field=(label,name,value='',max=160,required=false)=>`<label>${label}<input name="${name}" value="${escape(value)}" maxlength="${max}" ${required?'required':''}></label>`;
 const area=(label,name,value='',max=2000)=>`<label>${label}<textarea name="${name}" maxlength="${max}" rows="3">${escape(value)}</textarea></label>`;
 return `<form id="local-project-form"${project?` data-project="${escape(project.id)}"`:''}>
 ${field('项目名称','name',project?.name,160,true)}<label>业务类型<select name="category">${CATEGORIES.map(category=>`<option${(project?.category||'个人项目')===category?' selected':''}>${category}</option>`).join('')}</select></label>
 ${field('负责人','owner',project?.owner||'本人',80)}<label>截止日期（可留空）<input type="date" name="deadline" value="${escape(project?.deadline)}"></label>
 ${area('项目目标','description',project?.description)}${area('验收标准','acceptance',project?.acceptance)}${field('当前阶段','stage',project?.stage||'需求整理')}${area('下一步','next',project?.next,500)}
 <p class="notice">${LOCAL_PROJECT_NOTICE} 本次只记录项目，不上传资料、不启动 Agent。</p><p class="form-error" role="alert"></p><div class="button-row"><button type="button" class="outline-button" data-action="close-dialog">取消</button><button type="submit" class="primary-button">${project?'保存项目修改':'创建本地项目'}</button></div></form>`;
}
