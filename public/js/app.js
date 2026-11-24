import {saveTextTask,textFileForTask} from './local-text-tasks.js';
import {createDiskProjectStore,DISK_NOTICE} from './local-disk-store.js';
import {mountLocalProjectPanel} from './local-project-panel.js';
// Local projects use the shared page context; no detached panel.
import {LOCAL_PROJECT_KEY,LOCAL_PROJECT_UNAVAILABLE,createLocalProjectStore,readLocalProjectSource,rememberLocalProjectSource,localProjectActionAllowed,localProjectFormAllowed,localProjectRoute,resetProjectSourceContexts,revealSavedLocalProject,syncLocalProjectSourceBar,localProjectForm} from './local-project-workspace.js';
import {applyDrawerTheme} from './drawer-theme.js';
import {internalActionMarkup,convertInternalAnchors} from './internal-actions.js';
import {revealDialog,cancelDialogMotion} from './interaction-motion.js';
import {mountDetailInspector} from './detail-inspector.js';
import {readRoute,detailPresentation,readingTransition,mountDetailNavigation,plainRouteClick} from './detail-navigation.js';
import {mountReferencePageTransition} from './reference-page-transition.js';
import {mountCategoryLoop} from './category-loop.js';
import {mountLibraryLoop} from './library-loop.js';
import {detailPageMarkup} from './detail-page.js';
import {quickActionsMarkup,mountQuickActions} from './quick-actions.js';
import {presentationReady} from './boot.js';
import {readDisplayMode,navigateDisplayMode,publicDynamicOnly} from './display-mode.js';
import {mountDisplayMode} from './display-mode.js';
import {parseManifestFile,requestStreamBackup} from './manifest-client.js';
import {MAX_CONTAINER_BYTES} from './manifest-format.js';
import {cancelMultipart} from './multipart-client.js';
import {request as cloudRequest,cloudCommand,discardPending,uploadFile,downloadFile,downloadBackup,parseCloudBackup,restoreCloud,setCloudWriteCsrf,CLOUD_BACKUP_LIMIT} from './cloud-client.js';
import {readLocalFile,decodeBytes,FILE_LIMIT_NOTE,MAX_WORKSPACE_BYTES,verifyBackupImages} from './local-files.js';
import {makeBackup,parseBackup,backupSummary,replaceFromPreview} from './backup.js';
import {createDraftStore} from './form-drafts.js';
import {jobs,agentJobState} from './agent-work.js';
import {mountAgentStatus,agentForm} from './agent-status.js';
import {PERSONAL_STORAGE_KEY,WORKSPACE_SELECTION_KEY,emptyPersonalWorkspace,readPersonalWorkspace,savePersonalWorkspace,exportPersonalWorkspace,createPersonalProject,editPersonalProject,saveTask,registerTextArtifact,savePersonalVersion,submitVersion} from './personal-workspace.js';
import {personalProjectForm,taskForm,artifactForm,submitForm} from './personal-forms.js';
// Local demo only. Nine pages share version-bound project, approval and input state.
import {emptyWorkspace,migrateWorkspace,materialVersion,linkMaterial,setTemplate,recordHandoff,runForProject,createSource,updateSource,saveFileSource} from './workspace-model.js';
import {applyPageTheme} from './page-theme-shell.js';
import {themePreferences,THEME_STORAGE_KEY,LEGACY_THEME_KEY} from './theme-preferences.js';
import {themeStatus} from './theme-editor.js';
import {STORAGE_KEY,CATEGORIES,AGENTS,WorkflowError,validateWorkflow,counts,fileVersion,decide,createProject,publishTextVersion} from './workflow-model.js';
import {e,url,overview,renderPage as renderBusinessPage} from './workflow-views.js';
const stream=readDisplayMode()==='dynamic'?await import('./dynamic-stream.js'):null;
const captureStream=()=>stream?.captureStream();
const streamMarkup=(...args)=>stream.streamMarkup(...args);
const mountStream=(...args)=>stream?.mountStream(...args);
// A theme preview crosses presentation documents without saving the draft.
try{
 const raw=sessionStorage.getItem('noor.theme-preview-transfer');
 if(raw && readDisplayMode()==='static'){
  sessionStorage.removeItem('noor.theme-preview-transfer');const transfer=JSON.parse(raw);
  if(transfer.snapshot===themePreferences.snapshot && transfer.legacySnapshot===themePreferences.legacySnapshot && Date.now()-transfer.at<30000){
   for(const [page,id] of Object.entries(transfer.draft||{}))themePreferences.set(page,id);
   themePreferences.preview=true;
  }
 }
}catch{}
const drafts=createDraftStore();
const $=s=>document.querySelector(s),dialog=$('#detail-dialog');
const detailPage=document.createElement('section');detailPage.id='detail-page';detailPage.className='noor-detail-page';detailPage.hidden=true;detailPage.setAttribute('aria-label','详情工作区');$('#route-view').after(detailPage);
const pageTransition=stream?mountReferencePageTransition(document.body):null;
let displayedHref=location.hash||'#/overview',viewRendered=false,queuedRender=false,navigationGeneration=0;
const blank=(scope='demo')=>['personal','local'].includes(scope)?emptyPersonalWorkspace():({isDemo:true,schema:3,projects:[],tasks:[],files:[],approvals:[],activities:[],preferences:{density:'standard',reducedMotion:false},workspace:emptyWorkspace()});
const localProjectStorage={getItem:key=>window.localStorage.getItem(key),setItem:(key,value)=>window.localStorage.setItem(key,value)};
const localProjects=createDiskProjectStore();
let localSnapshot=null,localSaving=false;
let dialogCloseRestoresFocus=true;
const localDraftBases=new Map();
const isMacWorkspace=['127.0.0.1','localhost'].includes(location.hostname);
const isShowcase=document.documentElement.dataset.showcase==='true';
const SHOWCASE_SCOPE_KEY='noor.showcase.workspace';
let ownerCloud={authenticated:false,csrf:''};
let initialScope=isMacWorkspace?readLocalProjectSource(localProjectStorage):'demo';
let state={scope:initialScope,data:blank(initialScope),mode:'normal',error:'',loading:false,hasLoaded:false,lastReadAt:null,opener:null,openerSelector:null,toastTimer:null};
const storageKey=()=>state.scope==='local'?LOCAL_PROJECT_KEY:state.scope==='personal'?PERSONAL_STORAGE_KEY:STORAGE_KEY;
const localSourceBar=document.createElement('div');localSourceBar.id='local-project-source-bar';$('#workspace-scope-bar').after(localSourceBar);
const themePreviewBar=document.createElement('aside');themePreviewBar.className='theme-preview-bar';themePreviewBar.setAttribute('aria-label','页面风格预览');themePreviewBar.hidden=true;document.body.append(themePreviewBar);
let pendingRestore=null,cloudRevision=0,cloudSaving=false,cloudUploading=false;
let cleanupAgentStatus=()=>{},cleanupDetailVideos=()=>{};
let cleanupQuickActions=()=>{};
let cleanupLibraryLoop=()=>{};
let renderGeneration=0,lastPath='',decisionBusyUntil=0,workspaceSeed=null,storageSnapshot=null;
async function readWorkspaceSeed(){if(!workspaceSeed){const res=await fetch('./data/workspace-v1.json',{cache:'no-store'});if(!res.ok)throw new Error('资料库示例读取失败');workspaceSeed=await res.json();}return workspaceSeed;}
const uuid=prefix=>`${prefix}-${crypto.randomUUID()}`;
function route(){return readRoute(location.hash)||readRoute('#/overview');}
function renderPage(data,path,q,mode){const safe=['local','demo'].includes(state.scope)?localProjectRoute(data,{path,q}):{path,q};return renderBusinessPage(data,safe.path,safe.q,mode);}
function replaceProjectLocation(href){
 const historyState={...history.state,noorPage:{href,index:history.state?.noorPage?.index??0}};delete historyState.noorInspector;
 history.replaceState(historyState,'',location.pathname+location.search+href);window.dispatchEvent(new Event('noor:route-context'));
}
function go(path,params={}){navigation.navigate(url(path,params));}
function toast(msg){clearTimeout(state.toastTimer);$('#toast').textContent=msg;$('#toast').hidden=false;state.toastTimer=setTimeout(()=>$('#toast').hidden=true,4500);}
function show(title,body,opener=document.activeElement,{animate=true}={}){
 dialog.dataset.workspaceScope=state.scope;
 if(stream)applyDrawerTheme(dialog,opener,route().path[0]);
 state.opener=opener;state.openerSelector=opener?.id?'#'+CSS.escape(opener.id):opener?.dataset.action?`[data-action="${CSS.escape(opener.dataset.action)}"]`:null;
 $('#detail-title').textContent=title;$('#detail-content').innerHTML=stream?internalActionMarkup(body):body;const upload=dialog.querySelector('.library-inspector-upload');if(upload)$('#detail-title').append(upload);dialog.querySelector('.dialog-eyebrow').textContent=dialog.dataset.inspectorPage==='library'?'NOOR / 资料库':state.scope==='local'?'NOOR / 本机工作区':state.scope==='personal'?'NOOR':'NOOR';const form=dialog.querySelector('form');if(form&&!form.dataset.filter){const saved=drafts.read(form.id,form.dataset);if(saved){for(const [name,value] of Object.entries(saved)){const input=form.elements.namedItem(name);if(input&&input.type!=='file')input.value=value;}const note=document.createElement('p');note.className='notice';note.textContent='已恢复当前页面会话的文字草稿；文件请重新选择。';form.prepend(note);}const note=document.createElement('p');note.className='subtle';note.textContent='失败后保留输入；关闭可在本页重新打开恢复草稿。刷新或关闭网页前请保存。';form.append(note);}const review=dialog.querySelector('[data-review]'),comment=dialog.querySelector('#review-comment');if(review&&comment)comment.value=drafts.read('review-comment',{aid:review.dataset.review})?.comment||'';dialog.showModal();if(animate){revealDialog(dialog);dialog.querySelector('.close-button').focus();}else cancelDialogMotion(dialog);
}
const ownerActions=new Set(['new-project','edit-project','new-task','edit-task','task-state','new-artifact','submit-version','new-source','file-source','source-version','link-material','handoff','new-version','import-backup','download-before-restore','apply-restore','reclaim-uploads','agent-report','agent-link','agent-register','agent-update','agent-retry','agent-attach','agent-deliver','agent-upload']);
function publicOwnerAction(b){return state.scope==='personal'&&state.publicReadOnly&&(ownerActions.has(b.dataset.action)||Boolean(b.dataset.decision)||b.dataset.mode==='CREATE');}
function showOwnerAccess(){show('此操作需要工作区所有者权限','<p>当前为公开只读访问。修改已有记录、审批、恢复与工作区设置需要所有者登录后操作。</p><p>公开访客可以查看资料与附件，也可通过已开放入口新增文件或提交浏览器自报；自报保持未核验，不会自动通过审批。</p><div class="button-row"><a class="primary-button" href="/public-submit.html">新增文件 / 浏览器自报</a><button class="outline-button" data-action="close-dialog">返回查看</button></div>');}
function rememberForm(form){if(!form?.id||form.dataset.filter)return;drafts.save(form.id,form.dataset,Object.fromEntries([...new FormData(form)].filter(([,v])=>typeof v==='string')));}
dialog.addEventListener('input',event=>rememberForm(event.target.closest('form')));
document.addEventListener('input',event=>{if(event.target.id==='review-comment'){const aid=event.target.closest('.night-review-detail')?.querySelector('[data-review]')?.dataset.review||document.querySelector('[data-review]')?.dataset.review;if(aid)drafts.save('review-comment',{aid},{comment:event.target.value});}});
window.addEventListener('beforeunload',event=>{if(drafts.size||cloudUploading||cloudSaving||localSaving){event.preventDefault();event.returnValue='';}});
function close({restoreFocus:shouldRestore=true}={}){if(cloudUploading||cloudSaving||localSaving){toast('请先取消上传或等待校验完成');return;}if(dialog.open){dialogCloseRestoresFocus=shouldRestore;dialog.close();}}
dialog.addEventListener('cancel',event=>{if(event.target!==dialog)return;if(cloudUploading||cloudSaving||localSaving){event.preventDefault();toast('请先取消上传或等待校验完成');}});
function restoreFocus(){const target=state.opener?.isConnected?state.opener:state.openerSelector?$(state.openerSelector):$('#page-title');target?.focus({preventScroll:true});}
// close event fires after synchronous render, so resolve the original trigger again.
 dialog.addEventListener('close',()=>{if(dialog.open)return;cancelDialogMotion(dialog);pendingRestore=null;const shouldRestore=dialogCloseRestoresFocus;dialogCloseRestoresFocus=true;if(shouldRestore)restoreFocus();});
 dialog.addEventListener('click',event=>{if(event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)close();}});
const inspector=mountDetailInspector({dialog,render:({path,q})=>renderPage(state.data,path,q,state.mode),show,close,navigate:href=>navigation.navigate(href),returnToParent:()=>navigation.back()});
const navigation=mountDetailNavigation({onNavigate:change=>{close();navigatePage(change);}});
if(stream){convertInternalAnchors(document);document.addEventListener('click',event=>{const b=event.target.closest('[data-noor-route]');if(!b||event.defaultPrevented||!plainRouteClick(event,b))return;event.preventDefault();const href=b.dataset.noorRoute;if(inspector.open(href,b))return;navigation.navigate(href);});}
async function mutate(change){
 if(state.scope!=='local'||state.loading||state.error||!localSnapshot||localSaving)throw Error('请先读取有效的本地工作区。');
 const data=structuredClone(state.data);change(data);localSaving=true;
 try{const result=await localProjects.saveData({expectedRaw:localSnapshot.raw,data});localSnapshot=result;state.data=result.data;state.lastReadAt=new Date().toISOString();await render();}
 finally{localSaving=false;}
}

async function switchProjectSource(scope,trigger){
 if(scope==='local'&&!isMacWorkspace){show('打开本机项目','<p>真实项目保存在你的 Mac。先双击“启动新版.command”，再打开本机工作区。</p><p><a class="primary-button" href="http://127.0.0.1:8773/#/projects" target="_blank" rel="noopener">打开本机工作区 ↗</a></p>');applyDrawerTheme(dialog,trigger,route().path[0],true);return;}
 if(scope==='personal'&&!(isShowcase&&ownerCloud.authenticated)){show('本人云端工作区','<p>匿名访客继续看示例，不会读取云端记录。请先用 GitHub 登录本人账号，再切换到云端工作区。登录后仍可返回示例。</p><p><a class="primary-button" href="/api/noor/auth/github/start">登录本人账号</a></p>');applyDrawerTheme(dialog,trigger,route().path[0],true);return;}
 if(!['demo','local','personal'].includes(scope)||state.loading||localSaving||cloudSaving||scope===state.scope)return;
 const chapterId=trigger?.closest('.dynamic-chapter')?.id;
 const cleanRoute=scope==='personal'?{hash:location.hash||'#/overview'}:localProjectRoute(state.data,route(),{reset:true});
 let remembered=true;
 if(scope==='personal'||(isShowcase&&scope==='demo')){try{sessionStorage.setItem(SHOWCASE_SCOPE_KEY,scope);}catch{remembered=false;}}
 else try{rememberLocalProjectSource(localProjectStorage,scope);}catch{remembered=false;}
 // Source changes retain unsaved page-memory drafts, never copy a demo record.
 captureStream();pageTransition?.cancel();navigationGeneration++;queuedRender=false;close({restoreFocus:false});
 state.scope=scope;state.data=blank(scope);state.hasLoaded=false;state.lastReadAt=null;state.mode='normal';state.error='';localSnapshot=null;
 resetProjectSourceContexts(stream);replaceProjectLocation(cleanRoute.hash);
 await load();
 requestAnimationFrame(()=>{const area=chapterId?document.getElementById(chapterId):readDisplayMode()==='dynamic'?document.getElementById('chapter-'+route().path[0]):localSourceBar;area?.querySelector(`[data-project-source="${scope}"]`)?.focus({preventScroll:true});});
 if(scope==='local'&&trigger?.closest('[data-local-sidebar]'))go('projects');
 if(!remembered)toast('已切换本次查看；浏览器未能记住选择。原项目记录未改动。');
}
function localProjectDialog(projectId){
 if(state.scope!=='local'||state.loading||state.error||!localSnapshot)return toast('请先刷新本地项目记录。');
 const project=state.data.projects.find(p=>p.id===projectId);if(projectId&&!project)return toast('未找到本地项目，请刷新记录。');
 const draftKey=projectId||'new',savedDraft=drafts.read('local-project-form',project?{project:project.id}:{});
 if(!savedDraft||!localDraftBases.has(draftKey))localDraftBases.set(draftKey,localSnapshot.raw);
 show(project?'编辑本地项目':'新建本地项目',localProjectForm(project));
 applyDrawerTheme(dialog,null,'projects');
 const form=dialog.querySelector('#local-project-form');form.localExpectedRaw=localDraftBases.get(draftKey);
 dialog.querySelector('.dialog-eyebrow').textContent='NOOR / 本机工作区';
}
function addLocalRefreshButton(form){
 if(form.querySelector('[data-action="local-project-refresh-form"]'))return;
 const refresh=document.createElement('button');refresh.type='button';refresh.className='outline-button';refresh.dataset.action='local-project-refresh-form';refresh.textContent='刷新记录，保留我的输入';form.querySelector('.form-error').after(refresh);
}
async function localProjectAction(button){
 if(state.scope!=='local'||localSaving)return;
 const action=button.dataset.action,form=button.closest('#local-project-form');
 if(action==='local-project-import'){
 show('导入本地项目备份','<form id="local-import-form"><label>选择备份<input type="file" name="backup" accept=".json,application/json" required></label><p>确认后合并项目、任务、资料与版本。标识重复时不会覆盖已有记录。</p><p class="form-error" role="alert"></p><button type="button" class="outline-button" data-action="close-dialog">取消</button><button type="submit" class="primary-button">核对并导入</button></form>');return;
 }
 if(action==='local-project-backup'){
  try{blobAction(await localProjects.backup(),'application/json',`NOOR-local-projects-${new Date().toISOString().replace(/[:.]/g,'-')}.json`,true);toast('已发起本地项目备份下载，请确认文件实际保存。没有上传或替换记录。');}catch(error){toast(error.message);}return;
 }
 if(action==='local-project-refresh'){await load();if(!state.error)toast('已重新读取当前浏览器的项目记录。');return;}
 if(action==='local-project-refresh-form'&&form){
  rememberForm(form);await load();if(state.error){form.querySelector('.form-error').textContent=state.error;return;}
  form.querySelector('.local-project-conflict-current')?.remove();
  const project=state.data.projects.find(p=>p.id===form.dataset.project);
  const review=document.createElement('div');review.className='local-project-conflict-current';
  const text=document.createElement('p');text.textContent=project?`最新已保存内容（你的输入仍保留在上方）：\n名称：${project.name}\n类型：${project.category}\n负责人：${project.owner}\n截止：${project.deadline||'未设置'}\n目标：${project.description}\n验收：${project.acceptance}\n阶段：${project.stage}\n下一步：${project.next}`:`最新记录含 ${state.data.projects.length} 个项目。你的新项目输入仍保留在上方。`;
  review.append(text);form.querySelector('.form-error').after(review);
  if(form.dataset.project&&!project){form.querySelector('.form-error').textContent='原项目已不在最新记录中。输入仍保留，请复制内容后新建项目，不会覆盖其他记录。';return;}
  const accept=document.createElement('button');accept.type='button';accept.className='outline-button';accept.dataset.action='local-project-accept-refresh';accept.textContent='已核对最新记录，继续编辑';review.append(accept);review.localReviewedRaw=localSnapshot.raw;
  form.querySelector('.form-error').textContent='请核对上方输入与下方最新记录，再继续编辑。尚未保存任何修改。';button.remove();return;
 }
 if(action==='local-project-accept-refresh'&&form){form.localExpectedRaw=button.closest('.local-project-conflict-current').localReviewedRaw;localDraftBases.set(form.dataset.project||'new',form.localExpectedRaw);button.closest('.local-project-conflict-current').remove();form.querySelector('.form-error').textContent='已更新保存基础，请修改需要保留的内容，然后点击保存。';}
}
async function saveLocalProjectForm(form){
 if(localSaving||form.dataset.submitting==='true')return;
 const button=form.querySelector('[type="submit"]');
 if(!state.hasLoaded||state.loading||state.error){form.querySelector('.form-error').textContent=state.error||'请先读取本地记录。';addLocalRefreshButton(form);return;}
 const input=Object.fromEntries(new FormData(form));rememberForm(form);form.dataset.submitting='true';button.disabled=true;localSaving=true;
 try{
  const result=await localProjects.saveProject({scope:state.scope,expectedRaw:form.localExpectedRaw,projectId:form.dataset.project,input,now:new Date().toISOString(),id:uuid(form.dataset.project?'event':'project')});
  localSnapshot=result;state.data=result.data;state.lastReadAt=new Date().toISOString();state.error='';drafts.remove(form.id,form.dataset);localDraftBases.delete(form.dataset.project||'new');localSaving=false;
  revealSavedLocalProject(result.project.id,{capture:captureStream,close,navigate:(href,options)=>navigation.navigate(href,options)});toast('项目已保存到这台 Mac，各页面已同步。');
 }catch(error){form.querySelector('.form-error').textContent=error.message;if(error.code==='conflict')addLocalRefreshButton(form);}
 finally{localSaving=false;form.dataset.submitting='false';button.disabled=false;}
}
function mountLocalProjectControls(){
 localSourceBar.hidden=true;
 document.querySelectorAll('[data-project-source-bar]').forEach(node=>node.remove());
 document.querySelectorAll('[data-local-sidebar]').forEach(node=>node.remove());
 const menu=document.querySelector('.stream-menu-scroll')||document.querySelector('.sidebar-bottom');
 const showcaseCloud=isShowcase&&!isMacWorkspace?(ownerCloud.authenticated?`<button type="button" data-project-source="personal" aria-pressed="${state.scope==='personal'}">本人云端</button>`:'<a class="outline-button" href="/api/noor/auth/github/start">登录后使用云端</a>'):'';
 if(menu&&!menu.querySelector('[data-local-sidebar]'))menu.insertAdjacentHTML('beforeend',`<div data-local-sidebar class="local-sidebar"><span>工作区</span><button type="button" data-project-source="demo" aria-pressed="${state.scope==='demo'}">示例展示</button>${showcaseCloud}<button type="button" data-project-source="local" aria-pressed="${state.scope==='local'}">本地项目</button>${state.scope==='local'?'<button type="button" data-action="new-project">＋ 新建项目</button><button type="button" data-action="local-project-backup">导出备份</button><button type="button" data-action="local-project-import">导入备份</button><button type="button" data-action="local-project-refresh">刷新记录</button>':''}</div>`);
 if(state.scope==='local')document.querySelectorAll('[data-action="reclaim-uploads"]').forEach(node=>node.remove());
 const intro=document.querySelector('#chapter-projects .stream-chapter-body');
 if(state.scope==='local'&&intro&&!intro.querySelector('[data-local-tools]'))intro.insertAdjacentHTML('afterbegin','<div data-local-tools class="local-page-tools"><span>我的本地项目 · 保存到这台 Mac</span><button type="button" class="outline-button" data-action="new-project">＋ 新建项目</button></div>');
}

function disableUnsupportedLocal(root){
 for(const button of root.querySelectorAll('button[data-action]'))if(button.dataset.action?.startsWith('agent-')&&!['agent-info'].includes(button.dataset.action)){button.disabled=true;button.title='智能体自动执行尚未连接';}
}

async function load(){
 if(state.loading)return;state.loading=true;state.error='';if(!state.hasLoaded)render();else{$('#workspace-scope-bar p').hidden=false;$('#workspace-scope-bar p').textContent='正在刷新，暂时保留上次读取的记录…';}
 try{
  if(state.scope==='local'){localSnapshot=await localProjects.read();state.data=localSnapshot.data;state.publicReadOnly=false;}
  else if(state.scope==='personal'){const loaded=await cloudRequest('state');state.data=loaded.data;state.publicReadOnly=loaded.publicReadOnly===true;cloudRevision=loaded.revision;}
  else{
   const res=await fetch('./data/workflow-v3.json',{cache:'no-store'});if(!res.ok)throw new Error('HTTP '+res.status);state.data=validateWorkflow(await res.json());
   if(!state.data.isDemo)throw new WorkflowError('演示存储类型不符，原记录未改动');
   state.data=validateWorkflow(migrateWorkspace(state.data,await readWorkspaceSeed()));
  }
  state.mode='normal';state.hasLoaded=true;state.lastReadAt=new Date().toISOString();
 }catch(error){if(error.status===401){drafts.clear();discardPending();state.hasLoaded=false;}if(!state.hasLoaded)state.data=blank(state.scope);state.error=error.message||'云端读取未完成；已保存记录保持不变。';}
 finally{state.loading=false;render();if(isMacWorkspace&&state.hasLoaded&&!state.error&&route().q.get('textTasks')==='1'){replaceProjectLocation('#/agents');if(state.scope!=='local')await switchProjectSource('local');textTaskDialog();}}
}
function navigatePage(change={}){
 const generation=++navigationGeneration;
 // A successful save must show its result even if a hidden WebKit tab pauses
 // animation frames. Ordinary browsing keeps the existing animated curtain.
 if(change.direction==='local-save'){pageTransition?.cancel();queuedRender=false;void renderView();return;}
 const from=readRoute(document.documentElement.dataset.detailPage?displayedHref:change.from||displayedHref),to=route();
 // A Flow drawer does not rebuild or unpin the background reading track.
 if(viewRendered&&state.hasLoaded&&readDisplayMode()==='dynamic'&&from?.path[0]==='workflows'&&to.path[0]==='workflows'&&(detailPresentation(from)==='inspector'||detailPresentation(to)==='inspector')&&document.querySelector('[data-workflow-journey]')){
  pageTransition?.cancel();queuedRender=false;stream.adoptWorkflowInspectorRoute(to.path,to.q);displayedHref=location.hash||'#/workflows';
  navigation.afterRender({ready:true,fullPage:false});inspector.sync();return;
 }

 let direction=readingTransition(from,to,change);
 if(pageTransition?.busy&&!direction)direction=readingTransition(null,to)?'enter':'return';
 if(!pageTransition||!viewRendered||!state.hasLoaded||!direction){pageTransition?.cancel();queuedRender=false;void renderView();return;}
 void pageTransition.run({key:generation,direction,source:detailPage,resolveTarget:()=>detailPage,
  commit:()=>{if(generation!==navigationGeneration)return false;queuedRender=false;return renderView();},
  onError:error=>console.error('Reading page transition failed',error)
 }).then(()=>{if(generation===navigationGeneration&&queuedRender&&!pageTransition.busy){queuedRender=false;void renderView();}});
}
function render(){
 // Reads/preferences may finish while the curtain is covering the old page.
 // Commit the freshest state once covered; do not expose a mid-transition render.
 if(pageTransition?.busy){queuedRender=true;return Promise.resolve(false);}
 return renderView();
}
function renderView(){
 cleanupLibraryLoop();cleanupLibraryLoop=()=>{};
 const wasDetail=!!document.documentElement.dataset.detailPage;
 if(!wasDetail)captureStream();
 if(['local','demo'].includes(state.scope)&&state.hasLoaded){const safe=localProjectRoute(state.data,route());if(safe.hash!==(location.hash||'#/overview')){resetProjectSourceContexts(stream);replaceProjectLocation(safe.hash);}}
 cleanupAgentStatus();cleanupAgentStatus=()=>{};cleanupDetailVideos();cleanupDetailVideos=()=>{};
 const quickActionsFocused=$('#workspace-scope-bar').contains(document.activeElement);cleanupQuickActions();
 const {path,q}=route(),section=path[0],isOverview=section==='overview',streaming=readDisplayMode()==='dynamic';
 const fullPage=streaming&&detailPresentation({path,q})==='page';
 const pageTheme=applyPageTheme(section);
 document.documentElement.dataset.projectSource=state.scope;
 document.title=document.title.replace(/ — (?:本地演示|个人工作区|我的本地项目)$/,'')+(state.scope==='local'?' — 我的本地项目':'');
 $('#workspace-scope-bar').innerHTML=quickActionsMarkup(state.loading);
 cleanupQuickActions=mountQuickActions($('#workspace-scope-bar'));
 if(quickActionsFocused)$('#workspace-scope-bar [data-quick-toggle]')?.focus({preventScroll:true});
 $('.dialog-eyebrow').textContent=state.scope==='local'?'NOOR / 我的本地项目':state.scope==='local'?'NOOR / 本机工作区':state.scope==='personal'?'NOOR':'NOOR';
 const approvalNote=$('.approval-note');if(approvalNote)approvalNote.textContent=state.scope==='personal'?'只确认指定版本，不启动 Agent、不发送或发布。':'仅模拟当前版本确认，不包含发布或对外交付。';
 const boundary=document.querySelector('#workspace>footer>span:last-child');
 if(boundary)boundary.innerHTML=state.scope==='local'?'我的本地项目 · 本机文件 · 无云端同步':state.scope==='personal'?'本人云端工作区 · 项目、审批、资料、上传与备份已接通 · 智能体实时来源仍未开放':section==='agents'?'最近提交不代表在线 · 自报与人工审核分别保存':isShowcase&&ownerCloud.authenticated?'公开展示示例 · 已登录，可切换到本人云端工作区':'公开展示版 · 所有状态、文件与审批均为示例' ;
 themePreviewBar.hidden=!themePreferences.preview;
 if(themePreferences.preview)themePreviewBar.innerHTML='<span>页面风格预览 · 尚未保存</span><button class="outline-button" data-action="theme-return">返回页面风格</button><button class="primary-button" data-action="theme-save">保存</button><button class="outline-button" data-action="theme-cancel">取消</button>';
 const d=state.mode==='normal'?state.data:{...blank(state.scope),preferences:state.data.preferences};
 document.documentElement.dataset.density=state.data.preferences.density;
 document.documentElement.dataset.reducedMotion=String(state.data.preferences.reducedMotion);
 $('.stats').hidden=!isOverview;$('.workspace-grid').hidden=!isOverview;$('#route-view').hidden=isOverview;
 document.querySelectorAll('[data-nav]').forEach(n=>{const yes=n.dataset.nav===section;n.classList.toggle('selected',yes);if(yes)n.setAttribute('aria-current','page');else n.removeAttribute('aria-current');});
 const settings=$('[data-action="settings"]');if(settings){if(section==='settings')settings.setAttribute('aria-current','page');else settings.removeAttribute('aria-current');}
 const c=counts(d);if($('#project-count'))$('#project-count').textContent=c.projects;if($('#approval-count'))$('#approval-count').textContent=c.pending;
 if(isOverview&&!streaming){$('[data-stat=running] .stat-name').textContent='任务登记';$('[data-stat=running] .micro').textContent='TASK RECORDS';const view=overview(d);for(const [id,v] of Object.entries({'stat-running':jobs(d).length,'stat-approvals':c.pending,'stat-blocked':c.blocked,'stat-artifacts':c.files,'approval-heading-count':c.pending,'artifact-heading-count':c.files}))$('#'+id).textContent=v;for(const [id,v] of Object.entries({'project-rows':view.projects,'agent-list':view.agents,'activity-list':view.activity,'approval-list':view.approvals,'artifact-list':view.files}))$('#'+id).innerHTML=v;}
 else if(!streaming)$('#route-view').innerHTML=state.loading&&!state.hasLoaded?`<div class="page-heading"><div><h2 id="page-title" tabindex="-1">${e(pageTheme.label)}</h2></div></div>`:renderPage(d,path,q,state.mode);
 if(state.loading&&!state.hasLoaded&&isOverview&&!streaming){$('#project-rows').innerHTML='<tr><td colspan="5">正在读取已保存项目…</td></tr>';for(const id of ['agent-list','activity-list','approval-list','artifact-list'])$('#'+id).replaceChildren();}
 if(state.loading){$('#workspace-scope-bar p').textContent=state.hasLoaded?'正在刷新，显示上次读取的记录…':'';$('#workspace-scope-bar p').hidden=!state.hasLoaded;if(!state.hasLoaded)document.querySelectorAll('.stat-value,.nav-count,#approval-heading-count,#artifact-heading-count').forEach(x=>x.textContent='—');}
 const banner=$('#data-status');banner.hidden=state.loading||!(state.error||state.mode!=='normal');
 banner.innerHTML=state.loading?(state.hasLoaded?'正在刷新，显示上次读取的记录…':'正在读取工作区…'):state.error?`${state.hasLoaded?'刷新失败，以下为上次读取的记录；请重新加载后再修改。 ':''}${e(state.error)} <button class="outline-button" data-action="retry">重新加载</button>${state.scope==='demo'?' <button class="outline-button" data-action="reset">恢复示例（需确认）</button>':''}`:state.mode==='empty'?'无数据示例，不会覆盖已保存记录。 <button class="outline-button" data-action="retry">恢复正常数据</button>':'错误状态示例：数据暂不可用。 <button class="outline-button" data-action="retry">重新加载</button>';
 if(!state.hasLoaded&&!state.loading&&(state.error||state.mode==='error'))document.querySelectorAll('.stat-value').forEach(x=>x.textContent='—');
 const current=path.join('/');if(current!==lastPath){if(!streaming){window.scrollTo({top:0,behavior:'instant'});$('#page-title')?.focus({preventScroll:true});}lastPath=current;}
 if(streaming&&!fullPage){$('.stats').hidden=true;$('.workspace-grid').hidden=true;$('#route-view').hidden=false;stream.updateStreamMarkup($('#route-view'),streamMarkup(d,path,q,renderPage,overview,{loading:!state.hasLoaded,readFailed:!!state.error}));}
 detailPage.hidden=!fullPage;$('#route-view').inert=fullPage;
 if(fullPage){
  if(!wasDetail)stream.suspendStream();
  document.documentElement.dataset.detailPage=section;$('.stats').hidden=true;$('.workspace-grid').hidden=true;$('#route-view').hidden=true;
  const unavailable=section==='agents'&&q.get('selected')&&(d.isDemo||!jobs(d).some(j=>j.id===q.get('selected')&&(!q.get('agent')||j.agent===q.get('agent'))&&(!q.get('project')||j.projectId===q.get('project'))&&(!q.get('status')||agentJobState(d,j).key===q.get('status'))));
  detailPage.innerHTML=detailPageMarkup({data:d,scope:state.scope,route:{path,q},html:renderPage(d,path,q,state.mode),returnHref:navigation.returnHref(),loading:state.loading&&!state.hasLoaded,unavailable});
 }else{delete document.documentElement.dataset.detailPage;detailPage.replaceChildren();}
 if(state.scope==='personal'&&['projects','approvals','artifacts','library','workflows'].includes(section)){const related=jobs(d).filter(j=>section==='projects'?j.projectId===path[1]:section==='approvals'?j.deliveries.some(x=>x.approvalId===q.get('selected')):section==='artifacts'?j.deliveries.some(x=>x.fileId===q.get('selected')):section==='library'?j.inputs.some(x=>x.materialId===q.get('selected')):j.projectId===q.get('project'));if(related.length)(fullPage?detailPage.querySelector('.noor-detail-body'):$('#route-view')).insertAdjacentHTML('beforeend',`<section class="panel page-panel"><h3>关联的智能体任务登记</h3><div class="button-row">${related.map(j=>`<a class="outline-button" href="${e(url('agents',{selected:j.id}))}">${e(j.agent)} · ${e(j.title)} · ${e(agentJobState(d,j).label)}</a>`).join('')}</div><p class="subtle">来源见任务记录：人工登记、合成测试或未经核验的 Agent 自报；不代表后台已连接。</p></section>`);}
 mountLocalProjectControls({streaming,fullPage,section});
 // Agent status and private APIs are not connected in this showcase.
 const reviewId=document.querySelector('[data-review]')?.dataset.review;if(reviewId&&$('#review-comment'))$('#review-comment').value=drafts.read('review-comment',{aid:reviewId})?.comment||'';
 mountDisplayMode(render);
 if(!fullPage)mountStream(render,state.hasLoaded);else if(section==='agents')cleanupDetailVideos=stream.mountAgentDetailVideo(detailPage);
 if(streaming&&!fullPage)cleanupLibraryLoop=mountCategoryLoop($('#chapter-library .category-loop'), href=>navigation.navigate(href));
 if(fullPage&&section==='library'&&!q.get('selected'))cleanupLibraryLoop=mountLibraryLoop(detailPage,d,q,render);
 const restored=navigation.afterRender({ready:state.hasLoaded||!!state.error,fullPage});
 if(state.hasLoaded)inspector.sync();
 if(state.scope==='local')disableUnsupportedLocal(dialog);
 verifyPreviews(++renderGeneration);
 displayedHref=location.hash||'#/overview';viewRendered=true;
 return restored;
}
async function verifyPreviews(generation){
 for(const node of document.querySelectorAll('[data-preview-resource]')){
  try{const res=await fetch(node.dataset.previewResource,{method:'HEAD',cache:'no-store'});if(!res.ok)throw new Error('missing');}
  catch{if(generation===renderGeneration&&node.isConnected){node.hidden=true;node.closest('.file-preview').nextElementSibling.hidden=false;}}
 }
}
function resetDialog(){if(state.scope!=='demo')return toast('个人工作区不执行演示重置。');show('恢复演示数据',`<p>将清除本浏览器中 v3 演示项目、版本、审批决定与显示设置，恢复初始示例。原始素材和真实数据不会改变。</p><p>需要保留记录时，请先在设置中导出 JSON。</p><button class="primary-button" data-action="confirm-reset">确认恢复示例</button>`);}
function projectDialog(){if(state.scope==='local')return localProjectDialog();if(state.scope==='personal')return personalProjectDialog();show('新建项目 · 本地演示',`<form id="new-project-form"><label>项目名称<input name="name" required maxlength="160" placeholder="例如：课程材料整理"></label><label>业务分类<select name="category">${CATEGORIES.map(c=>`<option>${c}</option>`).join('')}</select></label><label>负责人<input name="owner" maxlength="80" value="本人"></label><label>截止日期（可留空）<input name="deadline" type="date"></label><label>项目说明<textarea name="description" rows="3" maxlength="2000"></textarea></label><p class="notice">只创建本地演示记录，不启动任何执行。</p><p class="form-error" role="alert"></p><div class="button-row"><button type="button" class="outline-button" data-action="close-dialog">取消</button><button class="primary-button" type="submit">创建演示项目</button></div></form>`);}
function versionDialog(fileId){const f=state.data.files.find(f=>f.id===fileId),v=fileVersion(state.data,fileId);if(!f)return;show('创建文字材料新版本',`<form id="new-version-form" data-file="${e(fileId)}"><p>${e(f.name)} · 当前 ${e(v.label)}</p><label>新版本内容<textarea name="content" rows="9" required maxlength="30000">${e(v.content)}</textarea></label><label>本次修改说明<textarea name="summary" rows="2" required maxlength="1000"></textarea></label><p class="notice">${state.scope!=='demo'?'历史版本保持只读。保存后为未送审，需主动选择本版本提交；旧批准不会迁移。':'历史版本保持只读。新版本产生新的待审记录，旧批准不会迁移。'}</p><p class="form-error" role="alert"></p><div class="button-row"><button type="button" class="outline-button" data-action="close-dialog">取消</button><button type="submit" class="primary-button">${state.scope!=='demo'?'保存新版本':'保存新版本并送审（演示）'}</button></div></form>`);}

function personalProjectDialog(pid){if(state.scope==='local')return localProjectDialog(pid);const p=state.data.projects.find(p=>p.id===pid);if(pid&&!p)return toast('未找到项目');show(p?'编辑个人项目':'新建个人项目',personalProjectForm(p));}
function personalTaskDialog(pid,tid){const t=state.data.tasks.find(t=>t.id===tid);show(t?'编辑任务':'新增任务',taskForm(pid,t));}
function textTaskDialog(tid){
 const tasks=state.data.tasks,task=tasks.find(t=>t.id===tid),file=task?textFileForTask(state.data,task.id):null;
 const projects=state.data.projects.filter(p=>p.lifecycle==='active'||p.id===task?.projectId);
 const content=file?.versions.find(v=>v.id===file.currentVersionId)?.content||'';
 show('个人文字任务',`<section class="local-text-tasks"><nav aria-label="已保存文字任务"><button type="button" data-text-task="">＋ 新建文字任务</button>${tasks.map(t=>`<button type="button" data-text-task="${e(t.id)}" ${t.id===task?.id?'aria-current="true"':''}><strong>${e(t.title)}</strong><small>${e(state.data.projects.find(p=>p.id===t.projectId)?.name)} · ${t.status==='done'?'已完成':'待处理'}</small></button>`).join('')}</nav>${projects.length?`<form id="local-text-task-form" ${task?`data-task="${e(task.id)}"`:''}><label>所属项目<select name="projectId" ${task?'disabled':''}>${projects.map(p=>`<option value="${e(p.id)}" ${p.id===task?.projectId?'selected':''}>${e(p.name)}</option>`).join('')}</select></label><label>任务名称<input name="title" required maxlength="200" value="${e(task?.title||'')}"></label><label>正文<textarea name="content" required rows="9" maxlength="30000">${e(content)}</textarea></label><div class="text-task-meta"><label>负责人<input name="owner" maxlength="80" value="${e(task?.owner||'本人')}"></label><label>状态<select name="status"><option value="todo" ${task?.status!=='done'?'selected':''}>待处理</option><option value="done" ${task?.status==='done'?'selected':''}>已完成</option></select></label></div><p class="subtle">正文同步到项目产物并保留版本；任务由你记录和完成。</p><p class="form-error" role="alert"></p><div class="button-row"><button type="button" class="outline-button" data-action="close-dialog">返回智能体</button><button type="submit" class="primary-button">保存文字任务</button></div></form>`:'<p>先建立一个本地项目，再添加关联的文字任务。<button type="button" class="outline-button" data-action="new-project">新建项目</button></p>'}</section>`);
 applyDrawerTheme(dialog,null,'agents',true);
 if(isMacWorkspace&&state.scope==='local'&&task){
  const form=dialog.querySelector('#local-text-task-form');
  form.insertAdjacentHTML('beforeend',`<section class="hermes-local-result" data-hermes-task="${e(task.id)}"><div class="button-row"><button type="button" class="outline-button" data-action="hermes-run" data-task="${e(task.id)}">让 Hermes 处理</button></div><p class="subtle">仅发送已保存的任务正文给 Hermes 使用的模型服务；结果单独保存在这台 Mac，原文不变。</p><p data-hermes-status role="status">正在读取结果…</p><pre data-hermes-result style="white-space:pre-wrap;overflow-wrap:anywhere"></pre></section>`);
  void refreshHermes(task.id);
 }
}

async function refreshHermes(taskId){
 const area=dialog.querySelector('[data-hermes-task]');if(!area||area.dataset.hermesTask!==taskId||!dialog.open)return;
 try{const response=await fetch('/local-api/hermes?taskId='+encodeURIComponent(taskId),{cache:'no-store'});const data=await response.json();if(!response.ok)throw Error(data.error||'读取失败');if(!area.isConnected)return;
  const job=data.job,label={running:'Hermes 正在处理…',completed:'Hermes 已返回结果',failed:'处理未完成',interrupted:'上次处理已中断'},current=textFileForTask(state.data,taskId)?.currentVersionId;area.querySelector('[data-hermes-status]').textContent=job?(label[job.status]||'状态未知')+(job.sourceVersionId!==current?' · 基于此前保存的正文版本':'')+(job.message?' · '+job.message:''):'尚未交给 Hermes。';area.querySelector('[data-hermes-result]').textContent=job?.result||'';
  const button=area.querySelector('[data-action="hermes-run"]');button.disabled=job?.status==='running';
  if(job?.status==='running')setTimeout(()=>void refreshHermes(taskId),1500);
 }catch(error){if(area.isConnected)area.querySelector('[data-hermes-status]').textContent='无法读取 Hermes 状态：'+error.message;}
}

function personalArtifactDialog(pid){if(!state.data.projects.some(p=>p.lifecycle==='active')){go('projects');return toast('请先创建一个进行中的项目。');}show('登记首次文字产物',artifactForm(state.data,pid));}
function personalReviewDialog(fid,vid){const html=submitForm(state.data,fid,vid);if(html)show('按具体版本送审',html);}

function sourceDialog(mid){
 const m=mid?state.data.workspace?.materials.find(m=>m.id===mid):null,v=m?materialVersion(state.data,mid):null;
 if(mid&&(!m||m.type!=='text'))return toast('仅支持文字输入材料');
 show(m?'创建来源文字新版本':(state.scope!=='demo'?'添加文字资料':'添加文字资料 · 本地演示'),`<form id="${m?'source-version-form':'source-form'}" ${m?`data-material="${e(mid)}"`:''}>${m?`<p>${e(m.name)} · 当前 ${e(v.label)}</p>`:`<label>资料名称<input name="name" required maxlength="160" placeholder="例如：本地演示需求.md"></label><label>资料来源<input name="source" required maxlength="200" value="${state.scope==='personal'?'本人整理':'本人整理 · 本地演示'}"></label>`}<label>文字正文<textarea name="content" rows="8" required maxlength="30000">${e(v?.content||'')}</textarea></label>${m?'<label>修改说明<textarea name="summary" rows="2" required maxlength="1000"></textarea></label>':''}<p class="notice">保存到当前工作区，不发送给 AI。新来源版本不会自动替换项目引用。</p><p class="form-error" role="alert"></p><div class="button-row"><button type="button" class="outline-button" data-action="close-dialog">取消</button><button type="submit" class="primary-button">${m?'保存来源新版本':'保存文字资料'}</button></div></form>`);
}
function materialDialog(mid,vid){
 const m=state.data.workspace?.materials.find(m=>m.id===mid),v=materialVersion(state.data,mid,vid);if(!m||!v)return toast('未找到输入材料版本');
 show(state.scope!=='demo'?'引用输入材料':'引用输入材料 · 本地演示',`<form id="material-link-form" data-material="${e(mid)}" data-version="${e(vid)}"><p>${e(m.name)} · ${e(v.label)}</p><label>关联项目<select name="project" required>${state.data.projects.filter(p=>p.lifecycle==='active').map(p=>`<option value="${p.id}">${e(p.name)}</option>`).join('')}</select></label><p class="notice">若该项目已引用此材料，将更新其引用版本；其他项目的引用保持不变。不复制、不覆盖来源文件。</p><p class="form-error" role="alert"></p><div class="button-row"><button type="button" class="outline-button" data-action="close-dialog">取消</button><button class="primary-button" type="submit">保存项目引用</button></div></form>`);
}
function handoffDialog(pid){
 const run=runForProject(state.data,pid);if(!run?.canHandoff)return toast(run?.reason||'未找到项目');
 show(state.scope!=='demo'?'记录人工交接':'记录人工交接 · 本地演示',`<form id="handoff-form" data-project="${e(pid)}"><p>${e(run.project.name)} · ${run.outputs.length} 份产物与 ${run.inputs.length} 份输入的版本快照</p><label>${state.scope!=='demo'?'记录接收方':'演示接收方'}<select name="recipient">${['本人',...AGENTS].map(name=>`<option>${name}</option>`).join('')}</select></label><label>交接说明<textarea name="note" rows="3" required maxlength="2000" placeholder="说明确认的范围与后续注意事项…"></textarea></label><p class="notice">只保存人工交接记录，不发送、不执行，不代表发布或对外交付。</p><p class="form-error" role="alert"></p><div class="button-row"><button type="button" class="outline-button" data-action="close-dialog">取消</button><button class="primary-button" type="submit">${state.scope!=='demo'?'保存交接记录':'保存演示交接'}</button></div></form>`);
}
function blobAction(content,mime,name,download){const u=URL.createObjectURL(new Blob([content],{type:mime}));const link=document.createElement('a');link.href=u;if(download)link.download=name;else{link.target='_blank';link.rel='noopener';}link.click();setTimeout(()=>URL.revokeObjectURL(u),60000);}
async function fileAction(id,vid,download,scope='output'){const f=(scope==='library'?state.data.workspace?.materials:state.data.files)?.find(f=>f.id===id),v=scope==='library'?materialVersion(state.data,id,vid):fileVersion(state.data,id,vid);if(!f||!v)return toast('未找到文件版本');if(v.attachment?.fileId){try{const bytes=await downloadFile(v.attachment);blobAction(bytes,v.attachment.mime,v.attachment.name,true);toast('文件校验通过，已发起下载，请确认实际保存。');}catch(error){toast(error.message);}return;}if(v.attachment){if(!download)return toast('本地文件只提供主动下载。');blobAction(decodeBytes(v.attachment.base64),v.attachment.mime,v.attachment.name,true);return;}if(f.type==='text')blobAction(v.content,'text/plain;charset=utf-8',f.name.replace(/\.[^.]+$/,`_${v.label}.md`),download);else{const link=document.createElement('a');link.href=v.url;if(download)link.download=f.name.replace(/(\.[^.]+)$/,`_${v.label}$1`);else{link.target='_blank';link.rel='noopener';}link.click();}}

document.addEventListener('click',async event=>{
 const b=event.target.closest('button');if(!b)return;
 if(b.dataset.projectSource){await switchProjectSource(b.dataset.projectSource,b);return;}
 if(b.dataset.action?.startsWith('local-project-')){await localProjectAction(b);return;}
 if(state.scope==='local'&&(['new-project','edit-project'].includes(b.dataset.action)||b.dataset.mode==='CREATE')){if(state.loading||state.error||!state.hasLoaded)return toast('请先刷新本地记录，再新建或编辑项目。');localProjectDialog(b.dataset.action==='edit-project'?b.dataset.project:undefined);return;}
 if(state.scope==='demo'&&(ownerActions.has(b.dataset.action)||b.dataset.decision||b.dataset.mode==='CREATE'||['reset','confirm-reset','export','reclaim-uploads','cancel-upload'].includes(b.dataset.action))){toast(isShowcase?'示例项目只读。登录本人账号后，切换到“本人云端”即可新建、上传、审批和备份。':'示例项目只读。请切换到“我的本地项目”后新建或编辑；上传和审批尚未开放。');return;}
 if(b.hasAttribute('data-noor-connect')){if(!isMacWorkspace){show('个人文字任务','<p>文字任务保存到你的 Mac，关联同一份项目、产物和活动记录。</p><a class="primary-button" href="http://127.0.0.1:8773/#/agents?textTasks=1" target="_blank" rel="noopener">打开本机文字任务 ↗</a>');applyDrawerTheme(dialog,b,'agents',true);return;}await switchProjectSource('local',b);if(!state.error)textTaskDialog();return;}
 if(b.dataset.textTask!==undefined){textTaskDialog(b.dataset.textTask);return;}
 if(b.dataset.action==='library-open-local'){show('打开本机资料库','<p>在这台 Mac 上打开工作区后，可添加文字、图片和 PDF 文件。</p><a class="outline-button" href="http://127.0.0.1:8773/#/library" target="_blank" rel="noopener">打开本机资料库 ↗</a>');return;}
 if(b.dataset.action==='hermes-run'&&state.scope==='local'&&isMacWorkspace){
  const task=state.data.tasks.find(t=>t.id===b.dataset.task),file=task&&textFileForTask(state.data,task.id),saved=file?.versions.find(v=>v.id===file.currentVersionId)?.content,form=b.closest('form');
  if(!task||!saved)return toast('请先保存文字任务。');if(form?.elements.content.value!==saved)return toast('正文有未保存的修改，请先保存再交给 Hermes。');
  if(!confirm('将这项任务已保存的正文发送给 Hermes 当前配置的模型服务处理。请确认内容不含未获授权的客户资料。继续吗？'))return;
  b.disabled=true;try{const response=await fetch('/local-api/hermes',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({taskId:task.id,confirmed:true})});const value=await response.json();if(!response.ok)throw Error(value.error||'无法启动');void refreshHermes(task.id);}catch(error){b.disabled=false;toast(error.message);}return;
 }
 if(state.scope==='local'&&b.dataset.action?.startsWith('agent-')&&b.dataset.action!=='agent-info'){toast('智能体自动执行尚未连接。');return;}
 if(b.dataset.action==='connection-info'){show(state.scope==='personal'?'云端工作区范围':'展示版说明',state.scope==='personal'?'<p>本人云端工作区已接通。总览、项目、审批、产物、工作流、资料库、活动与设置读写 D1 中的本人记录；上传和备份/恢复使用 R2。智能体实时来源状态仍未开放，任务登记只保存在工作区，不会派发执行。</p><p><a class="outline-button" href="/connect/">打开文字交接页</a></p>':'<p>当前是公开展示示例，保存在这台浏览器，不会写入云端。登录本人账号后可切换到云端工作区。智能体实时来源状态仍未接通。匿名访客不能调用业务接口。</p>');return;}
 if(publicOwnerAction(b)){showOwnerAccess();return;}
 if(b.dataset.nav)return go(b.dataset.nav);
 if(b.dataset.mode)return b.dataset.mode==='CREATE'?projectDialog():go(b.dataset.mode==='REVIEW'?'approvals':'overview');
 if(b.dataset.stat){if(b.dataset.stat==='running'){const records=jobs(state.data);show('任务登记统计',`<p>共 ${records.length} 项任务登记：人工登记 ${records.filter(j=>j.provenance==='manual').length} 项，自报任务 ${records.filter(j=>j.provenance==='self_report').length} 项，合成测试 ${records.filter(j=>j.provenance==='synthetic').length} 项。</p><p>这是工作区任务登记数量，不是当前执行或在线数量。独立来源状态和公开浏览器自报另行展示，不重复计入任务登记。</p><a class="outline-button" href="#/agents">查看智能体记录</a>`);return;}return go(b.dataset.stat==='blocked'?'projects':b.dataset.stat,b.dataset.stat==='blocked'?{status:'待我处理'}:{});}
 if(b.dataset.open||b.dataset.download)return fileAction(b.dataset.open||b.dataset.download,b.dataset.version,!!b.dataset.download,b.dataset.scope);
 if(b.dataset.decision){
  if(event.detail>1||Date.now()<decisionBusyUntil)return;
  const reviewRoot=b.closest('.night-review-detail')||document,comment=reviewRoot.querySelector('#review-comment').value,decision=b.dataset.decision,aid=b.dataset.review,reviewFilters=Object.fromEntries(route().q);
  if(decision==='returned'&&!comment.trim()){reviewRoot.querySelector('#decision-error').textContent='退回前请填写具体修改意见。';reviewRoot.querySelector('#review-comment').focus();return;}
  state.openerSelector=`[data-review="${aid}"]`;b.disabled=true;
  try{if(state.scope==='personal')await cloudMutate('reviewDecide',{approvalId:aid,decision,comment});else await mutate(d=>decide(d,aid,decision,comment,new Date().toISOString(),uuid('event')));drafts.remove('review-comment',{aid});decisionBusyUntil=Date.now()+600;go('approvals',{...reviewFilters,selected:aid,status:'done'});toast(state.scope==='personal'?'已保存指定版本的审批结果；未执行或发送。':'已保存指定版本的演示审批结果。');}catch(err){b.disabled=false;toast(err.message);}return;
 }
 if(b.dataset.action?.startsWith('theme-')){
  try{
   if(b.dataset.action==='theme-preview'){
    if(publicDynamicOnly())return;
    if(readDisplayMode()==='dynamic'){
     try{sessionStorage.setItem('noor.theme-preview-transfer',JSON.stringify({draft:themePreferences.draft,snapshot:themePreferences.snapshot,legacySnapshot:themePreferences.legacySnapshot,at:Date.now()}));
      const target=url(b.dataset.page,b.dataset.page==='settings'?{section:'appearance'}:{});navigateDisplayMode('static',target);
      setTimeout(()=>{try{sessionStorage.removeItem('noor.theme-preview-transfer');}catch{}},5000);
     }catch{toast('无法保留预览草稿，请先保存或取消更改。');}return;
    }themePreferences.preview=true;go(b.dataset.page,b.dataset.page==='settings'?{section:'appearance'}:{});
   }
   if(b.dataset.action==='theme-return')go('settings',{section:'appearance'});
   if(b.dataset.action==='theme-save'){themePreferences.save();render();toast('页面风格已保存到本浏览器。');}
   if(b.dataset.action==='theme-cancel'){themePreferences.cancel();render();toast('已取消未保存的页面风格更改。');}
   if(b.dataset.action==='theme-defaults'){themePreferences.defaults();render();toast('已填回默认风格，点击保存后生效。');}
  }catch(error){toast(error.message);}
  return;
 }
 switch(b.dataset.action){
  case 'cancel-upload':{const form=b.closest('form');if(form.uploadControl&&!form.uploadControl.signal.aborted){form.uploadControl.abort();b.textContent='正在回收…';}else if(form.uploadId){b.disabled=true;try{await cancelMultipart(form.uploadId);form.uploadId=null;form.uploadFile=null;form.querySelector('.form-error').textContent='未提交分片与预留容量已回收';b.hidden=true;}catch(error){if(error.status===404){form.uploadId=null;form.uploadFile=null;b.hidden=true;form.querySelector('.form-error').textContent='未建立上传记录，可重新选择文件';}else form.querySelector('.form-error').textContent=error.message;}finally{b.disabled=false;}}break;}
  case 'reclaim-uploads':{b.disabled=true;try{const r=await cloudRequest('uploads/reclaim',{});toast(`已回收 ${r.reclaimed} 项未提交上传；${r.failed} 项待重试，已保存文件保持原样。`);}catch(error){toast(error.message);}finally{b.disabled=false;}break;}
  case 'agent-report':case 'agent-link':case 'agent-register':case 'agent-update':case 'agent-retry':case 'agent-attach':case 'agent-deliver':{try{const [title,body]=agentForm(b.dataset.action,state.data,b.dataset.job,b.closest('[data-agent-scope]')?.dataset.agentScope||route().q.get('agent'));show(title,body);}catch(error){toast(error.message);}break;}
  case 'agent-upload':fileSourceDialog(undefined,b.dataset.job);break;
  case 'close-dialog':close();break;
  case 'settings':go('settings');break;
  case 'retry':await load();break;
  case 'refresh-form':await load();if(!state.error){b.closest('form')?.querySelector('.form-error')?.replaceChildren(document.createTextNode('云端已刷新，输入已保留。请核对后再次提交。'));b.remove();}break;
  case 'all-projects':go('projects');break;
  case 'agent-info':go('agents');break;
  case 'activity-info':go('activity');break;
  case 'approval-info':go('approvals');break;
  case 'artifact-info':go('artifacts');break;
  case 'new-project':projectDialog();break;
  case 'edit-project':personalProjectDialog(b.dataset.project);break;
  case 'new-task':personalTaskDialog(b.dataset.project);break;
  case 'edit-task':personalTaskDialog(b.dataset.project,b.dataset.task);break;
  case 'task-state':{
   if(event.detail>1)return;const t=state.data.tasks.find(t=>t.id===b.dataset.task);if(!t)return;
   b.disabled=true;try{if(state.scope==='personal')await cloudMutate('taskSave',{...t,status:b.dataset.status});else await mutate(d=>saveTask(d,{...t,status:b.dataset.status},new Date().toISOString(),uuid('event')));toast('任务状态已保存。');}catch(error){b.disabled=false;toast(error.message);}break;
  }
  case 'new-artifact':personalArtifactDialog(b.dataset.project);break;
  case 'submit-version':personalReviewDialog(b.dataset.file,b.dataset.version);break;
  case 'new-source':sourceDialog();break;
  case 'file-source':fileSourceDialog(b.dataset.material);break;
  case 'import-backup':importDialog();break;
  case 'download-before-restore':await downloadBeforeRestore();break;
  case 'apply-restore':await applyRestore();break;
  case 'source-version':sourceDialog(b.dataset.material);break;
  case 'link-material':materialDialog(b.dataset.material,b.dataset.version);break;
  case 'handoff':handoffDialog(b.dataset.project);break;
  case 'new-version':versionDialog(b.dataset.file);break;
  case 'reset':resetDialog();break;
  case 'confirm-reset':
   if(state.scope!=='demo')return;
   b.disabled=true;
   try{const res=await fetch('./data/workflow-v3.json',{cache:'no-store'});if(!res.ok)throw new Error('示例数据读取失败');const d=validateWorkflow(migrateWorkspace(await res.json(),await readWorkspaceSeed()));const serialized=JSON.stringify(d);localStorage.setItem(STORAGE_KEY,serialized);storageSnapshot=serialized;state.data=d;state.error='';state.mode='normal';close();render();toast('已恢复初始示例；原始素材未更改。');}catch(err){b.disabled=false;toast(err.message);}break;
  case 'export':
   if(state.scope==='local'){blobAction(await localProjects.backup(),'application/json','NOOR-local-workspace.json',true);break;}
   if(state.scope==='personal'){b.disabled=true;try{const backup=await requestStreamBackup(cloudRevision,cloudRequest);streamBackupDownload(backup);toast('完整云端备份已发起下载，请确认实际保存。');}catch(err){toast(err.message);}finally{b.disabled=false;}break;}
   try{const raw=state.error?localStorage.getItem(storageKey()):state.scope==='personal'?makeBackup(state.data):JSON.stringify(state.data,null,2);if(raw===null)throw Error('没有可导出的已保存记录');blobAction(raw,'application/json',state.scope==='personal'?'NOOR-personal-backup-v2.json':'NOOR-demo-v3.json',true);toast('已下载完整备份；个人备份包含本地资料文件。请确认下载成功并妥善保留。');}catch(error){toast(error.message);}break;
  case 'connection-info':show('智能体接入范围','<p>智能体页展示已保存任务、浏览器自报与来源状态记录。来源、事件时间和接收时间以记录为准；最近提交不代表当前在线，来源签名也不等于独立身份核验。</p><p>公开访客可查看工作区资料与附件，并通过新增入口上传文件或填写浏览器自报。所有者可登记 Hermes / Codex 任务、补充事件、关联资料和提交结果待人工审核。</p><p>本页不会派发任务或自动执行审批；没有记录时显示暂无记录。页面刷新用于读取新提交，不提供持续实时状态。</p>');break;
  case 'permission-info':show('权限说明','<p>没有 Agent 执行或设备读取权限。当前只保存你主动填写的业务记录和明确选择上传的资料。</p>');break;
 }
});
document.addEventListener('submit',async event=>{
 const form=event.target;if(!(form instanceof HTMLFormElement))return;event.preventDefault();
 if(form.dataset.filter){const params=Object.fromEntries([...new FormData(form)].filter(([,v])=>String(v).trim()));go(form.dataset.filter,params);return;}
 if(localProjectFormAllowed(state.scope,form.id)){await saveLocalProjectForm(form);return;}
 if(state.scope==='demo'){toast(isShowcase?'示例项目只读。登录后可切换到本人云端工作区。':'示例项目只读，请先切换到本地项目。');return;}
 if(state.scope!=='local'&&state.scope!=='personal'){toast('当前工作区不能保存此表单。');return;}
 const values=Object.fromEntries(new FormData(form)),button=form.querySelector('[type="submit"]');if(form.dataset.submitting==='true'||!button)return;form.dataset.submitting='true';button.disabled=true;
 try{
  if(state.scope==='personal'){await cloudForm(form,values);drafts.remove(form.id,form.dataset);return;}
  if(form.id==='local-text-task-form'){let saved;await mutate(d=>saved=saveTextTask(d,{...values,id:form.dataset.task},new Date().toISOString(),uuid('task')));drafts.remove(form.id,form.dataset);textTaskDialog(saved.id);toast('文字任务已保存，正文与活动记录已同步。');}
  if(form.id==='local-import-form'){const file=form.elements.backup.files[0];if(!file||file.size>30*1024*1024)throw Error('请选择小于 30 MiB 的项目备份。');const result=await localProjects.importProjects({expectedRaw:localSnapshot.raw,text:await file.text()});localSnapshot=result;state.data=result.data;drafts.remove(form.id,form.dataset);close();await render();toast('备份已导入，原有项目保持不变。');}
  if(form.id==='file-source-form'){const selected=form.querySelector('[name=file]').files[0],a=await readLocalFile(selected),{content,...attachment}=a;let m;await mutate(d=>m=saveFileSource(d,{...values,materialId:form.dataset.material,attachment,content},uuid('source-file')));close();go('library',{selected:m.id});toast('文件已保存到这台 Mac，未上传。');}
  if(form.id==='import-backup-form'){const file=form.querySelector('[name=backup]').files[0];if(!file||file.size>MAX_WORKSPACE_BYTES)throw Error('请选择不超过 2 MiB 的 JSON 备份');const result=parseBackup(await file.text());await verifyBackupImages(result.data);if(state.scope!=='personal'||state.error||state.loading)throw Error('请先切换到有效个人工作区');showRestorePreview(result);}
  if(form.id==='personal-project-form'){let p;await mutate(d=>p=form.dataset.project?editPersonalProject(d,form.dataset.project,values,new Date().toISOString(),uuid('event')):createPersonalProject(d,values,new Date().toISOString(),uuid('project')));close();go('projects/'+p.id);toast('项目已保存到这台 Mac。');}
  if(form.id==='personal-task-form'){await mutate(d=>saveTask(d,{...values,projectId:form.dataset.project,id:form.dataset.task},new Date().toISOString(),uuid('task')));close();go('projects/'+form.dataset.project,{tab:'tasks'});toast('任务已保存。');}
  if(form.id==='personal-artifact-form'){let f;await mutate(d=>f=registerTextArtifact(d,values,new Date().toISOString(),uuid('file')));close();go('artifacts',{selected:f.id,project:f.projectId});toast('v1.0 已登记，尚未送审。');}
  if(form.id==='personal-review-form'){let r;await mutate(d=>r=submitVersion(d,{...values,fileId:form.dataset.file,versionId:form.dataset.version},new Date().toISOString(),uuid('review')));close();go('approvals',{selected:r.id,project:r.projectId});toast('已将指定版本加入本地审批队列。');}
  if(form.id==='source-form'){let m;await mutate(d=>m=createSource(d,values,uuid('source')));close();go('library',{selected:m.id});toast('已保存本地文字资料，尚未关联项目。');}
  if(form.id==='source-version-form'){let v;await mutate(d=>v=updateSource(d,form.dataset.material,values.content,values.summary,uuid('source-version')));close();go('library',{selected:form.dataset.material,version:v.id});toast('来源新版本已保存；各项目原有引用版本保持不变。');}
  if(form.id==='material-link-form'){await mutate(d=>linkMaterial(d,{materialId:form.dataset.material,versionId:form.dataset.version,projectId:values.project},new Date().toISOString(),uuid('reference')));close();toast('已保存指定来源版本的项目引用。');}
  if(form.id==='template-form'){await mutate(d=>setTemplate(d,values.project,values.template,new Date().toISOString(),uuid('template')));go('workflows',{project:values.project});toast('已保存流程模板选择，未启动执行。');}
  if(form.id==='handoff-form'){await mutate(d=>recordHandoff(d,form.dataset.project,values.recipient,values.note,new Date().toISOString(),uuid('handoff')));close();toast(state.scope==='personal'?'已保存人工交接与版本快照，未发送文件。':'已保存演示交接与版本快照，未发送文件。');}
  if(form.id==='new-project-form'){let created;await mutate(d=>created=createProject(d,values,new Date().toISOString(),uuid('project')));close();go('projects/'+created.id);toast('已创建本地演示项目。');}
  if(form.id==='new-version-form'){let v;await mutate(d=>v=(state.scope!=='demo'?savePersonalVersion:publishTextVersion)(d,form.dataset.file,values.content,values.summary,new Date().toISOString(),uuid('version')));close();go('artifacts',{selected:form.dataset.file,version:v.id});toast(state.scope!=='demo'?'新版本已保存，尚未送审。':'新版本已保存，并生成独立待审记录。');}
  drafts.remove(form.id,form.dataset);
 }catch(err){form.dataset.submitting='false';button.disabled=false;const errorNode=form.querySelector('.form-error');if(errorNode){errorNode.textContent=err.message;if(err.status===409&&!form.querySelector('[data-action=refresh-form]')){const refresh=document.createElement('button');refresh.type='button';refresh.className='outline-button';refresh.dataset.action='refresh-form';refresh.textContent='刷新并保留表单';errorNode.after(refresh);}}else toast(err.message);}
});
document.addEventListener('change',async event=>{
 const n=event.target;
 if(n.matches('[data-local-project-editor]')){const id=n.value;n.value='';if(id)localProjectDialog(id);return;}
 if(n.id==='restore-confirm'){const b=$('[data-action=apply-restore]');if(b)b.disabled=!(pendingRestore?.downloaded&&n.checked);return;}
 if(n.id==='workspace-scope'){if(!(isShowcase&&ownerCloud.authenticated&&n.value==='personal')){n.value='demo';toast(isShowcase?'公开展示默认仍是示例。登录后请使用“本人云端”切换。':'展示版仅提供合成示例。');return;}
  if(state.loading||cloudSaving||cloudUploading||!['personal','demo'].includes(n.value)){n.value=state.scope;return;}
  try{drafts.clear();discardPending();state.hasLoaded=false;state.lastReadAt=null;localStorage.setItem(WORKSPACE_SELECTION_KEY,n.value);close();state.scope=n.value;state.data=blank(state.scope);state.mode='normal';state.error='';lastPath='';void load();}catch{toast('无法保存工作区选择，原记录未改变。');render();}return;
 }
 if(n.dataset.pageTheme){themePreferences.set(n.dataset.pageTheme,n.value);const status=$('#theme-edit-status');if(status)status.textContent=themeStatus();return;}
 if(n.closest('[data-filter]')&&n.tagName==='SELECT')return n.closest('form').requestSubmit();
 if(n.id==='demo-state'){state.mode=n.value;render();return;}
 if((n.id==='density'||n.id==='reduced-motion')&&state.scope==='personal'&&state.publicReadOnly){render();showOwnerAccess();return;}
 if(n.id==='density'||n.id==='reduced-motion'){if(state.scope==='personal'){try{await cloudMutate('preferences',n.id==='density'?{density:n.value}:{reducedMotion:n.checked});toast('显示设置已保存到本人云端。');}catch(err){toast(err.message);render();}return;}if(n.id==='density')state.data.preferences.density=n.value;else state.data.preferences.reducedMotion=n.checked;render();toast(state.scope==='local'?'显示设置已更新，仅在本次浏览生效。':'显示设置已更新，仅在本次示例浏览生效。');return;}
});
window.addEventListener('storage',event=>{if(state.scope==='local'&&(event.key===LOCAL_PROJECT_KEY||event.key===null)){state.error='另一个标签页已修改或清除了本地记录。当前内容与表单输入仍保留，请刷新并核对后再保存。';if(!dialog.open||!dialog.querySelector('#local-project-form'))render();else{dialog.querySelector('.form-error').textContent=state.error;addLocalRefreshButton(dialog.querySelector('#local-project-form'));}toast(state.error);}if(state.scope==='demo'&&(event.key===storageKey()||event.key===null))load();if([THEME_STORAGE_KEY,LEGACY_THEME_KEY,null].includes(event.key)){if(themePreferences.dirty){toast('另一标签页更新了页面风格；本页草稿保留，保存前请刷新核对。');return;}themePreferences.load();render();}});
document.addEventListener('error',event=>{const n=event.target;if(n.matches?.('[data-preview-resource],.local-file-image')){n.hidden=true;const msg=n.closest('.file-preview')?.nextElementSibling;if(msg)msg.hidden=false;}},true);
async function readOwnerCloud(){if(!isShowcase)return;try{const response=await fetch('/api/noor/auth/session',{credentials:'same-origin',cache:'no-store'});const body=await response.json();ownerCloud=body?.authenticated===true&&/^[a-f0-9]{64}$/.test(body.csrf||'')?{authenticated:true,csrf:body.csrf}:{authenticated:false,csrf:''};}catch{ownerCloud={authenticated:false,csrf:''};}setCloudWriteCsrf(ownerCloud.csrf);}
await presentationReady;
await readOwnerCloud();
if(isShowcase&&!isMacWorkspace&&ownerCloud.authenticated){try{if(sessionStorage.getItem(SHOWCASE_SCOPE_KEY)==='personal'){state.scope='personal';state.data=blank('personal');}}catch{}}
load();

function fileSourceDialog(mid,jobId){if(!['personal','local'].includes(state.scope))return;if(state.scope==='local'){show('添加本机文件',`<form id="file-source-form"><label>资料名称<input name="name" required maxlength="160"></label><label>资料来源<input name="source" required value="本人提供" maxlength="200"></label><label>选择文件<input name="file" type="file" accept=".txt,.md,.png,.jpg,.jpeg,.webp,.pdf,.docx,.pptx" required></label><label>版本说明<textarea name="summary" required maxlength="1000">首次文件入库</textarea></label><p>保存到这台 Mac。支持 TXT/MD、PNG/JPEG/WebP、PDF、DOCX、PPTX；每份不超过 5 MiB，全部历史附件合计不超过 20 MiB。Office 文件仅保存和下载，不提供预览。</p><p class="form-error" role="alert"></p><button type="button" class="outline-button" data-action="close-dialog">取消</button><button type="submit" class="primary-button">保存到本机</button></form>`);return;}const m=state.data.workspace.materials.find(m=>m.id===mid);show(m?'选择文件创建来源新版':'选择文件保存到云端',`<form id="file-source-form" ${jobId?`data-job="${e(jobId)}"`:''} ${m?`data-material="${e(mid)}"`:''}>${jobId?`<p class="notice">上传后关联任务：${e(jobs(state.data).find(j=>j.id===jobId)?.title)}，并引用到其所属项目。</p>`:''}<label>资料名称<input name="name" required maxlength="160" ${m?'readonly':''} value="${e(m?.name||'')}"></label><label>资料来源<input name="source" required maxlength="200" ${m?'readonly':''} value="${e(m?.source||'本人提供')}"></label><label>选择文件<input type="file" name="file" required accept=".txt,.md,.png,.jpg,.jpeg,.webp,.pdf,.pptx,.docx"></label><label>上传并发<select name="concurrency"><option value="1">1 路 · 节省内存</option><option value="2">2 路 · 本地测试</option></select></label><p data-upload-progress role="status"></p><button type="button" data-action="cancel-upload" class="outline-button" hidden>取消上传并回收</button><label>版本说明<textarea name="summary" required maxlength="1000">${m?'':'首次文件入库'}</textarea></label><p class="notice">${e(FILE_LIMIT_NOTE)} ${isShowcase?'点击保存时，只上传本次选择的文件到本人云端。匿名访客不能读取这些文件。':'点击保存时，仅上传本次明确选择的文件到当前公开站点；资料和附件可免登录查看。'}不自动导入旧文件。新版保留原文件与各项目原引用，并要求重新核对。</p><p class="form-error" role="alert"></p><div class="button-row"><button type="button" data-action="close-dialog" class="outline-button">取消</button><button type="submit" class="primary-button">保存到当前云端</button></div></form>`);}
function streamBackupDownload(backup){const a=document.createElement('a');a.href=backup.url;a.download=`NOOR-full-v2-r${backup.revision}.noor2`;document.body.append(a);a.click();a.remove();}
function importDialog(){if(state.scope!=='personal'||state.error)return toast('请先进入有效个人工作区');pendingRestore=null;show('导入个人备份 · 先预览',`<form id="import-backup-form"><p data-restore-progress role="status"></p><label>选择完整备份（.noor2 或旧 .json）<input type="file" name="backup" accept=".noor2,.json,application/json,application/octet-stream" required></label><p class="notice">新版分文件备份最多 102 MiB，旧 JSON 最多 32 MiB。先逐文件校验并预览，保存当前完整备份、明确确认后才恢复。不会自动导入本机旧工作区，也不会解析 Office 内容。</p><p class="form-error" role="alert"></p><div class="button-row"><button type="button" class="outline-button" data-action="close-dialog">取消</button><button type="submit" class="primary-button">校验并预览</button></div></form>`);}
const restoreLabels={agentJobs:'智能体任务登记',agentReports:'Agent 自报事件',projects:'项目',tasks:'任务',outputs:'产物',outputVersions:'产物版本',materials:'资料',sourceVersions:'来源版本',embeddedFiles:'内嵌文件',references:'项目引用',approvals:'审批',activities:'活动',handoffs:'交接记录'};
function showRestorePreview(backup){
 const before=backupSummary(state.data),after=backupSummary(backup.data);
 pendingRestore={backup,expectedRevision:cloudRevision,downloaded:false};
 show('云端恢复预览 · 尚未替换',`<p class="notice">将整体替换本人云端工作区；其他设备下次读取会看到此结果。当前记录不合并。此预览尚未上传备份文件或替换记录。请先下载当前完整备份。</p><div class="local-table-scroll"><table class="restore-summary"><thead><tr><th>记录</th><th>当前</th><th>恢复后</th></tr></thead><tbody>${Object.entries(restoreLabels).map(([k,label])=>`<tr><td>${label}</td><td>${before[k]}</td><td>${after[k]}</td></tr>`).join('')}</tbody></table></div><button class="outline-button" data-action="download-before-restore">下载恢复前完整备份</button><p id="restore-download-note" role="status">必须先保存当前备份，再勾选确认。</p><label class="restore-check"><input id="restore-confirm" type="checkbox" disabled>我已保存恢复前备份，并确认替换本人云端工作区</label><p id="restore-error" class="form-error" role="alert"></p><div class="button-row"><button class="outline-button" data-action="close-dialog">取消，不修改</button><button class="primary-button" data-action="apply-restore" disabled>确认替换云端工作区</button></div>`);
}
async function downloadBeforeRestore(){const b=$('[data-action=download-before-restore]');if(!pendingRestore||b.disabled)return;b.disabled=true;try{const p=pendingRestore;const backup=await requestStreamBackup(p.expectedRevision,cloudRequest);streamBackupDownload(backup);if(pendingRestore!==p)return;p.downloaded=true;p.receiptId=backup.receiptId;$('#restore-confirm').disabled=false;$('#restore-download-note').textContent='已发起完整备份下载。请确认文件实际保存后勾选下方确认（30 分钟内有效）。';}catch(error){$('#restore-error').textContent=error.message;}finally{b.disabled=false;}}
async function applyRestore(){const b=$('[data-action=apply-restore]');if(!b||b.disabled||cloudSaving)return;b.disabled=true;cloudSaving=true;try{const p=pendingRestore;if(!p)throw Error('恢复预览已过期');p.confirmed=$('#restore-confirm').checked;const current=await cloudRequest('state');if(current.revision!==p.expectedRevision)throw Error('云端记录已在其他会话变化，请重新预览并备份');const result=await restoreCloud(p);state.data=result.data;cloudRevision=result.revision;cloudSaving=false;close();render();toast('本人云端工作区已恢复；本机旧数据未修改。');}catch(error){$('#restore-error').textContent=error.message;b.disabled=false;}finally{cloudSaving=false;}}
async function cloudMutate(action,args){if(state.scope!=='personal')throw Error('本地项目和示例不会提交云端操作');if(cloudSaving||state.loading||state.error)throw Error('请等待当前操作完成，或先重新加载云端');cloudSaving=true;try{const result=await cloudCommand(action,args,cloudRevision);state.data=result.data;cloudRevision=result.revision;state.lastReadAt=new Date().toISOString();render();return result.result;}catch(error){if(error.status===401){drafts.clear();discardPending();state.data=blank(state.scope);state.hasLoaded=false;state.lastReadAt=null;state.error='登录已失效，请重新登录后读取记录';if(dialog.open)dialog.close();render();}throw error;}finally{cloudSaving=false;}}
async function cloudForm(form,values){
 if(state.scope!=='personal')throw Error('本地项目和示例不会提交云端表单');
 let result;
 switch(form.id){
 case 'agent-report-form':{const {reference,...args}=values;const [materialId,versionId]=(reference||'').split('|');result=await cloudMutate('agentReport',{...args,observedAt:new Date(values.observedAt).toISOString(),...(materialId?{materialId,versionId}:{})});close();go('agents',{selected:result.id});break;}
 case 'agent-link-form':result=await cloudMutate('agentLink',{jobId:form.dataset.job,...values});close();go('agents',{selected:result.id});break;
 case 'agent-register-form':result=await cloudMutate('agentRegister',values);close();go('agents',{selected:result.id});break;
 case 'agent-update-form':result=await cloudMutate('agentUpdate',{jobId:form.dataset.job,...values,observedAt:new Date(values.observedAt).toISOString()});close();go('agents',{selected:result.id});break;
 case 'agent-retry-form':result=await cloudMutate('agentRetry',{jobId:form.dataset.job,...values});close();go('agents',{selected:result.id});break;
 case 'agent-attach-form':{const [materialId,versionId]=values.reference.split('|');result=await cloudMutate('agentAttach',{jobId:form.dataset.job,materialId,versionId});close();go('agents',{selected:result.id});break;}
 case 'agent-deliver-form':result=await cloudMutate('agentDeliver',{jobId:form.dataset.job,...values});close();go('agents',{selected:result.id});break;
 case 'personal-project-form':result=await cloudMutate(form.dataset.project?'projectEdit':'projectCreate',form.dataset.project?{projectId:form.dataset.project,values}:values);close();go('projects/'+result.id);break;
 case 'personal-task-form':await cloudMutate('taskSave',{...values,projectId:form.dataset.project,...(form.dataset.task?{id:form.dataset.task}:{})});close();go('projects/'+form.dataset.project,{tab:'tasks'});break;
 case 'personal-artifact-form':result=await cloudMutate('artifactCreate',values);close();go('artifacts',{selected:result.id,project:result.projectId});break;
 case 'personal-review-form':result=await cloudMutate('reviewSubmit',{...values,fileId:form.dataset.file,versionId:form.dataset.version});close();go('approvals',{selected:result.id,project:result.projectId});break;
 case 'new-version-form':result=await cloudMutate('versionCreate',{fileId:form.dataset.file,...values});close();go('artifacts',{selected:form.dataset.file,version:result.id});break;
 case 'source-form':result=await cloudMutate('sourceCreate',values);close();go('library',{selected:result.id});break;
 case 'source-version-form':result=await cloudMutate('sourceVersion',{materialId:form.dataset.material,...values});close();go('library',{selected:form.dataset.material,version:result.id});break;
 case 'file-source-form':{const file=form.querySelector('[name=file]').files[0];if(form.uploadFile!==file){if(form.uploadId&&form.uploadMultipart)throw Error('请先取消回收旧上传，再选择其他文件');form.uploadMultipart=/\.(pdf|pptx|docx)$/i.test(file?.name||'');form.uploadFile=file;form.uploadId=crypto.randomUUID();}let uploaded;cloudUploading=true;form.uploadControl=new AbortController();const cancelButton=form.querySelector('[data-action=cancel-upload]');cancelButton.hidden=!/\.(pdf|pptx|docx)$/i.test(file?.name||'');cancelButton.textContent='取消上传并回收';form.querySelector('[name=file]').disabled=true;try{uploaded=await uploadFile(file,form.uploadId,{concurrency:Number(values.concurrency||1),signal:form.uploadControl.signal,onProgress:p=>{form.querySelector('[data-upload-progress]').textContent=p.stage==='verifying'?'分片已到齐，正在核对文件完整性…':`已上传 ${(p.loaded/1048576).toFixed(1)} / ${(p.total/1048576).toFixed(1)} MiB`;}});cancelButton.hidden=true;}catch(error){if(error.cancelled){form.uploadId=null;form.uploadFile=null;cancelButton.hidden=true;}throw error;}finally{cloudUploading=false;form.uploadControl=null;form.querySelector('[name=file]').disabled=false;}if(!dialog.open||state.scope!=='personal')throw Error('表单已关闭，文件未加入工作区；可重新选择相同文件继续。');result=await cloudMutate(form.dataset.job?'agentUpload':'sourceFile',{...(form.dataset.job?{jobId:form.dataset.job}:{}),name:values.name,source:values.source,summary:values.summary,fileId:uploaded.attachment.fileId,...(form.dataset.material?{materialId:form.dataset.material}:{})});close();go(form.dataset.job?'agents':'library',{selected:result.id});break;}
 case 'material-link-form':await cloudMutate('referenceSave',{materialId:form.dataset.material,versionId:form.dataset.version,projectId:values.project});close();break;
 case 'template-form':await cloudMutate('templateSave',{projectId:values.project,templateId:values.template});go('workflows',{project:values.project});break;
 case 'handoff-form':await cloudMutate('handoffSave',{projectId:form.dataset.project,recipient:values.recipient,note:values.note});close();break;
 case 'import-backup-form':{const file=form.querySelector('[name=backup]').files[0];if(!file||file.size>MAX_CONTAINER_BYTES)throw Error('请选择不超过 102 MiB 的完整备份');const isManifest=file.name.endsWith('.noor2');if(!isManifest&&file.size>CLOUD_BACKUP_LIMIT)throw Error('旧 JSON 备份仍限制为 32 MiB');const backup=isManifest?await parseManifestFile(file,text=>{form.querySelector('[data-restore-progress]').textContent=text;}):await parseCloudBackup(await file.text());if(dialog.open&&form.isConnected)showRestorePreview(backup);return;}
 default:throw Error('当前表单不属于云端操作');
 }
 toast('已保存；未执行 Agent 或对外发送。');
}
