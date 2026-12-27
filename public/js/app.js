import {mountLetterLinks} from './letter-transfer.js';
import {letterUrl,legacyApprovalLetter,projectLetterHref} from './project-handoff.js';
import {uploadAgentRole} from './agent-roles.js';
import {saveTextTask,textFileForTask} from './local-text-tasks.js';
import {createDiskProjectStore} from './local-disk-store.js';
import {LOCAL_PROJECT_KEY,localProjectFormAllowed,localProjectRoute,resetProjectSourceContexts,revealSavedLocalProject,localProjectForm} from './local-project-workspace.js';
import {applyDrawerTheme,inheritWorkspaceSurface,prepareWorkspaceDrawer} from './drawer-theme.js';
import {internalActionMarkup,convertInternalAnchors} from './internal-actions.js';
import {revealDialog,cancelDialogMotion} from './interaction-motion.js';
import {mountDetailInspector} from './detail-inspector.js';
import {readRoute,detailPresentation,readingTransition,mountDetailNavigation,plainRouteClick} from './detail-navigation.js';
import {mountReferencePageTransition} from './reference-page-transition.js';
import {projectPhotoURL} from './project-photo.js';
import {filledPrompt,libraryResource} from './library-resources.js';
import {exampleName,exampleViewer,mountExample} from './library-examples.js';
import {jumpToSection,promptForm} from './library-resource-view.js';
import {checkForm,hasChecks,mountCheck,refreshCheck} from './library-checks.js';
import {mountSlidePlan,slidePlanForm} from './library-slide-form.js';
import {mountLibraryLoop} from './library-loop.js';
import {detailPageMarkup} from './detail-page.js';
import {artifactDetailRecord,artifactDetailMarkup,mountArtifactPreview} from './artifact-detail.js';
import {isFileDetailRoute,restoreFileDisclosures} from './file-detail-origin.js';
import {workflowProjectHref} from './project-route.js';
import {applyRoundPalette,mountRoundScene,projectScenePalette} from './round-scene.js';
import {cacheProjectEntry,projectEntryId,projectEntryKey,readProjectEntry,validProjectPalette} from './project-entry.js';
import {readDisplayMode,navigateDisplayMode,publicDynamicOnly} from './display-mode.js';
import {mountDisplayMode} from './display-mode.js';
import {parseManifestFile,requestStreamBackup} from './manifest-client.js';
import {MAX_CONTAINER_BYTES} from './manifest-format.js';
import {cancelMultipart} from './multipart-client.js';
import {request as cloudRequest,cloudCommand,discardPending,uploadFile,downloadFile,parseCloudBackup,restoreCloud,setCloudWriteCsrf,CLOUD_BACKUP_LIMIT} from './cloud-client.js';
import {readLocalFile,decodeBytes,SOURCE_FILE_ACCEPT,restrictedOffice,MAX_WORKSPACE_BYTES,verifyBackupImages} from './local-files.js';
import {parseBackup,backupSummary} from './backup.js';
import {createDraftStore} from './form-drafts.js';
import {jobs,agentJobState} from './agent-work.js';
import {agentForm} from './agent-status.js';
import {agentDetailIdentity,fetchAgentDetail,fetchAgentEvent} from './agent-detail-data.js';
import {isAgentEventId} from './upload-contract.js';
import {agentDetailMarkup} from './agent-detail-view.js';
import {emptyPersonalWorkspace,createPersonalProject,editPersonalProject,saveTask,registerTextArtifact,savePersonalVersion,submitVersion} from './personal-workspace.js';
import {personalProjectForm,taskForm,artifactForm,submitForm} from './personal-forms.js';
import {materialVersion,linkMaterial,setTemplate,recordHandoff,runForProject,createSource,updateSource,saveFileSource} from './workspace-model.js';
import {applyPageTheme} from './page-theme-shell.js';
import {themePreferences,THEME_STORAGE_KEY,LEGACY_THEME_KEY} from './theme-preferences.js';
import {themeStatus} from './theme-editor.js';
import {AGENTS,counts,fileVersion,decide} from './workflow-model.js';
import {agentName} from './upload-contract.js';
import {orderTemplate} from './order-templates.js';
import {appointment,roundScope} from './order-policy.js';
import {businessCategories} from './business-categories.js';
import {replySheet,refreshReply} from './order-replies.js';
import {orderPacket,rolePackets,packetSheet,intakePacket} from './order-packet.js';
import {compactProjectQuery,orderSourceForm,templateCopyForm,projectValues,syncOrderPicker,roundStartForm,formPlan,transferForm,restartForm,decisionForm} from './order-views.js';
import {paperFinalChoices,projectRounds,roundName} from './project-rounds.js';
import {isPaperProject,paperReductionLabels} from './paper-reduction.js';
import {formActions,escapeHtml as e,routeHref as url} from './markup.js';
import {overview,artifactPreview,renderPage as renderBusinessPage} from './workflow-views.js';
import {renderWorkflowCase} from './workflow-case-content.js';
import {createControlDeskMotion} from './control-desk-motion.js';
import {managerDeskMarkup,managerDeskSummary,mountManagerDesk,nextPendingApproval,readTime} from './manager-desk.js';
import {fetchAgentActivity,withUploadActivity} from './agent-activity-client.js';
import {afterFirstScreenIdle} from './chapter-assets.js';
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
const controlScreen=document.createElement('section');
controlScreen.id='control-screen';
controlScreen.dataset.referenceTextMotion='off';
controlScreen.hidden=true;
controlScreen.tabIndex=-1;
controlScreen.setAttribute('aria-label','中控台');
const controlMotion=createControlDeskMotion(controlScreen);
let controlReturn=null,controlDataChanged=false,arrivingFromControl=false,openBookmarkedControl=location.hash==='#/control';
if(openBookmarkedControl)history.replaceState(history.state,'',location.pathname+location.search+'#/overview');
const pageTransition=stream?mountReferencePageTransition(document.body):null;
let parkedList=null,lastStreamMarkup='',settingsRedraw=false;
let displayedHref=location.hash||'#/overview',viewRendered=false,queuedRender=false,navigationGeneration=0;
const blank=emptyPersonalWorkspace;
const localProjects=createDiskProjectStore();
let localSnapshot=null,localSaving=false;
let dialogCloseRestoresFocus=true;
const localDraftBases=new Map();
const isMacWorkspace=['127.0.0.1','localhost'].includes(location.hostname);
const isShowcase=document.documentElement.dataset.showcase==='true';
const hostedShowcase=isShowcase&&!isMacWorkspace;
const showcaseOwnerAccess=isShowcase&&location.hostname==='ethansilas.com';
const sharedCloud=isShowcase&&location.hostname==='business.ethansilas.com';
let ownerCloud={authenticated:false,csrf:''};
let uploadActivity={state:isMacWorkspace?'local':'loading',items:[]};
const agentReads=Object.create(null);
let activityRead=null,accessVersion=0;
let textQueue=null,textQueueRead=0;
async function readTextQueue(){
 if(!sharedCloud&&!showcaseOwnerAccess)return;
 const read=++textQueueRead;
 try{
  const response=await fetch('/api/noor/connect/v1/state?view=queue',{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw Error('queue unavailable');
  const {jobs}=await response.json();
  if(read===textQueueRead)textQueue=jobs.map(job=>({
   ...job,href:letterUrl({jobId:job.id})
  }));
 }catch{if(read===textQueueRead)textQueue=null;}
}
function replaceUploadActivity(result){
 uploadActivity=result;
 if(result.state==='unauthorized')accessVersion++;
 for(const [slug,read] of Object.entries(agentReads)){
  if(read.state!=='loading')delete agentReads[slug];
 }
}
async function refreshUploadActivity(){
 if(!sharedCloud&&!showcaseOwnerAccess)return;
 if(!activityRead){
  const version=accessVersion;
  activityRead=fetchAgentActivity().then(result=>{
   if(version===accessVersion)replaceUploadActivity(result);
  }).finally(()=>{activityRead=null;});
 }
 return activityRead;
}
async function readControlAgent(slug){
 if(isMacWorkspace||!uploadAgentRole(slug)){
  await load();
  return;
 }
 if(!sharedCloud&&!showcaseOwnerAccess)return;
 if(agentReads[slug]?.state==='loading')return;
 const restoreRetryFocus=document.activeElement?.dataset.action==='control-agent-retry';
 agentReads[slug]={state:'loading',items:[]};
 updateControlScreen();
 const result=await fetchAgentActivity({agent:slug});
 if(result.state==='unauthorized'){
  replaceUploadActivity(result);
 }else if(['ok','empty'].includes(result.state)&&uploadActivity.state==='unauthorized'){
  // The owner may have signed in in another tab since opening the desk.
  await refreshUploadActivity();
 }
 agentReads[slug]=uploadActivity.state==='unauthorized'?uploadActivity:result;
 if(!controlScreen.hidden){
  updateControlScreen();
  if(restoreRetryFocus&&document.activeElement===controlScreen&&controlScreen.dataset.ccSelectedAgent===slug){
   controlScreen.querySelector('[data-action="control-agent-retry"]')?.focus({preventScroll:true});
  }
 }
}
const initialScope=isMacWorkspace?'local':'personal';
let state={scope:initialScope,data:blank(initialScope),mode:'normal',error:'',loading:false,hasLoaded:false,lastReadAt:null,opener:null,openerSelector:null,toastTimer:null};
const initialProject=sharedCloud?projectEntryId(location.hash):null;
let projectSeed=null,queuedProjectNavigation=null;
if(initialProject){
 try{
  projectSeed=readProjectEntry(sessionStorage,initialProject);
  if(projectSeed)state.data=projectSeed.data;
 }catch{}
}

const themePreviewBar=document.createElement('aside');themePreviewBar.className='theme-preview-bar';themePreviewBar.setAttribute('aria-label','页面风格预览');themePreviewBar.hidden=true;document.body.append(themePreviewBar);
let pendingRestore=null,cloudRevision=0,cloudSaving=false,cloudUploading=false;
const prepareEnvelope=mountLetterLinks(document,()=>state.hasLoaded&&!state.error&&(sharedCloud||isMacWorkspace)?
 {data:state.data,revision:isMacWorkspace?localSnapshot?.revision:cloudRevision}:null);
let cleanupDetailVideos=()=>{};
let cleanupRoundScene=()=>{};
let detailRead=null;
let cleanupLibraryLoop=()=>{};
let cleanupArtifactPreview=()=>{},fileDetailMarkup='';
let renderGeneration=0,lastPath='',decisionBusyUntil=0,lastDecisionId=null;

const uuid=prefix=>`${prefix}-${crypto.randomUUID()}`;
function route(){return readRoute(location.hash)||readRoute('#/overview');}
function renderPage(data,path,q,mode){const safe=state.scope==='local'?localProjectRoute(data,{path,q}):{path,q};const view=['agents','activity'].includes(safe.path[0])?{...data,uploadActivity,textQueue}:sharedCloud&&safe.path[0]==='approvals'?{...data,textQueue}:data;
 const eventId=safe.q.get('selected');
 if(safe.path[0]==='activity'&&safe.q.get('agentEvent')==='1'&&detailRead?.eventId===eventId&&!data.activities.some(row=>row.id===eventId)){
  const status=detailRead.result.state;
  const messages={loading:'正在读取上传记录…',unauthorized:sharedCloud?'上传记录暂不可读取。':'登录后可查看这条上传记录。',missing:'未找到这条上传记录。',unconfigured:'上传通道尚未配置。',error:'上传记录读取失败。'};
  const action=status==='unauthorized'&&!sharedCloud?'<a class="text-link" href="/api/noor/auth/github/start">所有者登录</a>':status==='error'?'<button type="button" class="text-link" data-action="reload-upload-event">重新读取</button>':'';
  return '<div class="night-business night-activity"><p class="night-empty" role="status">'+(messages[status]||messages.missing)+' '+action+'</p></div>';
 }
 return renderBusinessPage(view,safe.path,safe.q,mode,{sharedCloud});
}

function detailSource({path,q}){
 if(path[0]==='agents'){
  const identity=agentDetailIdentity(q.get('agent'));
  if(identity)return {key:'agent/'+identity.id,identity};
 }
 const eventId=q.get('selected');
 if(path[0]==='activity'&&q.get('agentEvent')==='1'&&isAgentEventId(eventId))return {key:'event/'+eventId,eventId};
 return null;
}
function syncDetailRead(source,refresh=false){
 if(detailRead?.key===source?.key&&!refresh)return;
 detailRead?.controller.abort();
 detailRead=null;
 if(!source)return;
 // Local source checks depend on the saved task IDs in the workspace snapshot.
 if(isMacWorkspace&&!state.hasLoaded&&!state.error)return;
 const read={...source,controller:new AbortController(),result:{state:'loading',items:[]}};
 detailRead=read;
 // Reserved seats have no live feed. Keep the mounted portrait while it decodes.
 if(source.identity&&!source.identity.upload&&!(isMacWorkspace&&source.identity.id==='HERMES')){
  read.result={state:'unsupported',items:[]};
  return;
 }
 if(!isMacWorkspace&&!sharedCloud&&!showcaseOwnerAccess){
  read.result={state:'unconfigured',items:[]};
  return;
 }
 const {signal}=read.controller;
 const request=source.identity?fetchAgentDetail(source.identity.id,{local:isMacWorkspace,data:state.data,signal})
  :fetchAgentEvent(source.eventId,{signal});
 Promise.resolve(request).catch(()=>({state:'error',items:[]})).then(result=>{
  if(detailRead!==read||detailSource(route())?.key!==read.key)return;
  read.result=result;
  if(result.state==='unauthorized'&&(source.eventId||source.identity?.upload))replaceUploadActivity({state:'unauthorized',items:[]});
  if(source.identity&&document.querySelector('[data-agent-detail]')?.dataset.agentDetail===source.identity.id){
   drawAgentDetail(detailPage,route().q);
  }else if(!source.identity)void render();
 });
}
function drawAgentDetail(host,q){
 const current=host.querySelector('[data-agent-detail]'),focused=host.contains(document.activeElement)?document.activeElement:null;
 const activeKey=focused&&['id','data-noor-route','data-action','href'].find(key=>focused.hasAttribute(key));
 const data={...state.data,textQueue};
 const html=agentDetailMarkup(data,q,{scope:state.scope,activity:detailRead?.result||{state:'loading',items:[]},
  loading:state.loading,hasLoaded:state.hasLoaded,error:state.error,sharedCloud,canWrite:!state.publicReadOnly&&!writeLocked()});
 host.innerHTML=internalActionMarkup('<div class="noor-detail-body">'+html+'</div>');
 const origin=readRoute(navigation.returnHref());
 if(origin?.path[0]==='agents'&&detailPresentation(origin)==='chapter')host.querySelector('.ad-back')?.setAttribute('data-detail-return','');
 if(activeKey&&current?.dataset.agentDetail===host.querySelector('[data-agent-detail]')?.dataset.agentDetail){
  const next=[...host.querySelectorAll('a,button,h1,h2')].find(node=>node.getAttribute(activeKey)===focused.getAttribute(activeKey));
  next?.focus({preventScroll:true});
 }
}

function replaceProjectLocation(href){
 const historyState={...history.state,noorPage:{href,index:history.state?.noorPage?.index??0}};delete historyState.noorInspector;
 history.replaceState(historyState,'',location.pathname+location.search+href);window.dispatchEvent(new Event('noor:route-context'));
}
function go(path,params={}){
 const href=url(path,params),letter=legacyApprovalLetter(href);
 if(letter){
  const {path,q}=route();
  location.assign(path[0]==='projects'&&path[1]?projectLetterHref(letter,path[1],q):letter);return;
 }
 navigation.navigate(href);
}
function openSavedMaterial(selected,values,shelf=values.archiveShelf){
 const category=values.archiveCategory;
 go('library',{...(shelf?{view:'files',shelf}:{}),...(category?{category}:{}),selected});
}
function toast(msg){clearTimeout(state.toastTimer);
 if(stream&&state.scope==='personal')inheritWorkspaceSurface($('#toast'),null,route().path[0]);
 else delete $('#toast').dataset.surface;
 $('#toast').textContent=msg;$('#toast').hidden=false;state.toastTimer=setTimeout(()=>$('#toast').hidden=true,4500);}
function show(title,body,opener=document.activeElement,{animate=true,formDrawer=false}={}){
 clearTimeout(state.toastTimer);$('#toast').hidden=true;
 if(formDrawer)dialog.classList.add('noor-inspector','workspace-form-drawer');
 dialog.dataset.workspaceScope=state.scope;
 if(stream)applyDrawerTheme(dialog,opener,route().path[0]);
 if(formDrawer&&state.scope==='personal')inheritWorkspaceSurface(dialog,opener,route().path[0]);
 state.opener=opener;state.openerSelector=opener?.id?'#'+CSS.escape(opener.id):opener?.dataset.action?`[data-action="${CSS.escape(opener.dataset.action)}"]`:null;
 $('#detail-title').textContent=title;$('#detail-content').innerHTML=stream?internalActionMarkup(body):body;dialog.querySelector('.dialog-eyebrow').textContent=dialog.dataset.inspectorPage==='library'?'NOOR / 资料库':state.scope==='local'?'NOOR / 本机工作区':state.scope==='personal'?'NOOR':'NOOR';const form=dialog.querySelector('form');if(form&&!form.dataset.filter&&!form.hasAttribute('data-ephemeral')){const saved=drafts.read(form.id,form.dataset);if(saved){for(const [name,value] of Object.entries(saved)){const input=form.elements.namedItem(name);if(input&&input.type!=='file'&&!input.disabled&&!input.readOnly){if(input.type==='checkbox')input.checked=value==='on';else input.value=value;}}const note=document.createElement('p');note.className='notice';note.textContent='已恢复当前页面会话的文字草稿；文件请重新选择。';if(!formDrawer)form.prepend(note);}const note=document.createElement('p');note.className='subtle';note.textContent='失败后保留输入；关闭可在本页重新打开恢复草稿。刷新或关闭网页前请保存。';if(!formDrawer)form.append(note);}
 if(formDrawer&&state.scope==='personal')prepareWorkspaceDrawer(dialog);
 if(form?.id==='personal-project-form')syncOrderPicker(form);
 if(form?.id==='reply-sheet')refreshReply(form);
 if(form?.id==='round-start-form')syncStage(form);
 const review=dialog.querySelector('[data-review]'),comment=dialog.querySelector('#review-comment');if(review&&comment)comment.value=drafts.read('review-comment',{aid:review.dataset.review})?.comment||'';applyWriteLock(dialog);dialog.showModal();
 if(animate){
  if(formDrawer){
   // Move focus before starting the animations to avoid a second layout.
   const heading=$('#detail-title');
   heading.tabIndex=-1;
   heading.focus({preventScroll:true});
  }
  revealDialog(dialog);
  if(!formDrawer)dialog.querySelector('.close-button').focus({preventScroll:true});
 }else cancelDialogMotion(dialog);
}
const ownerActions=new Set(['order-source','use-template','save-template','round-start','round-transfer','round-restart','round-advance','round-revise','round-final','local-project-import','hermes-run','new-project','edit-project','new-task','edit-task','task-state','new-artifact','submit-version','new-source','file-source','source-version','link-material','handoff','new-version','import-backup','download-before-restore','apply-restore','reclaim-uploads','agent-report','agent-link','agent-register','agent-update','agent-retry','agent-attach','agent-deliver','agent-upload']);
function writeLocked(){return state.loading||!state.hasLoaded||Boolean(state.error);}
function isWriteButton(button){return ownerActions.has(button.dataset.action)||Boolean(button.dataset.decision)||button.dataset.mode==='CREATE';}
function applyWriteLock(root=document){
 for(const node of root.querySelectorAll('button,form:not([data-filter]) [type=submit]')){
  if(!isWriteButton(node)&&!node.matches('form:not([data-filter]) [type=submit]'))continue;
  if(writeLocked()&&!node.disabled){node.disabled=true;node.dataset.workspaceLocked='true';}
  else if(!writeLocked()&&node.dataset.workspaceLocked){node.disabled=false;delete node.dataset.workspaceLocked;}
 }
}
function publicOwnerAction(b){return !sharedCloud&&state.scope==='personal'&&state.publicReadOnly&&(ownerActions.has(b.dataset.action)||Boolean(b.dataset.decision)||b.dataset.mode==='CREATE');}
function showOwnerAccess(){show('登录工作区','<a class="primary-button" href="/api/noor/auth/github/start">使用 GitHub 登录</a>');}
function rememberForm(form){if(!form?.id||form.dataset.filter||form.hasAttribute('data-ephemeral'))return;drafts.save(form.id,form.dataset,Object.fromEntries([...new FormData(form)].filter(([,v])=>typeof v==='string')));}
function syncStage(form){
 const project=state.data.projects.find(p=>p.id===form.dataset.project);
 if(project)form.querySelector('output').textContent=roundScope(project,formPlan(form));
}
dialog.addEventListener('input',event=>{
 const form=event.target.closest('form');
 if(form?.id==='library-check')return;
 if(form?.id==='library-prompt'){
  const item=libraryResource(form.dataset.resource);
  const values=[...form.querySelectorAll('textarea:not([readonly])')].map(node=>node.value);
  form.elements.result.value=filledPrompt(item,values);
  return;
 }
 if(form?.id==='reply-sheet'){refreshReply(form,event.target.name);return;}
 if(form?.id==='personal-project-form'&&['category','templateId','channel'].includes(event.target.name))syncOrderPicker(form,event.target.name!=='channel');
 if(form?.id==='round-start-form')syncStage(form);
 rememberForm(form);
});
document.addEventListener('input',event=>{if(event.target.id==='review-comment'){const aid=event.target.closest('.night-review-detail')?.querySelector('[data-review]')?.dataset.review||document.querySelector('[data-review]')?.dataset.review;if(aid)drafts.save('review-comment',{aid},{comment:event.target.value});}});
window.addEventListener('beforeunload',event=>{if(drafts.size||cloudUploading||cloudSaving||localSaving){event.preventDefault();event.returnValue='';}});
function close({restoreFocus:shouldRestore=true}={}){if(cloudUploading||cloudSaving||localSaving){toast('请先取消上传或等待校验完成');return;}if(dialog.open){dialogCloseRestoresFocus=shouldRestore;dialog.close();}}
dialog.addEventListener('cancel',event=>{if(event.target!==dialog)return;if(cloudUploading||cloudSaving||localSaving){event.preventDefault();toast('请先取消上传或等待校验完成');}});
function restoreFocus(){const target=state.opener?.isConnected?state.opener:state.openerSelector?$(state.openerSelector):$('#page-title');target?.focus({preventScroll:true});}
// close event fires after synchronous render, so resolve the original trigger again.
 dialog.addEventListener('close',()=>{if(dialog.open)return;cancelDialogMotion(dialog);dialog.querySelector('#library-prompt,#library-check,#library-plan,.library-proof')?.remove();delete dialog.dataset.surface;if(dialog.classList.contains('workspace-form-drawer'))dialog.classList.remove('workspace-form-drawer','noor-inspector');pendingRestore=null;const shouldRestore=dialogCloseRestoresFocus;dialogCloseRestoresFocus=true;if(shouldRestore)restoreFocus();});
 dialog.addEventListener('click',event=>{if(event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)close();}});
let searchTimer;
function filterArchive(input){
 const form=input.form;
 if(!form.isConnected)return;
 const params=Object.fromEntries([...new FormData(form)].filter(([,v])=>String(v).trim()));
 const selection=document.activeElement===input?[input.selectionStart,input.selectionEnd,input.selectionDirection]:null;
 navigation.navigate(url('library',params),{replace:true,keepPosition:true});
 // Replacing the results also replaces the input. Restore a mid-string caret
 // before the next keystroke, including after an IME composition commits.
 const next=detailPage.querySelector('#archive-search');
 if(next&&selection&&input.value===next.value){
  next.focus({preventScroll:true});
  next.setSelectionRange(...selection);
 }
}
detailPage.addEventListener('compositionstart',event=>{
 if(event.target.id==='archive-search')clearTimeout(searchTimer);
});
detailPage.addEventListener('compositionend',event=>{
 if(event.target.id!=='archive-search')return;
 clearTimeout(searchTimer);
 searchTimer=setTimeout(()=>filterArchive(event.target),150);
});
detailPage.addEventListener('input',event=>{
 const input=event.target;
 if(input.id!=='archive-search')return;
 clearTimeout(searchTimer);
 input.form.querySelector('.archive-clear').hidden=!input.value;
 if(!event.isComposing)searchTimer=setTimeout(()=>filterArchive(input),150);
});
// Keep the search expanded until a pressed shelf or clear button receives
// its click. WebKit can otherwise hide or move the button on mousedown.
detailPage.addEventListener('mousedown',event=>{
 if(event.button===0&&event.target.closest('.archive-tabs :is(button,a),.archive-clear')&&detailPage.querySelector('.library-loop-tools form:focus-within'))event.preventDefault();
});
detailPage.addEventListener('click',event=>{
 if(!event.target.closest('.archive-clear'))return;
 clearTimeout(searchTimer);
 const input=detailPage.querySelector('#archive-search');
 input.value='';input.focus();filterArchive(input);
});
let workflowRedraw=false;
// The open reader can consume fresh data without dismantling the card stack.
// Rebuild the surrounding chapters once the close and its wheel tail finish.
function flushSettingsRedraw(){
 if(!settingsRedraw)return;
 settingsRedraw=false;
 // Let the final curtain position paint before hydrating the restored view.
 requestAnimationFrame(render);
}
document.addEventListener('noor:settings-opened',flushSettingsRedraw);
document.addEventListener('noor:settings-closed',flushSettingsRedraw);
document.addEventListener('noor:workflow-render-ready',()=>{if(workflowRedraw)render();});
document.addEventListener('noor:workflow-case-dismiss',()=>{
 const entry=history.state?.noorPage;
 if(entry?.href===location.hash&&entry.parent?.href==='#/workflows')navigation.back();
 else navigation.navigate('#/workflows',{replace:true,keepPosition:true});
});
document.addEventListener('noor:workflow-stage-ready',()=>{if(state.hasLoaded)inspector.sync();});
const inspector=mountDetailInspector({dialog,render:route=>state.scope!=='local'&&detailPresentation(route)==='case'
 ?renderWorkflowCase(state.data,route.q.get('project'),route.q.get('round')):renderPage(state.data,route.path,route.q,state.mode),
 show,close,navigate:href=>navigation.navigate(href),returnToParent:()=>navigation.back()});
const navigation=mountDetailNavigation({onNavigate:change=>{close();navigatePage(change);}});
function artifactCardPosition(control){
 if(control?.matches('.delivery-project-toggle'))
  return {chapter:'artifacts',top:control.getBoundingClientRect().top,control:control.id};
}
if(stream){
 convertInternalAnchors(document);
 document.addEventListener('click',event=>{
  const b=event.target.closest('[data-noor-route]');
  if(!b||event.defaultPrevented||!plainRouteClick(event,b))return;
  event.preventDefault();
  const href=b.dataset.noorRoute;
  if(inspector.open(href,b))return;
  navigation.navigate(href,{chapterReturn:artifactCardPosition(b),trigger:b});
 });
}
async function mutate(change){
 if(state.scope!=='local'||state.loading||state.error||!localSnapshot||localSaving)throw Error('请先读取有效的本地工作区。');
 const data=structuredClone(state.data);change(data);localSaving=true;
 try{const result=await localProjects.saveData({expectedRaw:localSnapshot.raw,data});localSnapshot=result;state.data=result.data;state.lastReadAt=new Date().toISOString();await render();}
 finally{localSaving=false;}
}

function localProjectDialog(projectId){
 if(state.scope!=='local'||state.loading||state.error||!localSnapshot)return toast('请先刷新本地项目记录。');
 const project=state.data.projects.find(p=>p.id===projectId);if(!project)return toast('未找到本地项目，请刷新记录。');
 const draftKey=project.id,savedDraft=drafts.read('local-project-form',{project:draftKey});
 if(!savedDraft||!localDraftBases.has(draftKey))localDraftBases.set(draftKey,localSnapshot.raw);
 show('编辑本地项目',localProjectForm(project));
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
 if(!form.dataset.project)return;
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
 document.querySelectorAll('[data-workspace-menu]').forEach(node=>node.remove());
 const menu=document.querySelector('.stream-menu-scroll')||document.querySelector('.sidebar-bottom');

 const showcaseCloud=sharedCloud
  ?'<p class="workspace-source">当前 · 共享云端记录</p>'
  :showcaseOwnerAccess&&!ownerCloud.authenticated?'<a href="/api/noor/auth/github/start">登录后使用云端</a>':isMacWorkspace?'':'<p class="workspace-source">当前 · 云端记录</p>';
 const localButton=isMacWorkspace?'<p class="workspace-source">当前 · 这台 Mac 的本地记录</p>':'';
 if(menu&&!menu.querySelector('[data-workspace-menu]'))menu.insertAdjacentHTML('beforeend',`<div data-workspace-menu class="local-sidebar"><span>工作区</span>${showcaseCloud}${localButton}${state.scope==='local'?'<button type="button" data-action="local-project-backup">导出备份</button><button type="button" data-action="local-project-import">导入备份</button><button type="button" data-action="local-project-refresh">刷新记录</button>':''}</div>`);
 if(state.scope==='local')document.querySelectorAll('[data-action="reclaim-uploads"]').forEach(node=>node.remove());
 const intro=document.querySelector('#chapter-projects .stream-chapter-body');
 if(state.scope==='local'&&intro&&!intro.querySelector('[data-local-tools]'))intro.insertAdjacentHTML('afterbegin','<div data-local-tools class="local-page-tools"><span>我的本地项目 · 保存到这台 Mac</span></div>');
}

function disableUnsupportedLocal(root){
 for(const button of root.querySelectorAll('button[data-action]'))if(button.dataset.action?.startsWith('agent-')&&!['agent-info','agent-activity-retry','agent-detail-refresh'].includes(button.dataset.action)){button.disabled=true;button.title='智能体自动执行尚未连接';}
}

// A new background receipt can arrive while the user is dragging or while
// iOS is coasting. Replace the data view after that gesture has settled.
async function waitForAuditScroll(){
 const rail=document.querySelector('#chapter-activity .timeline-carousel');
 if(!rail)return;
 let previous=rail.scrollLeft,previousY=window.scrollY;
 while(rail.isConnected&&!document.hidden&&route().path[0]==='activity'){
  await new Promise(resolve=>setTimeout(resolve,120));
  const position=rail.scrollLeft,y=window.scrollY;
  if(position===previous&&y===previousY&&!rail.matches(':active')&&!rail.closest('.is-grabbing,[data-audit-touching]'))return;
  previous=position;previousY=y;
 }
}

function renderSideFeeds(){
 // The library reader and shelf preview consume neither feed. Replacing them
 // on a late response would discard focus, selections and copy feedback.
 if(document.documentElement.dataset.detailPage==='library'&&route().path[0]==='library')return;
 void render();
}

async function load({feedReady=false}={}){
 if(state.loading)return;state.loading=true;state.error='';
 const earlyResponse=window.noorProjectRead;delete window.noorProjectRead;
 if(!feedReady)render();
 let activityReady=false;
 const entry=route();
 const deferFeeds=sharedCloud&&stream&&!state.hasLoaded&&entry.path.length===1&&['overview','workflows','projects','artifacts','library'].includes(entry.path[0])&&!detailSource(entry)&&!openBookmarkedControl;
 // The overview count can follow the workspace read while media is still loading.
 const overviewQueue=deferFeeds&&entry.path[0]==='overview';
 const sideFeeds=()=>Promise.all([feedReady?undefined:refreshUploadActivity(),overviewQueue?undefined:readTextQueue()]);
 const activity=(deferFeeds?afterFirstScreenIdle().then(sideFeeds):sideFeeds()).then(()=>{activityReady=true;});
 const workspaceSignal=detailSource(route())?AbortSignal.timeout(15000):undefined;
 try{
  if(state.scope==='local'){localSnapshot=await localProjects.read(workspaceSignal);state.data=localSnapshot.data;state.publicReadOnly=false;}
  else{if(!sharedCloud&&!showcaseOwnerAccess)throw Error('此地址未连接云端工作区。');if(showcaseOwnerAccess&&!ownerCloud.authenticated)throw Error('请登录后读取云端工作区。');const loaded=await cloudRequest('state',undefined,{signal:workspaceSignal,earlyResponse});state.data=loaded.data;state.publicReadOnly=loaded.publicReadOnly===true;cloudRevision=loaded.revision;}
  state.mode='normal';state.hasLoaded=true;state.lastReadAt=new Date().toISOString();
 }catch(error){if(error.status===401){drafts.clear();discardPending();state.hasLoaded=false;projectSeed=null;try{if(initialProject)sessionStorage.removeItem(projectEntryKey(initialProject));}catch{}}if(!state.hasLoaded)state.data=projectSeed?.data||blank(state.scope);state.error=(state.scope==='personal'&&!sharedCloud&&!showcaseOwnerAccess&&error.status!==401)?'这个地址没有连接 NOOR 云端后台，请在 business.ethansilas.com 使用。':(error.message||'云端读取未完成；已保存记录保持不变。');}
 finally{
  if(feedReady&&state.hasLoaded&&!state.error){await activity;await waitForAuditScroll();}
  state.loading=false;
  const delayed=queuedProjectNavigation;queuedProjectNavigation=null;
  if(delayed)navigatePage(delayed);else render();
  if(overviewQueue)void readTextQueue().then(()=>{if(!state.loading)renderSideFeeds();});
  if(!activityReady){await activity;renderSideFeeds();}
  if(isMacWorkspace&&state.hasLoaded&&!state.error&&route().q.get('textTasks')==='1'){location.replace(letterUrl());}
 }
}
function navigatePage(change={}){
 if(location.hash==='#/control'){
  openBookmarkedControl=true;replaceProjectLocation('#/overview');
 }else openBookmarkedControl=false;
 if(!controlScreen.hidden){closeControlScreen(false);arrivingFromControl=true;}
 const generation=++navigationGeneration;
 // A successful save must show its result even if a hidden WebKit tab pauses
 // animation frames. Ordinary browsing keeps the existing animated curtain.
 if(change.direction==='local-save'){pageTransition?.cancel();queuedRender=false;void renderView();return;}
 if(projectSeed&&state.loading&&!state.hasLoaded&&change.to!==displayedHref){queuedProjectNavigation=change;return;}
 const from=readRoute(pageTransition?.busy||document.documentElement.dataset.detailPage?displayedHref:change.from||displayedHref),to=route();
 // A Flow drawer does not rebuild or unpin the background reading track.
 if(viewRendered&&state.hasLoaded&&readDisplayMode()==='dynamic'&&from?.path[0]==='workflows'&&to.path[0]==='workflows'&&([from,to].some(r=>['case','inspector'].includes(detailPresentation(r))))&&document.querySelector('[data-workflow-journey]')){
  if(detailPresentation(from)==='case'&&detailPresentation(to)!=='case')document.dispatchEvent(new CustomEvent('noor:workflow-case-leave',{detail:{toList:detailPresentation(to)==='chapter'}}));
  pageTransition?.cancel();queuedRender=false;stream.adoptWorkflowInspectorRoute(to.path,to.q);displayedHref=location.hash||'#/workflows';
  navigation.afterRender({ready:true,fullPage:false,preserveViewport:[from,to].some(r=>detailPresentation(r)==='case')});inspector.sync({fromList:detailPresentation(from)==='chapter'});return;
 }

 let agentReturn=null;
 if(from?.path[0]==='agents'&&to.path[0]==='agents'&&detailPresentation(from)==='page'&&detailPresentation(to)==='chapter'){
  const origin=history.state?.noorPage;
  const mark=origin?.agentList;
  const seat=mark?.seat||agentDetailIdentity(from.q.get('agent'))?.id;
  if(seat)agentReturn={chapter:'agents',target:'[data-agent-entry="'+CSS.escape(seat)+'"]',
   top:mark?.seat&&origin.viewportWidth===window.innerWidth?mark.top:Math.round(window.innerHeight*.18)};
 }
 const leavingCase=detailPresentation(from)==='case';
 const enteringCase=detailPresentation(to)==='case';
 const fileReturn=change.fileReturn;
 const fileChapter=Number.isFinite(fileReturn?.top)?{chapter:fileReturn.chapter,target:fileReturn.anchor,top:fileReturn.top,audit:fileReturn.audit}:null;
 const fileFade=isFileDetailRoute(from)||isFileDetailRoute(to);
 let direction=enteringCase&&!fileFade?null:readingTransition(from,to,change)||(leavingCase?'return':null);
 const editingLibrary=from?.path[0]==='library'&&to.path[0]==='library'&&from.q.get('view')==='files'&&to.q.get('view')==='files'&&!from.q.get('selected')&&!to.q.get('selected');
 if(pageTransition?.busy&&!direction&&!editingLibrary&&!enteringCase)direction=readingTransition(null,to)?'enter':'return';
 if(!pageTransition||!viewRendered||!state.hasLoaded||!direction){
  if(leavingCase)document.dispatchEvent(new Event('noor:workflow-case-leave'));
  pageTransition?.cancel();queuedRender=false;void renderView({chapterReturn:fileChapter||agentReturn||change.chapterReturn,fileReturn});return;
 }
 const sameChapter=from?.path[0]===to.path[0];
 const projects=sameChapter&&to.path[0]==='projects'&&Boolean(from.path[1])!==Boolean(to.path[1]);
 const returning=detailPresentation(to)==='chapter';
 let photo='';
 if(projects){
  const id=to.path[1]||from.path[1];
  const image=returning?detailPage.querySelector('.round-scene img'):document.querySelector('#chapter-projects img[data-bg-project="'+CSS.escape(id)+'"]');
  const url=projectPhotoURL(image);if(url)photo='url('+JSON.stringify(url)+')';
 }
 const chapter=document.getElementById('chapter-'+(returning?from.path[0]:to.path[0]));
 const artwork=chapter?.querySelector('.editorial-film img,[data-chapter-video-media],.study-gallery img')||chapter?.querySelector('img[data-chapter-src]');
 const chapterPhoto=artwork?.poster||artwork?.currentSrc||artwork?.dataset.chapterSrc;
 const background=photo?photo+' center top / cover no-repeat':chapterPhoto?'url('+JSON.stringify(chapterPhoto)+') center / cover no-repeat':null;
 void pageTransition.run({direction,background,fileFade,libraryFade:sameChapter&&to.path[0]==='library',
  commit:()=>{
   if(generation!==navigationGeneration)return false;
   if(leavingCase)document.dispatchEvent(new Event('noor:workflow-case-leave'));
   const entry=history.state?.noorPage;
   const sameWidth=entry?.viewportWidth===window.innerWidth;
   if(projects&&returning)stream.restoreProjectList({...entry?.projectList,id:from.path[1],top:sameWidth?entry.projectList?.top:0,photo});
   const chapter=to.path[0];
   const mark=chapter==='agents'?entry?.agentList:entry?.libraryList;
   const chapterReturn=fileChapter||agentReturn||(returning&&sameChapter&&['agents','library'].includes(chapter)?{chapter,top:sameWidth?mark?.top||0:0}:null);
   queuedRender=false;
   const parkFrom=sameChapter&&!returning&&detailPresentation(from)==='chapter'&&['projects','library','agents'].includes(chapter)?from.hash:null;
   return renderView({readerChange:true,returningProject:projects&&returning,photo,chapterReturn,parkFrom,fileReturn});
  },
  onError:error=>console.error('Reading page transition failed',error)
 }).then(()=>{if(generation===navigationGeneration&&queuedRender&&!pageTransition.busy){queuedRender=false;void renderView();}});
}
function render(){
 // Reads/preferences may finish while the curtain is covering the old page.
 // Commit the freshest state once covered; do not expose a mid-transition render.
 if(pageTransition?.busy){queuedRender=true;return Promise.resolve(false);}
 if(document.querySelector('#chapter-settings:is([data-settings-phase=opening],[data-settings-phase=closing])')){
  settingsRedraw=true;return Promise.resolve(false);
 }
 settingsRedraw=false;
 if(route().path[0]==='workflows'&&document.querySelector('#chapter-workflows[data-workflow-render-held]')){
  workflowRedraw=true;
  if(document.querySelector('#workflow-case-dialog[open][data-phase=open]'))inspector.sync();
  return Promise.resolve(false);
 }
 workflowRedraw=false;return renderView();
}
function updateControlScreen(){
 if(['opening','closing'].includes(controlScreen.dataset.controlPhase)){controlDataChanged=true;return;}
 const active=controlScreen.contains(document.activeElement)?document.activeElement:null;
 const key=active&&['data-cc-agent','data-cc-agent-back','data-cc-tab','data-action','data-noor-route','href','data-noor-connect','data-text-task'].find(attr=>active.hasAttribute(attr));
 controlScreen.innerHTML=internalActionMarkup(managerDeskMarkup(withUploadActivity(state.data,uploadActivity),{
  textQueue,uploadActivity,agentReads,sharedCloud,canWrite:!writeLocked(),local:isMacWorkspace,sourceLabel:isMacWorkspace?'本机工作区':'云端工作区',
  lastReadAt:state.lastReadAt,error:state.error,hasLoaded:state.hasLoaded,loading:state.loading
 }));
 mountManagerDesk(controlScreen);
 applyWriteLock();
 if(active){
  const target=key&&[...controlScreen.querySelectorAll('a,button:not(:disabled)')].find(el=>el.getAttribute(key)===active.getAttribute(key));
  (target||controlScreen).focus({preventScroll:true});
 }
}
function openControlScreen(trigger){
 const opening=$('#chapter-overview .narrative-opening');
 if(!opening)return;
 if(!controlScreen.hidden&&controlScreen.dataset.controlPhase!=='closing'){closeControlScreen();return;}
 if(controlScreen.hidden){
  controlReturn={top:window.scrollY,left:window.scrollX,trigger};
  opening.after(controlScreen);
  controlScreen.hidden=false;
  updateControlScreen();
 }
 trigger.setAttribute('aria-expanded','true');
 controlScreen.inert=false;
 controlMotion.run(true,{home:controlReturn,onFinish:()=>{
  if(controlDataChanged)requestAnimationFrame(()=>{if(!controlScreen.hidden&&controlScreen.dataset.controlPhase==='open')updateControlScreen();});
 }});
 controlScreen.focus({preventScroll:true});
}
function closeControlScreen(restore=true){
 if(controlScreen.hidden||restore&&controlScreen.dataset.controlPhase==='closing')return;
 const position=controlReturn;
 const trigger=$('[data-action="open-control"]');
 trigger?.setAttribute('aria-expanded','false');
 controlScreen.inert=true;
 if(restore)(position?.trigger?.isConnected?position.trigger:trigger)?.focus({preventScroll:true});
 controlMotion.run(false,{home:restore?position:null,immediate:!restore,onFinish:()=>{
  controlScreen.hidden=true;
  controlScreen.inert=false;
  controlScreen.replaceChildren();
  controlReturn=null;
  const redraw=controlDataChanged;
  controlDataChanged=false;
  if(restore&&position)window.scrollTo({top:position.top,left:position.left,behavior:'instant'});
  if(redraw&&restore){
   const href=location.hash;
   requestAnimationFrame(()=>{
    if(!controlScreen.hidden||location.hash!==href)return;
    const atOrigin=position&&window.scrollY===position.top&&window.scrollX===position.left;
    render();
    if(atOrigin)window.scrollTo({top:position.top,left:position.left,behavior:'instant'});
   });
  }
 }});
}
document.addEventListener('keydown',event=>{
 if(event.key==='Escape'&&!dialog.open&&!controlScreen.hidden&&controlScreen.contains(document.activeElement)){
  event.preventDefault();closeControlScreen();
 }
});
function renderView({readerChange=false,returningProject=false,photo,chapterReturn,parkFrom,fileReturn}={}){
 const letter=legacyApprovalLetter(location.hash);
 if(letter){location.replace(letter);return Promise.resolve(true);}
 const initialPending=readDisplayMode()==='dynamic'&&document.documentElement.hasAttribute('data-project-entry');
 if(initialPending&&!state.hasLoaded&&!state.error&&!projectSeed)return Promise.resolve(false);
 if(queuedProjectNavigation&&state.loading&&!state.hasLoaded)return Promise.resolve(false);
 if(!controlScreen.hidden&&route().path[0]==='overview'){
  controlDataChanged=true;
  updateControlScreen();
  return Promise.resolve(true);
 }
 if(!chapterReturn&&location.hash===displayedHref)
  chapterReturn=artifactCardPosition(document.activeElement);
 cleanupLibraryLoop();cleanupLibraryLoop=()=>{};
 const wasDetail=!!document.documentElement.dataset.detailPage;
 const fromControl=arrivingFromControl;arrivingFromControl=false;
 if(!wasDetail){
  parkedList=parkFrom&&stream?.canResumeList()?parkFrom:null;
  if(!parkedList)captureStream();
 }
 if(state.scope==='local'&&state.hasLoaded){const safe=localProjectRoute(state.data,route());if(safe.hash!==(location.hash||'#/overview')){resetProjectSourceContexts(stream);replaceProjectLocation(safe.hash);}}
 cleanupDetailVideos();cleanupDetailVideos=()=>{};
 cleanupRoundScene();cleanupRoundScene=()=>{};
 const {path,q}=route(),section=path[0],isOverview=section==='overview',streaming=readDisplayMode()==='dynamic';
 const fileDetail=isFileDetailRoute({path,q});
 if(!fileDetail&&fileDetailMarkup){cleanupArtifactPreview();cleanupArtifactPreview=()=>{};fileDetailMarkup='';}
 if(section==='activity'||section==='projects'&&path[1]||detailPresentation({path,q})==='case')prepareEnvelope();
 const source=detailSource({path,q});
 syncDetailRead(source);
 const fullPage=fileDetail||Boolean(source?.identity)||(streaming&&detailPresentation({path,q})==='page');
 const pageTheme=applyPageTheme(section);
 document.documentElement.dataset.projectSource=state.scope;
 document.title=document.title.replace(/ — (?:个人工作区|我的本地项目)$/,'')+(state.scope==='local'?' — 我的本地项目':'');
 $('.dialog-eyebrow').textContent=state.scope==='local'?'NOOR / 我的本地项目':'NOOR';

 const boundary=document.querySelector('#workspace>footer>span:last-child');
 if(boundary)boundary.textContent=state.scope==='local'?'这台 Mac 的本地记录':sharedCloud?'共享云端记录':'云端记录';
 themePreviewBar.hidden=!themePreferences.preview;
 if(themePreferences.preview)themePreviewBar.innerHTML='<span>页面风格预览 · 尚未保存</span><button class="outline-button" data-action="theme-return">返回页面风格</button><button class="primary-button" data-action="theme-save">保存</button><button class="outline-button" data-action="theme-cancel">取消</button>';
 const event=source?.eventId&&detailRead?.result?.item;
 const activity=event?{...uploadActivity,items:[event,...uploadActivity.items.filter(row=>row.id!==event.id)]}:uploadActivity;
 const d=withUploadActivity(state.data,activity);
 document.documentElement.dataset.density=state.data.preferences.density;
 document.documentElement.dataset.reducedMotion=String(state.data.preferences.reducedMotion);
 $('.stats').hidden=!isOverview;$('.workspace-grid').hidden=!isOverview;$('#route-view').hidden=isOverview;
 document.querySelectorAll('[data-nav]').forEach(n=>{const yes=n.dataset.nav===section;n.classList.toggle('selected',yes);if(yes)n.setAttribute('aria-current','page');else n.removeAttribute('aria-current');});
 const settings=$('[data-action="settings"]');if(settings){if(section==='settings')settings.setAttribute('aria-current','page');else settings.removeAttribute('aria-current');}
 const c=counts(d);if($('#project-count'))$('#project-count').textContent=c.projects;if($('#approval-count'))$('#approval-count').textContent=c.pending;
 if(isOverview&&!streaming){$('[data-stat=running] .stat-name').textContent='任务登记';$('[data-stat=running] .micro').textContent='TASK RECORDS';const view=overview(d);for(const [id,v] of Object.entries({'stat-running':jobs(d).length,'stat-blocked':c.blocked,'stat-artifacts':c.files,'artifact-heading-count':c.files}))$('#'+id).textContent=v;for(const [id,v] of Object.entries({'project-rows':view.projects,'agent-list':view.agents,'activity-list':view.activity,'artifact-list':view.files}))$('#'+id).innerHTML=v;}
 else if(!streaming&&!fullPage)$('#route-view').innerHTML=state.loading&&!state.hasLoaded?`<div class="page-heading"><div><h2 id="page-title" tabindex="-1">${e(pageTheme.label)}</h2></div></div>`:renderPage(d,path,q,state.mode);
 if(state.loading&&!state.hasLoaded&&isOverview&&!streaming){$('#project-rows').innerHTML='<tr><td colspan="5">正在读取已保存项目…</td></tr>';for(const id of ['agent-list','activity-list','approval-list','artifact-list'])$('#'+id).replaceChildren();}
 const scopeStatus=$('#workspace-scope-bar p');
 scopeStatus.hidden=!(state.loading&&state.hasLoaded);
 scopeStatus.textContent=scopeStatus.hidden?'':'正在刷新，显示上次读取的记录…';
 if(state.loading&&!state.hasLoaded){document.querySelectorAll('.stat-value,.nav-count,#approval-heading-count,#artifact-heading-count').forEach(x=>x.textContent='—');}
 const banner=$('#data-status');banner.hidden=state.loading||!state.error;
 banner.innerHTML=state.loading?(state.hasLoaded?'正在刷新，显示上次读取的记录…':'正在读取工作区…'):state.error?`${state.hasLoaded?`刷新失败，显示 ${e(readTime(state.lastReadAt))} 读取的记录。修改已暂停。 `:''}${e(state.error)} <button class="outline-button" data-action="retry">重新加载</button>`:'';
 if(!state.hasLoaded&&!state.loading&&state.error)document.querySelectorAll('.stat-value').forEach(x=>x.textContent='—');
 const current=path.join('/');if(current!==lastPath){if(!streaming){window.scrollTo({top:0,behavior:'instant'});$('#page-title')?.focus({preventScroll:true});}lastPath=current;}
 let resumeList=false;
 if(streaming&&!fullPage){
  const root=$('#route-view');
  $('.stats').hidden=true;$('.workspace-grid').hidden=true;root.hidden=false;
  const deskStatus={hasLoaded:state.hasLoaded,local:isMacWorkspace,textQueue};
  const markup=streamMarkup(d,path,q,renderPage,data=>managerDeskSummary(data,deskStatus),{loading:!state.hasLoaded,readFailed:!!state.error,hasIndependentEvent:Boolean(source?.eventId)});
  resumeList=Boolean(parkedList&&parkedList===location.hash&&markup===lastStreamMarkup&&stream.canResumeList());
  if(!resumeList){
   if(parkedList)captureStream();
   stream.updateStreamMarkup(root,markup);
  }
  if(fileReturn?.chapter==='artifacts')restoreFileDisclosures(root.querySelector('[data-delivery-selected]'),fileReturn);
  parkedList=null;lastStreamMarkup=markup;
 }
 detailPage.hidden=!fullPage;$('#route-view').inert=fullPage;
 if(fullPage){
  if(!wasDetail&&!parkedList)stream?.suspendStream();
  document.documentElement.dataset.detailPage=section;$('.stats').hidden=true;$('.workspace-grid').hidden=true;$('#route-view').hidden=true;
  if(fileDetail){
   const file=artifactDetailRecord(d,q);
   const loading=!state.hasLoaded&&!state.error;
   const fallback=file?.project?workflowProjectHref(file.project.id):loading?null:q.get('scope')==='library'?'#/library?view=files':'#/artifacts';
   const markup=artifactDetailMarkup(file,q,{returnHref:navigation.returnHref(fallback),loading,error:!!state.error});
   if(markup!==fileDetailMarkup){
    cleanupArtifactPreview();detailPage.innerHTML=markup;fileDetailMarkup=markup;
    cleanupArtifactPreview=file?mountArtifactPreview(detailPage,file):()=>{};
   }
  }else if(source?.identity){
   drawAgentDetail(detailPage,q);
  }else{
   const unavailable=section==='agents'&&q.get('selected')&&(d.isDemo||!jobs(d).some(j=>j.id===q.get('selected')&&(!q.get('agent')||j.agent===(uploadAgentRole(q.get('agent'))?.identity||q.get('agent')))&&(!q.get('project')||j.projectId===q.get('project'))&&(!q.get('status')||agentJobState(d,j).key===q.get('status'))));
   const cachedProject=section==='projects'&&projectSeed?.id===path[1];
   detailPage.innerHTML=detailPageMarkup({data:d,scope:state.scope,route:{path,q},html:renderPage(d,path,q,state.mode),returnHref:navigation.returnHref(),loading:state.loading&&!state.hasLoaded&&!cachedProject,unavailable,hostedShowcase});
   if(fileReturn?.reader)restoreFileDisclosures(detailPage,fileReturn);
   if(section==='projects')for(const link of detailPage.querySelectorAll('a[href^="/connect/"]')){
    link.setAttribute('href',projectLetterHref(link.getAttribute('href'),path[1],q));
   }
  }
 }else{delete document.documentElement.dataset.detailPage;detailPage.replaceChildren();}
 const projectRound=fullPage&&section==='projects'?detailPage.querySelector('.round-project'):null;
 const sceneImage=projectRound?.querySelector('.round-scene img');
 if(sceneImage){
  const backdrop=photo||'url('+JSON.stringify(projectPhotoURL(sceneImage))+')';
  sceneImage.parentElement.style.backgroundImage=backdrop;
  const scene=sceneImage.getAttribute('src').replace(/^\/assets\/v-[a-f\d]{16}\//,'/assets/');
  const seed=projectSeed?.id===path[1]&&projectSeed.scene===scene&&validProjectPalette(projectSeed.palette)?projectSeed.palette:null;
  const palette=seed||projectScenePalette(scene);
  if(palette)applyRoundPalette(projectRound,palette);
  else cleanupRoundScene=mountRoundScene(projectRound,sceneImage);
  if(palette&&sharedCloud&&state.hasLoaded&&!state.error){
   try{cacheProjectEntry(sessionStorage,path[1],d,scene,palette);}catch{}
  }
 }
 if(initialPending){
  const root=document.documentElement;
  delete root.dataset.projectEntry;
  root.style.removeProperty('--round-scene-rgb');
  root.style.removeProperty('--round-panel-opacity');
 }
 const hasRoundRelated=projectRound||streaming&&section==='workflows';
 if(!fileDetail&&!resumeList&&!hasRoundRelated&&state.scope==='personal'&&['approvals','artifacts','library','workflows'].includes(section)){
  const related=jobs(d).filter(j=>section==='approvals'?j.deliveries.some(x=>x.approvalId===q.get('selected')):section==='artifacts'?j.deliveries.some(x=>x.fileId===q.get('selected')):section==='library'?j.inputs.some(x=>x.materialId===q.get('selected')):j.projectId===q.get('project'));
  const host=fullPage?detailPage.querySelector('.noor-detail-body'):streaming?$('#chapter-'+section+' .stream-chapter-body'):$('#route-view');
  if(related.length)host?.insertAdjacentHTML('beforeend',`<section class="panel page-panel"><h3>关联的智能体任务登记</h3><div class="button-row">${related.map(j=>`<a class="outline-button" href="${e(url('agents',{selected:j.id}))}">${e(j.agent)} · ${e(j.title)} · ${e(agentJobState(d,j).label)}</a>`).join('')}</div><p class="subtle">来源见任务记录：人工登记、合成测试或未经核验的 Agent 自报；不代表后台已连接。</p></section>`);
 }
 mountLocalProjectControls({streaming,fullPage,section});
 if(hostedShowcase)document.querySelectorAll('[data-action="library-open-local"]').forEach(button=>button.remove());
 const reviewId=document.querySelector('[data-review]')?.dataset.review;if(reviewId&&$('#review-comment'))$('#review-comment').value=drafts.read('review-comment',{aid:reviewId})?.comment||'';
 mountDisplayMode(render);
 if(resumeList)stream.resumeList(section,chapterReturn);
 else if(!fullPage)mountStream(render,state.hasLoaded,{fromControl,data:d,chapterReturn});
 else if(section==='agents'&&!source?.identity)cleanupDetailVideos=stream.mountAgentDetailVideo(detailPage);
 if(fullPage&&section==='library')cleanupLibraryLoop=mountLibraryLoop(detailPage,d,q);
 const restored=navigation.afterRender({ready:state.hasLoaded||!!state.error||Boolean(projectSeed&&fullPage&&projectSeed.id===path[1]),fullPage,preserveViewport:returningProject||detailPresentation({path,q})==='case',chapterAnchored:Boolean(fileReturn&&chapterReturn||chapterReturn?.chapter==='agents'&&chapterReturn.target),immediate:readerChange||initialPending});
 if(streaming&&!fullPage){
  const opening=$('#chapter-overview .narrative-opening');
  if(opening&&opening.nextElementSibling!==controlScreen)opening.after(controlScreen);
  if(!controlScreen.hidden){
   $('[data-action="open-control"]')?.setAttribute('aria-expanded','true');
   updateControlScreen();
  }
 }
 if(openBookmarkedControl&&isOverview&&streaming&&(state.hasLoaded||state.error)){
  openBookmarkedControl=false;
  Promise.resolve(restored).then(()=>{
   const trigger=$('[data-action="open-control"]');
   if(trigger&&controlScreen.hidden&&route().path[0]==='overview')openControlScreen(trigger);
  });
 }
 if(state.hasLoaded)inspector.sync();
 if(state.scope==='local')disableUnsupportedLocal(dialog);
 applyWriteLock();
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
function versionDialog(fileId){const f=state.data.files.find(f=>f.id===fileId),v=fileVersion(state.data,fileId);if(!f)return;show('创建文字材料新版本',`<form id="new-version-form" data-file="${e(fileId)}"><p>${e(f.name)} · 当前 ${e(v.label)}</p><label>新版本内容<textarea name="content" rows="9" required maxlength="30000">${e(v.content)}</textarea></label><label>本次修改说明<textarea name="summary" rows="2" required maxlength="1000"></textarea></label><p class="notice">历史版本保持只读。</p>${formActions('保存新版本')}</form>`);}

function personalProjectDialog(pid){if(state.scope==='local')return localProjectDialog(pid);const p=state.data.projects.find(p=>p.id===pid);if(!p)return toast('未找到项目');const record=projectRounds(state.data,p.id);show('编辑项目',personalProjectForm(p,{locked:!!record,record}),document.activeElement,{formDrawer:!!stream});}
function personalTaskDialog(pid,tid){const t=state.data.tasks.find(t=>t.id===tid);show(t?'编辑任务':'新增任务',taskForm(pid,t));}
function textTaskDialog(tid,projectId=''){
 const tasks=state.data.tasks.filter(t=>!projectId||t.projectId===projectId),task=tasks.find(t=>t.id===tid),file=task?textFileForTask(state.data,task.id):null;
 const projects=state.data.projects.filter(p=>(!projectId||p.id===projectId)&&(p.lifecycle==='active'||p.id===task?.projectId));
 const content=file?.versions.find(v=>v.id===file.currentVersionId)?.content||'';
 show('文字交接',`<section class="local-text-tasks"><nav aria-label="已保存文字任务"><button type="button" data-text-task="" data-project="${e(projectId)}">＋ 新建文字任务</button>${tasks.map(t=>`<button type="button" data-text-task="${e(t.id)}" data-project="${e(projectId)}" ${t.id===task?.id?'aria-current="true"':''}><strong>${e(t.title)}</strong><small>${e(state.data.projects.find(p=>p.id===t.projectId)?.name)} · ${t.status==='done'?'已完成':'待处理'}</small></button>`).join('')}</nav>${projects.length?`<form id="local-text-task-form" data-context-project="${e(projectId)}" ${task?`data-task="${e(task.id)}"`:''}><label>所属项目<select name="projectId" ${task?'disabled':''}>${projects.map(p=>`<option value="${e(p.id)}" ${p.id===task?.projectId?'selected':''}>${e(p.name)}</option>`).join('')}</select></label><label>任务名称<input name="title" required maxlength="200" value="${e(task?.title||'')}"></label><label>正文<textarea name="content" required rows="9" maxlength="30000">${e(content)}</textarea></label><div class="text-task-meta"><label>负责人<input name="owner" maxlength="80" value="${e(task?.owner||'本人')}"></label><label>状态<select name="status"><option value="todo" ${task?.status!=='done'?'selected':''}>待处理</option><option value="done" ${task?.status==='done'?'selected':''}>已完成</option></select></label></div><p class="subtle">正文同步到项目产物并保留版本；任务由你记录和完成。</p>${formActions('保存文字任务','关闭')}</form>`:'<p>暂无项目，项目同步后可添加关联的文字任务。</p>'}</section>`);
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
 show(m?'创建来源文字新版本':'添加文字资料',`<form id="${m?'source-version-form':'source-form'}" ${m?`data-material="${e(mid)}"`:''}>${m?`<p>${e(m.name)} · 当前 ${e(v.label)}</p>`:`<label>资料名称<input name="name" required maxlength="160" placeholder="需求.md"></label><label>资料来源<input name="source" required maxlength="200" value="本人整理"></label>`}<label>文字正文<textarea name="content" rows="8" required maxlength="30000">${e(v?.content||'')}</textarea></label>${m?'<label>修改说明<textarea name="summary" rows="2" required maxlength="1000"></textarea></label>':''}<p class="notice">保存到当前工作区，不发送给 AI。新来源版本不会自动替换项目引用。</p>${formActions(m?'保存来源新版本':'保存文字资料')}</form>`);
}
function materialDialog(mid,vid){
 const m=state.data.workspace?.materials.find(m=>m.id===mid),v=materialVersion(state.data,mid,vid);if(!m||!v)return toast('未找到输入材料版本');
 show('引用输入材料',`<form id="material-link-form" data-material="${e(mid)}" data-version="${e(vid)}"><p>${e(m.name)} · ${e(v.label)}</p><label>关联项目<select name="project" required>${state.data.projects.filter(p=>p.lifecycle==='active').map(p=>`<option value="${p.id}">${e(p.name)}</option>`).join('')}</select></label><p class="notice">若该项目已引用此材料，将更新其引用版本；其他项目的引用保持不变。不复制、不覆盖来源文件。</p>${formActions('保存项目引用')}</form>`);
}
function handoffDialog(pid,fromCase){
 const run=runForProject(state.data,pid);if(!run?.canHandoff)return toast(run?.reason||'未找到项目');
 show('记录人工交接',`<form id="handoff-form" data-project="${e(pid)}"${fromCase?' data-return-to-case':''}><p>${e(run.project.name)} · ${run.outputs.length} 份产物与 ${run.inputs.length} 份输入的版本快照</p><label>记录接收方<select name="recipient">${['本人',...AGENTS].map(name=>`<option>${name}</option>`).join('')}</select></label><label>交接说明<textarea name="note" rows="3" required maxlength="2000" placeholder="说明确认的范围与后续注意事项…"></textarea></label><p class="notice">只保存人工交接记录，不发送、不执行，不代表发布或对外交付。</p>${formActions('保存交接记录')}</form>`);
}
function finishHandoff(form){
 const fromCase=form.hasAttribute('data-return-to-case');
 close({restoreFocus:!fromCase});
 if(fromCase)requestAnimationFrame(()=>{
  if(!dialog.open&&route().path[0]==='workflows')inspector.open(url('workflows',{project:form.dataset.project,step:'handoff'}),null,{historyEntry:false,remember:false,animate:false});
 });
}
function blobAction(content,mime,name,download){const u=URL.createObjectURL(new Blob([content],{type:mime}));const link=document.createElement('a');link.href=u;if(download)link.download=name;else{link.target='_blank';link.rel='noopener';}link.click();setTimeout(()=>URL.revokeObjectURL(u),60000);}
async function fileAction(id,vid,download,scope='output',originalName=false){const f=(scope==='library'?state.data.workspace?.materials:state.data.files)?.find(f=>f.id===id),v=scope==='library'?materialVersion(state.data,id,vid):fileVersion(state.data,id,vid);if(!f||!v)return toast('未找到文件版本');if(v.attachment?.fileId){try{const bytes=await downloadFile(v.attachment);blobAction(bytes,v.attachment.mime,v.attachment.name,true);toast('文件校验通过，已发起下载，请确认实际保存。');}catch(error){toast(error.message);}return;}if(v.attachment){if(!download)return toast('本地文件只提供主动下载。');blobAction(decodeBytes(v.attachment.base64),v.attachment.mime,v.attachment.name,true);return;}if(f.type==='text')blobAction(v.content,'text/plain;charset=utf-8',originalName?f.name:f.name.replace(/\.[^.]+$/,`_${v.label}.md`),download);else{const link=document.createElement('a');link.href=v.url;if(download)link.download=f.name.replace(/(\.[^.]+)$/,`_${v.label}$1`);else{link.target='_blank';link.rel='noopener';}link.click();}}

const copyTimers=new WeakMap();
async function copyOrder(button,text){
 if(!text)return;
 try{
  await navigator.clipboard.writeText(text);
  if(!button.isConnected)return;
  const label=button.dataset.copyLabel||button.textContent;
  button.dataset.copyLabel=label;
  button.setAttribute('aria-live','polite');
  button.setAttribute('data-reference-text-motion','off');
  button.dataset.copied='true';
  button.textContent='已复制';
  clearTimeout(copyTimers.get(button));
  copyTimers.set(button,setTimeout(()=>{
   if(button.isConnected&&button.textContent==='已复制')button.textContent=label;
   delete button.dataset.copied;
   copyTimers.delete(button);
  },2000));
 }catch{
  const field=dialog.open&&dialog.querySelector('textarea[name=reply],.order-packet textarea,:is(#library-prompt,#library-check,#library-plan) textarea[name=result]');
  if(field){field.focus();field.select();}
  else{
   show('手动复制',`<div class="order-packet"><textarea readonly rows="14" aria-label="复制内容">${e(text)}</textarea></div>`,button,{formDrawer:true});
   const manual=dialog.querySelector('textarea');manual.focus();manual.select();
  }
 }
}
document.addEventListener('click',async event=>{
 const b=event.target.closest('button');if(!b)return;

 if(b.dataset.ccAgent&&controlScreen.contains(b)&&!isMacWorkspace&&uploadAgentRole(b.dataset.ccAgent)&&!agentReads[b.dataset.ccAgent]){
  await readControlAgent(b.dataset.ccAgent);return;
 }
 if(b.dataset.action==='reload-upload-event'){
  const source=detailSource(route());
  if(source?.eventId){syncDetailRead(source,true);void render();}
  return;
 }
 if(b.dataset.action==='agent-detail-refresh'){
  const source=detailSource(route());
  if(!source?.identity||source.identity.id!==b.dataset.agent||detailRead?.result.state==='loading')return;
  if(isMacWorkspace)await load();
  if(detailSource(route())?.key!==source.key)return;
  syncDetailRead(source,true);
  if(!isMacWorkspace&&!state.loading)void load();
  void render();return;
 }
 if(b.dataset.action==='control-agent-retry'&&controlScreen.contains(b)){await readControlAgent(b.dataset.agent);return;}
 if(b.dataset.action==='open-control'){openControlScreen(b);return;}
 if(b.dataset.action==='close-control'){closeControlScreen();return;}
 if(writeLocked()&&isWriteButton(b))return toast('请先重新加载工作区。');
 if(b.dataset.action?.startsWith('local-project-')){await localProjectAction(b);return;}
 if(b.dataset.action==='new-project'&&(!controlScreen.contains(b)||controlScreen.hidden)||b.dataset.mode==='CREATE')return;
 if(state.scope==='local'&&b.dataset.action==='edit-project'){localProjectDialog(b.dataset.project);return;}

 if(b.hasAttribute('data-noor-connect')){location.assign(letterUrl({projectId:b.dataset.project}));return;}
 if(b.dataset.textTask!==undefined){textTaskDialog(b.dataset.textTask,b.dataset.project||'');return;}
 if(b.dataset.action==='library-open-local'){if(isMacWorkspace)go('projects');return;}
 if(b.dataset.action==='hermes-run'&&state.scope==='local'&&isMacWorkspace){
  const task=state.data.tasks.find(t=>t.id===b.dataset.task),file=task&&textFileForTask(state.data,task.id),saved=file?.versions.find(v=>v.id===file.currentVersionId)?.content,form=b.closest('form');
  if(!task||!saved)return toast('请先保存文字任务。');if(form?.elements.content.value!==saved)return toast('正文有未保存的修改，请先保存再交给 Hermes。');
  if(!confirm('将这项任务已保存的正文发送给 Hermes 当前配置的模型服务处理。请确认内容不含未获授权的客户资料。继续吗？'))return;
  b.disabled=true;try{const response=await fetch('/local-api/hermes',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({taskId:task.id,confirmed:true})});const value=await response.json();if(!response.ok)throw Error(value.error||'无法启动');void refreshHermes(task.id);}catch(error){b.disabled=false;toast(error.message);}return;
 }
 if(state.scope==='local'&&b.dataset.action?.startsWith('agent-')&&!['agent-info','agent-activity-retry','agent-detail-refresh'].includes(b.dataset.action)){toast('智能体自动执行尚未连接。');return;}
 if(b.dataset.action==='connection-info'){location.assign(letterUrl());return;}
 const action=b.dataset.action;
 if(action==='reply-sheet'){
  const project=state.data.projects.find(item=>item.id===b.dataset.project);
  const number=Number(b.dataset.round);
  const round=project&&projectRounds(state.data,project.id)?.rounds[number-1];
  show('企微草稿',replySheet(project,orderTemplate(b.dataset.template),appointment(project||{},round,number),businessCategories.find(([id])=>id===b.dataset.category)?.[1]),b,{formDrawer:true});return;
 }
 if(action==='copy-reply'){
  const form=b.closest('form');refreshReply(form,'reply');
  if(!b.disabled)await copyOrder(b,form.elements.reply.value.trim());
  return;
 }
 if(action==='view-example'){
  const item=libraryResource(b.dataset.resource),body=exampleViewer(item);
  if(body){show(exampleName(item),body,b);mountExample(dialog,item);}
  return;
 }
 if(action==='fill-slide-plan'&&b.dataset.resource==='sop-ppt'){
  show('PPT 逐页单',slidePlanForm(),b,{formDrawer:true});
  mountSlidePlan(dialog.querySelector('#library-plan'),copyOrder,blobAction);
  return;
 }
 if(action==='fill-inspection'){
  const item=libraryResource(b.dataset.resource);
  if(item&&hasChecks(item.id)){
   show(item.name,checkForm(item),b,{formDrawer:true});
   mountCheck(dialog.querySelector('#library-check'));
  }
  return;
 }
 if(b.form?.id==='library-check'&&['copy-inspection','download-inspection'].includes(action)){
  refreshCheck(b.form);
  const record=b.form.elements.result.value;
  if(action==='copy-inspection')await copyOrder(b,record);
  else blobAction(record,'text/plain;charset=utf-8','验收记录.txt',true);
  return;
 }
 if(['copy-resource','fill-prompt','copy-prompt'].includes(action)){
  const item=libraryResource(b.dataset.resource);
  if(!item)return;
  if(action==='copy-resource')await copyOrder(b,item.body);
  else if(action==='copy-prompt')await copyOrder(b,b.form.elements.result.value);
  else if(item.shelf==='prompt')show(item.name,promptForm(item),b,{formDrawer:true});
  return;
 }
 if(action==='copy-packet'){await copyOrder(b,b.closest('.order-packet').querySelector('textarea').value);return;}
 if(['use-template','save-template','copy-template','intake-packet'].includes(action)){
  const template=orderTemplate(b.dataset.template);
  if(!template)return;
  if(action==='copy-template'){await copyOrder(b,template.content);return;}
  if(action==='intake-packet'){
   show('接单信息',packetSheet(intakePacket(template),false,{},true),b,{formDrawer:true});
   dialog.querySelector('[data-packet-channel]').addEventListener('change',event=>{
    dialog.querySelector('.order-packet textarea').value=intakePacket(template,event.target.value);
   });return;
  }
  if(publicOwnerAction(b)){showOwnerAccess();return;}
  if(action==='use-template')show('新建项目',personalProjectForm(null,{template}),b,{formDrawer:true});
  if(action==='save-template')show('另存母版',templateCopyForm(template),b,{formDrawer:true});
  return;
 }
 if(['round-start','round-final','round-revise','round-transfer','round-restart','round-advance','round-packet'].includes(action)&&state.scope==='personal'){
  if(!sharedCloud){
   await readOwnerCloud();
   if(!ownerCloud.authenticated){showOwnerAccess();return;}
  }
  if(writeLocked())return;
  const projectId=b.dataset.project,project=state.data.projects.find(item=>item.id===projectId);
  if(!project)return;
  const round=Number(b.dataset.round),record=projectRounds(state.data,projectId);
  const drawer=(title,content)=>show(title,content,b,{formDrawer:true});
  if(action==='round-start'){
   drawer('发起 Round 01',roundStartForm(project));
  }else if(action==='round-packet'){
   const packet=orderPacket(state.data,project,record,round);
   if(!packet)return toast('此轮暂无待交任务');
   const local=record.rounds[round-1].plan.host==='mac';
   const choices=local?{}:rolePackets(state.data,project,record,round);
   drawer(local?'本机接手单':'派单与核对',packetSheet(packet,local,choices));
   const sheet=dialog.querySelector('.order-packet');
   sheet.querySelector('[data-packet-target]')?.addEventListener('change',event=>{
    const role=event.target.value;
    sheet.querySelector('textarea').value=role==='business'?packet:choices[role];
    sheet.querySelector('a[download]').hidden=role!=='business';
    const copy=sheet.querySelector('[data-action="copy-packet"]');
    copy.textContent='复制给 '+role;delete copy.dataset.copyLabel;
   });
  }else if(action==='round-restart'){
   drawer('重开一轮',restartForm(projectId,record.rounds[round-1],round,project));
  }else if(action==='round-transfer'){
   drawer('转到本机',transferForm(projectId,round));
  }else if(action==='round-advance'||action==='round-revise'){
   drawer(roundName(round)+(action==='round-advance'?' · 样稿确认':' · 退改'),decisionForm(project,round,action==='round-advance'?'advanced':'returned',[],record.rounds[round-1].plan?.stage));
  }else if(project.order?.channel==='qwj'){
   const choices=isPaperProject(project)?paperFinalChoices(state.data,project,record,round).filter(c=>c.fileId!==record.finalFileId):[];
   if(isPaperProject(project)&&!choices.length)return toast('请刷新并选择已提交的论文文件。');
   drawer(roundName(round)+' · 终稿确认',decisionForm(project,round,'confirmed',choices));
  }else if(isPaperProject(project)){
   const choices=paperFinalChoices(state.data,project,record,round).filter(choice=>choice.fileId!==record.finalFileId);
   if(!choices.length)return toast('请刷新并选择已提交的论文文件。');
   if(choices.length>1){
    const label=record.finalFileId?'更换终版':'选定终版';
    show(label,`<form id="paper-final-form" data-project="${e(projectId)}" data-round="${round}"><label>终版文件<select name="fileId" required><option value="">请选择一份论文稿件</option>${choices.map(choice=>`<option value="${e(choice.fileId)}">${e(choice.name+(choice.agent?' · '+agentName(choice.agent):''))}</option>`).join('')}</select></label><p>首次选中这份文件后自动进入降重流程。</p><p class="form-error" role="alert"></p><button type="submit" class="primary-button">${label}</button></form>`,b);
    return;
   }
   if(!confirm('选定「'+choices[0].name+'」为论文终版？首次选中这份文件后自动进入降重流程。'))return;
   b.disabled=true;b.setAttribute('aria-busy','true');toast('正在选定终版…');
   try{await selectPaperFinal(projectId,round,choices[0].fileId,b.hasAttribute('data-artifact-final'));}
   catch(error){toast(error.message);}
   finally{b.disabled=false;b.removeAttribute('aria-busy');}
  }else if(confirm('将此轮选为交付终版？')){
   b.disabled=true;b.setAttribute('aria-busy','true');toast('正在确认终版…');
   try{
    await cloudMutate('roundDecide',{projectId,round:Number(b.dataset.round),decision:'confirmed'});
    if(!b.hasAttribute('data-artifact-final')){
     if(route().path[0]==='projects')go('projects/'+encodeURIComponent(projectId),{round:b.dataset.round});
     else go('workflows',{project:projectId,round:b.dataset.round});
    }
    toast('已确认终版');
   }
   catch(error){toast(error.message);}
   finally{b.disabled=false;b.removeAttribute('aria-busy');}
  }
  return;
 }
 if(publicOwnerAction(b)){showOwnerAccess();return;}
 if(b.dataset.nav)return go(b.dataset.nav);
 if(b.dataset.mode)return go(b.dataset.mode==='REVIEW'?'approvals':'overview');
 if(b.dataset.stat){if(b.dataset.stat==='running'){const records=jobs(state.data);show('任务登记统计',`<p>共 ${records.length} 项任务登记：人工登记 ${records.filter(j=>j.provenance==='manual').length} 项，自报任务 ${records.filter(j=>j.provenance==='self_report').length} 项，合成测试 ${records.filter(j=>j.provenance==='synthetic').length} 项。</p><p>这是工作区任务登记数量，不是当前执行或在线数量。独立来源状态和公开浏览器自报另行展示，不重复计入任务登记。</p><a class="outline-button" href="#/agents">查看智能体记录</a>`);return;}return go(b.dataset.stat==='blocked'?'projects':b.dataset.stat,b.dataset.stat==='blocked'?{status:'待我审批'}:{});}
 if(b.dataset.action==='artifact-preview'){
  const result=artifactPreview(state.data,b.dataset.file,b.dataset.version,b.dataset.scope,{links:Boolean(b.closest('#workflow-case-dialog,#detail-page .round-project-detail'))});
  if(result)show(result.title,result.html,b);
  else toast('未找到文件版本');
  return;
 }
 if(b.dataset.open||b.dataset.download)return fileAction(b.dataset.open||b.dataset.download,b.dataset.version,!!b.dataset.download,b.dataset.scope,b.hasAttribute('data-artifact-original-name'));
 if(b.dataset.decision){
  if(event.detail>1||(lastDecisionId===b.dataset.review&&Date.now()<decisionBusyUntil))return;
  const reviewRoot=b.closest('.night-review-detail')||document,comment=reviewRoot.querySelector('#review-comment').value,decision=b.dataset.decision,aid=b.dataset.review,reviewFilters=Object.fromEntries((readRoute(history.state?.noorInspector?.href||location.hash)||route()).q);
  if(decision==='returned'&&!comment.trim()){reviewRoot.querySelector('#decision-error').textContent='退回前请填写具体修改意见。';reviewRoot.querySelector('#review-comment').focus();return;}
  state.openerSelector=`[data-review="${aid}"]`;b.disabled=true;
  try{if(state.scope==='personal')await cloudMutate('reviewDecide',{approvalId:aid,decision,comment});else await mutate(d=>decide(d,aid,decision,comment,new Date().toISOString(),uuid('event')));drafts.remove('review-comment',{aid});lastDecisionId=aid;decisionBusyUntil=Date.now()+600;const {next,remaining}=nextPendingApproval(state.data,aid,reviewFilters);if(next){const params={...reviewFilters,selected:next.id,status:'pending'};if(!stream||!inspector.open(url('approvals',params),null,{remember:false,animate:false}))go('approvals',params);toast(`已保存审批结果，已打开下一条（还剩 ${remaining} 条）。`);}else{go('approvals',{...reviewFilters,selected:aid,status:'done'});toast(reviewFilters.project||reviewFilters.q?'当前筛选中的审批已全部处理。':'已保存审批结果；待审批已全部处理。');}}catch(err){b.disabled=false;toast(err.message);}return;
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
  case 'agent-activity-retry':await load();break;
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
  case 'new-project':show('新建项目',personalProjectForm(),b,{formDrawer:true});break;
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
  case 'order-source':show('关联项目资料',orderSourceForm(state.data,b.dataset.project),b,{formDrawer:true});break;
  case 'file-source':fileSourceDialog(b.dataset.material,undefined,b.dataset.shelf,b.dataset.project,b.dataset.category);break;
  case 'import-backup':importDialog();break;
  case 'download-before-restore':await downloadBeforeRestore();break;
  case 'apply-restore':await applyRestore();break;
  case 'source-version':sourceDialog(b.dataset.material);break;
  case 'link-material':materialDialog(b.dataset.material,b.dataset.version);break;
  case 'handoff':handoffDialog(b.dataset.project,Boolean(b.closest('#workflow-case-dialog')));break;
  case 'new-version':versionDialog(b.dataset.file);break;
  case 'export':
   if(state.scope==='local'){blobAction(await localProjects.backup(),'application/json','NOOR-local-workspace.json',true);break;}
   if(state.scope==='personal'){b.disabled=true;try{const backup=await requestStreamBackup(cloudRevision,cloudRequest);streamBackupDownload(backup);toast('完整云端备份已发起下载，请确认实际保存。');}catch(err){toast(err.message);}finally{b.disabled=false;}break;}
   break;
  case 'permission-info':show('权限说明','<p>没有 Agent 执行或设备读取权限。当前只保存你主动填写的业务记录和明确选择上传的资料。</p>');break;
 }
});
document.addEventListener('submit',async event=>{
 const form=event.target;if(!(form instanceof HTMLFormElement))return;event.preventDefault();
 if(['reply-sheet','library-prompt','library-check','library-plan'].includes(form.id))return;
 if(form.dataset.filter==='library'&&detailPage.contains(form)){
  clearTimeout(searchTimer);
  filterArchive(form.elements.q);
  return;
 }
 if(form.dataset.filter){const params=Object.fromEntries([...new FormData(form)].filter(([,v])=>String(v).trim()));go(form.dataset.filter,params);return;}
 if(writeLocked()){const error=form.querySelector('.form-error');if(error)error.textContent='请先重新加载工作区。';return;}
 if(localProjectFormAllowed(state.scope,form.id)){await saveLocalProjectForm(form);return;}

 if(state.scope!=='local'&&state.scope!=='personal'){toast('当前工作区不能保存此表单。');return;}
 const rawValues=Object.fromEntries(new FormData(form));
 const values=form.id==='personal-project-form'?projectValues(form,rawValues,state.data.projects.find(item=>item.id===form.dataset.project)):rawValues;
 const button=form.querySelector('[type="submit"]');if(form.dataset.submitting==='true'||!button)return;form.dataset.submitting='true';button.disabled=true;
 try{
  if(state.scope==='personal'){await cloudForm(form,values);drafts.remove(form.id,form.dataset);return;}
  if(form.id==='local-text-task-form'){let saved;await mutate(d=>saved=saveTextTask(d,{...values,id:form.dataset.task},new Date().toISOString(),uuid('task')));drafts.remove(form.id,form.dataset);textTaskDialog(saved.id,form.dataset.contextProject||'');toast('文字任务已保存，正文与活动记录已同步。');}
  if(form.id==='local-import-form'){const file=form.elements.backup.files[0];if(!file||file.size>30*1024*1024)throw Error('请选择小于 30 MiB 的项目备份。');const result=await localProjects.importProjects({expectedRaw:localSnapshot.raw,text:await file.text()});localSnapshot=result;state.data=result.data;drafts.remove(form.id,form.dataset);close();await render();toast('备份已导入，原有项目保持不变。');}
  if(form.id==='file-source-form'){
   const {content,...attachment}=await readLocalFile(form.querySelector('[name=file]').files[0]);
   let material;
   await mutate(d=>material=saveFileSource(d,{
    ...values,archiveShelf:form.dataset.shelf,archiveCategory:values.archiveCategory||undefined,
    materialId:form.dataset.material,attachment,content,
   },uuid('source-file')));
   close();
   openSavedMaterial(material.id,values,form.dataset.shelf);
   toast('文件已保存到这台 Mac，未上传。');
  }
  if(form.id==='import-backup-form'){const file=form.querySelector('[name=backup]').files[0];if(!file||file.size>MAX_WORKSPACE_BYTES)throw Error('请选择不超过 2 MiB 的 JSON 备份');const result=parseBackup(await file.text());await verifyBackupImages(result.data);if(state.scope!=='personal'||state.error||state.loading)throw Error('请先切换到有效个人工作区');showRestorePreview(result);}
  if(form.id==='personal-project-form'){let p;await mutate(d=>p=form.dataset.project?editPersonalProject(d,form.dataset.project,values,new Date().toISOString(),uuid('event')):createPersonalProject(d,values,new Date().toISOString(),uuid('project')));close();go('projects/'+p.id);toast('项目已保存到这台 Mac。');}
  if(form.id==='personal-task-form'){await mutate(d=>saveTask(d,{...values,projectId:form.dataset.project,id:form.dataset.task},new Date().toISOString(),uuid('task')));close();go('projects/'+form.dataset.project,{tab:'tasks'});toast('任务已保存。');}
  if(form.id==='personal-artifact-form'){let f;await mutate(d=>f=registerTextArtifact(d,values,new Date().toISOString(),uuid('file')));close();go('artifacts',{selected:f.id,project:f.projectId});toast('v1.0 已登记，尚未送审。');}
  if(form.id==='personal-review-form'){let r;await mutate(d=>r=submitVersion(d,{...values,fileId:form.dataset.file,versionId:form.dataset.version},new Date().toISOString(),uuid('review')));close();go('approvals',{selected:r.id,project:r.projectId});toast('已将指定版本加入本地审批队列。');}
  if(form.id==='source-form'){let m;await mutate(d=>m=createSource(d,values,uuid('source')));close();openSavedMaterial(m.id,values);toast('已保存本地文字资料，尚未关联项目。');}
  if(form.id==='source-version-form'){let v;await mutate(d=>v=updateSource(d,form.dataset.material,values.content,values.summary,uuid('source-version')));close();go('library',{selected:form.dataset.material,version:v.id});toast('来源新版本已保存；各项目原有引用版本保持不变。');}
  if(form.id==='material-link-form'){await mutate(d=>linkMaterial(d,{materialId:form.dataset.material,versionId:form.dataset.version,projectId:values.project},new Date().toISOString(),uuid('reference')));close();toast('已保存指定来源版本的项目引用。');}
  if(form.id==='template-form'){await mutate(d=>setTemplate(d,values.project,values.template,new Date().toISOString(),uuid('template')));go('workflows',{project:values.project});toast('已保存流程模板选择，未启动执行。');}
  if(form.id==='handoff-form'){await mutate(d=>recordHandoff(d,form.dataset.project,values.recipient,values.note,new Date().toISOString(),uuid('handoff')));finishHandoff(form);toast('已保存交接记录。');}

  if(form.id==='new-version-form'){let v;await mutate(d=>v=savePersonalVersion(d,form.dataset.file,values.content,values.summary,new Date().toISOString(),uuid('version')));close();go('artifacts',{selected:form.dataset.file,version:v.id});toast('新版本已保存，尚未送审。');}
  drafts.remove(form.id,form.dataset);
 }catch(err){form.dataset.submitting='false';button.disabled=false;const errorNode=form.querySelector('.form-error');if(errorNode){errorNode.textContent=err.message;if(err.status===409&&!form.querySelector('[data-action=refresh-form]')){const refresh=document.createElement('button');refresh.type='button';refresh.className='outline-button';refresh.dataset.action='refresh-form';refresh.textContent='刷新并保留表单';errorNode.after(refresh);}}else toast(err.message);}
});
document.addEventListener('change',async event=>{
 const n=event.target;
 if(n.matches('[data-reading-jump]'))return jumpToSection(n);
 if(n.matches('#file-source-form:not([data-material]) input[type=file]')&&n.files?.length){
  const field=n.form.elements.namedItem('name');
  if(!field.value||field.value===field.dataset.fileName){
   field.value=n.files[0].name.slice(0,160);
   field.dataset.fileName=field.value;
  }
 }
 if(n.matches('[data-local-project-editor]')){const id=n.value;n.value='';if(id)localProjectDialog(id);return;}
 if(n.id==='restore-confirm'){const b=$('[data-action=apply-restore]');if(b)b.disabled=!(pendingRestore?.downloaded&&n.checked);return;}
 if(n.dataset.pageTheme){themePreferences.set(n.dataset.pageTheme,n.value);const status=$('#theme-edit-status');if(status)status.textContent=themeStatus();return;}
 if(n.closest('[data-filter]')&&n.tagName==='SELECT')return n.closest('form').requestSubmit();

 if((n.id==='density'||n.id==='reduced-motion')&&!sharedCloud&&state.scope==='personal'&&state.publicReadOnly){render();showOwnerAccess();return;}
 if(n.id==='density'||n.id==='reduced-motion'){if(state.scope==='personal'){try{await cloudMutate('preferences',n.id==='density'?{density:n.value}:{reducedMotion:n.checked});toast('显示设置已保存到本人云端。');}catch(err){toast(err.message);render();}return;}if(n.id==='density')state.data.preferences.density=n.value;else state.data.preferences.reducedMotion=n.checked;render();toast('显示设置已更新。');return;}
});
// Refresh the audit feed while the chapter is open. Unchanged responses leave
// the moving timeline in place and keep keyboard focus on its current node.
if(sharedCloud||showcaseOwnerAccess)setInterval(async()=>{
 if(document.hidden||route().path[0]!=='activity'||state.loading||cloudSaving||cloudUploading||
    dialog.open||!controlScreen.hidden||!state.hasLoaded||activityRead)return;
 const before=JSON.stringify(uploadActivity);
 await refreshUploadActivity();
 if(before!==JSON.stringify(uploadActivity)&&!document.hidden&&route().path[0]==='activity'&&!dialog.open&&!cloudSaving&&!cloudUploading){
  await load({feedReady:true});
 }
},30000);
// A Bot submission can arrive while the project tab is in the background.
// Never swap the working revision underneath an open form or a pending save.
let checkingRound=false;
async function refreshOpenRound(){
 const current=route(),id=current.path[0]==='projects'?current.path[1]:current.path[0]==='workflows'?current.q.get('project'):null;
 const available=()=>!document.hidden&&state.hasLoaded&&!state.loading&&!state.error&&!dialog.open&&controlScreen.hidden&&
   !cloudSaving&&!cloudUploading&&state.scope==='personal';
 if(!sharedCloud||!id||checkingRound||!available())return;
 const record=projectRounds(state.data,id);
 if(!record||record.finalRound)return;
 const hash=location.hash,revision=cloudRevision;
 checkingRound=true;
 try{
  const loaded=await cloudRequest('state',undefined,{signal:AbortSignal.timeout(10000)});
  if(hash!==location.hash||!available()||revision!==cloudRevision||loaded.revision<=revision)return;
  state.data=loaded.data;cloudRevision=loaded.revision;state.lastReadAt=new Date().toISOString();
  await render();
 }catch{/* The current snapshot and its revision remain intact for manual refresh. */}
 finally{checkingRound=false;}
}
window.addEventListener('focus',refreshOpenRound);
window.matchMedia(compactProjectQuery).addEventListener('change',()=>{
 if(document.querySelector('#detail-page .round-project-detail'))render();
});
document.addEventListener('visibilitychange',refreshOpenRound);
window.addEventListener('pageshow',event=>{
 if(event.persisted&&(sharedCloud||showcaseOwnerAccess))void load();
});
window.addEventListener('storage',event=>{if(state.scope==='local'&&(event.key===LOCAL_PROJECT_KEY||event.key===null)){state.error='另一个标签页已修改或清除了本地记录。当前内容与表单输入仍保留，请刷新并核对后再保存。';if(!dialog.open||!dialog.querySelector('#local-project-form'))render();else{dialog.querySelector('.form-error').textContent=state.error;addLocalRefreshButton(dialog.querySelector('#local-project-form'));}toast(state.error);}if([THEME_STORAGE_KEY,LEGACY_THEME_KEY,null].includes(event.key)){if(themePreferences.dirty){toast('另一标签页更新了页面风格；本页草稿保留，保存前请刷新核对。');return;}themePreferences.load();render();}});
document.addEventListener('error',event=>{const n=event.target;if(n.matches?.('[data-preview-resource],.local-file-image')){n.hidden=true;const msg=n.closest('.file-preview')?.nextElementSibling;if(msg)msg.hidden=false;}},true);
async function readOwnerCloud(){if(!showcaseOwnerAccess)return;try{const response=await fetch('/api/noor/auth/session',{credentials:'same-origin',cache:'no-store'});const body=await response.json();ownerCloud=body?.authenticated===true&&/^[a-f0-9]{64}$/.test(body.csrf||'')?{authenticated:true,csrf:body.csrf}:{authenticated:false,csrf:''};}catch{ownerCloud={authenticated:false,csrf:''};}setCloudWriteCsrf(ownerCloud.csrf);}
export async function startWorkspace(){
 if(showcaseOwnerAccess)await readOwnerCloud();
 load();
}

function fileSourceDialog(mid,jobId,shelf,projectId,category){
 if(!['personal','local'].includes(state.scope))return;
 const local=state.scope==='local',m=mid&&state.data.workspace.materials.find(item=>item.id===mid);
 const target=!m&&!projectId&&!jobId&&['incoming','templates'].includes(shelf)?shelf:'';
 const title=m?'创建来源新版':projectId?'上传项目来件':target==='incoming'?'投递来件':target==='templates'?'上传母版':local?'添加本机文件':'上传文件';
 const submit=local?'保存到本机':projectId?'上传并关联项目':target==='incoming'?'存入来件原档':target==='templates'?'存入标准母版':'保存到云端';
 const warning=local?'':sharedCloud?'文件将保存到共享云端。打开业务站即可查看和下载。':isShowcase?'点击保存时，只上传本次选择的文件到本人云端。匿名访客不能读取这些文件。':'点击保存时，仅上传本次明确选择的文件到当前公开站点，资料和附件可免登录查看。';
 const attributes=Object.entries({shelf:target,project:projectId,job:jobId,material:mid,category:target&&category})
  .filter(([,value])=>value).map(([key,value])=>`data-${key}="${e(value)}"`).join(' ');
 const picker=target?`<label>业务品类<select name="archiveCategory"><option value="">自动识别</option>${businessCategories.map(([key,label])=>`<option value="${key}"${category===key?' selected':''}>${label}</option>`).join('')}</select></label>`:'';
 show(title,`<form id="file-source-form" ${attributes}>
  ${jobId?`<p class="notice">上传后关联任务：${e(jobs(state.data).find(j=>j.id===jobId)?.title)}，并引用到其所属项目。</p>`:''}
  <label>选择文件<input type="file" name="file" required accept="${e(SOURCE_FILE_ACCEPT)}" aria-describedby="file-access-notice"></label>
  <p class="notice" id="file-access-notice">受限附件未经恶意软件扫描。${warning}</p>
  ${local?'':'<p data-upload-progress role="status"></p><button type="button" data-action="cancel-upload" class="outline-button" hidden>取消上传并回收</button>'}
  <label>资料名称<input name="name" required maxlength="160" ${m?'readonly':''} value="${e(m?.name||'')}"></label>
  ${picker}
  <label>资料来源<input name="source" required maxlength="200" ${m?'readonly':''} value="${e(m?.source||'本人提供')}"></label>
  <label>版本说明<textarea name="summary" required maxlength="1000" rows="2">${m?'':'首次文件入库'}</textarea></label>
  <p class="form-error" role="alert"></p>
  <div class="button-row"><button type="button" data-action="close-dialog" class="outline-button">取消</button><button type="submit" class="primary-button">${submit}</button></div>
 </form>`,document.activeElement,{formDrawer:true});
}
function streamBackupDownload(backup){const a=document.createElement('a');a.href=backup.url;a.download=`NOOR-full-v2-r${backup.revision}.noor2`;document.body.append(a);a.click();a.remove();}
function importDialog(){if(state.scope!=='personal'||state.error)return toast('请先进入有效个人工作区');pendingRestore=null;show('导入个人备份 · 先预览',`<form id="import-backup-form"><p data-restore-progress role="status"></p><label>选择完整备份（.noor2 或旧 .json）<input type="file" name="backup" accept=".noor2,.json,application/json,application/octet-stream" required></label><p class="notice">新版分文件备份最多 102 MiB，旧 JSON 最多 32 MiB。先逐文件校验并预览，保存当前完整备份、明确确认后才恢复。不会自动导入本机旧工作区，也不会解析 Office 内容。</p>${formActions('校验并预览')}</form>`);}
const restoreLabels={agentJobs:'智能体任务登记',agentReports:'Agent 自报事件',projects:'项目',tasks:'任务',outputs:'产物',outputVersions:'产物版本',materials:'资料',sourceVersions:'来源版本',embeddedFiles:'内嵌文件',references:'项目引用',approvals:'审批',activities:'活动',handoffs:'交接记录'};
function showRestorePreview(backup){
 const before=backupSummary(state.data),after=backupSummary(backup.data);
 pendingRestore={backup,expectedRevision:cloudRevision,downloaded:false};
 show('云端恢复预览 · 尚未替换',`<p class="notice">将整体替换本人云端工作区；其他设备下次读取会看到此结果。当前记录不合并。此预览尚未上传备份文件或替换记录。请先下载当前完整备份。</p><div class="local-table-scroll"><table class="restore-summary"><thead><tr><th>记录</th><th>当前</th><th>恢复后</th></tr></thead><tbody>${Object.entries(restoreLabels).map(([k,label])=>`<tr><td>${label}</td><td>${before[k]}</td><td>${after[k]}</td></tr>`).join('')}</tbody></table></div><button class="outline-button" data-action="download-before-restore">下载恢复前完整备份</button><p id="restore-download-note" role="status">必须先保存当前备份，再勾选确认。</p><label class="restore-check"><input id="restore-confirm" type="checkbox" disabled>我已保存恢复前备份，并确认替换本人云端工作区</label><p id="restore-error" class="form-error" role="alert"></p><div class="button-row"><button class="outline-button" data-action="close-dialog">取消，不修改</button><button class="primary-button" data-action="apply-restore" disabled>确认替换云端工作区</button></div>`);
}
async function downloadBeforeRestore(){const b=$('[data-action=download-before-restore]');if(!pendingRestore||b.disabled)return;b.disabled=true;try{const p=pendingRestore;const backup=await requestStreamBackup(p.expectedRevision,cloudRequest);streamBackupDownload(backup);if(pendingRestore!==p)return;p.downloaded=true;p.receiptId=backup.receiptId;$('#restore-confirm').disabled=false;$('#restore-download-note').textContent='已发起完整备份下载。请确认文件实际保存后勾选下方确认（30 分钟内有效）。';}catch(error){$('#restore-error').textContent=error.message;}finally{b.disabled=false;}}
async function applyRestore(){const b=$('[data-action=apply-restore]');if(!b||b.disabled||cloudSaving)return;b.disabled=true;cloudSaving=true;try{const p=pendingRestore;if(!p)throw Error('恢复预览已过期');p.confirmed=$('#restore-confirm').checked;const current=await cloudRequest('state');if(current.revision!==p.expectedRevision)throw Error('云端记录已在其他会话变化，请重新预览并备份');const result=await restoreCloud(p);state.data=result.data;cloudRevision=result.revision;cloudSaving=false;close();render();toast('本人云端工作区已恢复；本机旧数据未修改。');}catch(error){$('#restore-error').textContent=error.message;b.disabled=false;}finally{cloudSaving=false;}}
async function cloudMutate(action,args){if(state.scope!=='personal')throw Error('请在云端工作区提交操作');if(cloudSaving||state.loading||state.error)throw Error('请等待当前操作完成，或先重新加载云端');cloudSaving=true;try{const result=await cloudCommand(action,args,cloudRevision);state.data=result.data;cloudRevision=result.revision;state.lastReadAt=new Date().toISOString();render();return result.result;}catch(error){if(error.status===401&&!sharedCloud){drafts.clear();discardPending();state.data=blank(state.scope);state.hasLoaded=false;state.lastReadAt=null;state.error='登录已失效，请重新登录后读取记录';if(dialog.open)dialog.close();render();}throw error;}finally{cloudSaving=false;}}
async function selectPaperFinal(projectId,round,fileId,stay){
 const result=await cloudMutate('roundDecide',{projectId,round,fileId,decision:'confirmed'});
 if(!stay){
  if(route().path[0]==='projects')go('projects/'+encodeURIComponent(projectId),{round});
  else go('workflows',{project:projectId,round});
 }
 toast(paperReductionLabels[result.status]);
}
async function cloudForm(form,values){
 if(state.scope!=='personal')throw Error('请在云端工作区提交表单');
 let result;
 switch(form.id){
 case 'round-restart-form':{
  const projectId=form.dataset.project;
  result=await cloudMutate('roundRestart',{projectId,round:Number(form.dataset.round),...values});
  close();
  if(route().path[0]==='projects')go('projects/'+encodeURIComponent(projectId),{round:result.round});
  else go('workflows',{project:projectId,round:result.round});
  return;
 }
 case 'round-transfer-form':
  await cloudMutate('roundTransfer',{projectId:form.dataset.project,round:Number(form.dataset.round),reason:values.reason});
  close();
  if($('#detail-page [data-compact-order]'))window.scrollTo({top:0,behavior:'instant'});
  toast('本机接手 '+roundName(Number(form.dataset.round)));return;
 case 'round-decision-form':{
  const {project:projectId,choice:decision}=form.dataset,round=Number(form.dataset.round);
  const project=state.data.projects.find(p=>p.id===projectId);
  const receipt=decision!=='returned'&&project?.order?.channel==='qwj';
  result=await cloudMutate('roundDecide',{projectId,round,decision,...(receipt?{receipt:true}:{}),...values});
  close();
  if(route().path[0]==='projects')go('projects/'+encodeURIComponent(projectId),{round:result.round});
  else if(route().path[0]!=='artifacts')go('workflows',{project:projectId,round:result.round});
  return;
 }
 case 'round-start-form':await cloudMutate('roundStart',{projectId:form.dataset.project,brief:values.brief,plan:formPlan(form)});close();if(route().path[0]==='projects')go('projects/'+form.dataset.project);else go('workflows',{project:form.dataset.project});return;
 case 'paper-final-form':await selectPaperFinal(form.dataset.project,Number(form.dataset.round),values.fileId,route().path[0]==='artifacts');close();break;
 case 'agent-report-form':{const {reference,...args}=values;const [materialId,versionId]=(reference||'').split('|');result=await cloudMutate('agentReport',{...args,observedAt:new Date(values.observedAt).toISOString(),...(materialId?{materialId,versionId}:{})});close();go('agents',{selected:result.id});break;}
 case 'agent-link-form':result=await cloudMutate('agentLink',{jobId:form.dataset.job,...values});close();go('agents',{selected:result.id});break;
 case 'agent-register-form':result=await cloudMutate('agentRegister',values);close();go('agents',{selected:result.id});break;
 case 'agent-update-form':result=await cloudMutate('agentUpdate',{jobId:form.dataset.job,...values,observedAt:new Date(values.observedAt).toISOString()});close();go('agents',{selected:result.id});break;
 case 'agent-retry-form':result=await cloudMutate('agentRetry',{jobId:form.dataset.job,...values});close();go('agents',{selected:result.id});break;
 case 'agent-attach-form':{const [materialId,versionId]=values.reference.split('|');result=await cloudMutate('agentAttach',{jobId:form.dataset.job,materialId,versionId});close();go('agents',{selected:result.id});break;}
 case 'agent-deliver-form':result=await cloudMutate('agentDeliver',{jobId:form.dataset.job,...values});close();go('agents',{selected:result.id});break;
 case 'personal-project-form':
  if(form.dataset.project)result=await cloudMutate('projectEdit',{projectId:form.dataset.project,values});
  else if(!controlScreen.hidden||orderTemplate(form.dataset.template))result=await cloudMutate('projectCreate',values);
  else throw Error('请从中控台新建项目');
  close();go('projects/'+result.id);return;
 case 'personal-task-form':await cloudMutate('taskSave',{...values,projectId:form.dataset.project,...(form.dataset.task?{id:form.dataset.task}:{})});close();go('projects/'+form.dataset.project,{tab:'tasks'});break;
 case 'personal-artifact-form':result=await cloudMutate('artifactCreate',values);close();go('artifacts',{selected:result.id,project:result.projectId});break;
 case 'personal-review-form':result=await cloudMutate('reviewSubmit',{...values,fileId:form.dataset.file,versionId:form.dataset.version});close();go('approvals',{selected:result.id,project:result.projectId});break;
 case 'new-version-form':result=await cloudMutate('versionCreate',{fileId:form.dataset.file,...values});close();go('artifacts',{selected:form.dataset.file,version:result.id});break;
 case 'source-form':result=await cloudMutate('sourceCreate',values);close();openSavedMaterial(result.id,values);return;
 case 'source-version-form':result=await cloudMutate('sourceVersion',{materialId:form.dataset.material,...values});close();go('library',{selected:form.dataset.material,version:result.id});break;
 case 'file-source-form':{
  const input=form.querySelector('[name=file]'),file=input.files[0];
  if(form.uploadFile!==file){
   if(form.uploadId&&form.uploadMultipart)throw Error('请先取消回收旧上传，再选择其他文件');
   form.uploadMultipart=/\.pdf$/i.test(file?.name||'')||restrictedOffice(file?.name);
   form.uploadFile=file;
   form.uploadId=crypto.randomUUID();
  }
  let uploaded;
  cloudUploading=true;
  form.uploadControl=new AbortController();
  const cancelButton=form.querySelector('[data-action=cancel-upload]');
  cancelButton.hidden=!form.uploadMultipart;
  cancelButton.textContent='取消上传并回收';
  input.disabled=true;
  try{
   uploaded=await uploadFile(file,form.uploadId,{
    concurrency:1,signal:form.uploadControl.signal,
    onProgress:p=>{
     form.querySelector('[data-upload-progress]').textContent=p.stage==='verifying'
      ?'正在核对文件完整性…'
      :`已上传 ${(p.loaded/1048576).toFixed(1)} / ${(p.total/1048576).toFixed(1)} MiB`;
    },
   });
   cancelButton.hidden=true;
  }catch(error){
   if(error.cancelled){form.uploadId=null;form.uploadFile=null;cancelButton.hidden=true;}
   throw error;
  }finally{
   cloudUploading=false;
   form.uploadControl=null;
   input.disabled=false;
  }
  if(!dialog.open||state.scope!=='personal')throw Error('表单已关闭，文件未加入工作区。可重新选择相同文件继续。');
  const {job,project,shelf,material}=form.dataset;
  result=await cloudMutate(job?'agentUpload':'sourceFile',{
   ...(job?{jobId:job}:{}),...(project?{projectId:project}:{}),
   name:values.name,source:values.source,summary:values.summary,
   ...(shelf?{archiveShelf:shelf}:{}),...(values.archiveCategory?{archiveCategory:values.archiveCategory}:{}),
   fileId:uploaded.attachment.fileId,...(material?{materialId:material}:{}),
  });
  close();
  if(project)return;
  if(job)go('agents',{selected:result.id});
  else openSavedMaterial(result.id,values,shelf);
  if(shelf){toast(shelf==='templates'?'已存入标准母版':'已存入来件原档');return;}
  break;
 }
 case 'order-source-form':{
  const [materialId,versionId]=values.source.split('|');
  await cloudMutate('referenceSave',{materialId,versionId,projectId:form.dataset.project});
  close();return;
 }
 case 'material-link-form':await cloudMutate('referenceSave',{materialId:form.dataset.material,versionId:form.dataset.version,projectId:values.project});close();break;
 case 'template-form':await cloudMutate('templateSave',{projectId:values.project,templateId:values.template});go('workflows',{project:values.project});break;
 case 'handoff-form':await cloudMutate('handoffSave',{projectId:form.dataset.project,recipient:values.recipient,note:values.note});finishHandoff(form);break;
 case 'import-backup-form':{const file=form.querySelector('[name=backup]').files[0];if(!file||file.size>MAX_CONTAINER_BYTES)throw Error('请选择不超过 102 MiB 的完整备份');const isManifest=file.name.endsWith('.noor2');if(!isManifest&&file.size>CLOUD_BACKUP_LIMIT)throw Error('旧 JSON 备份仍限制为 32 MiB');const backup=isManifest?await parseManifestFile(file,text=>{form.querySelector('[data-restore-progress]').textContent=text;}):await parseCloudBackup(await file.text());if(dialog.open&&form.isConnected)showRestorePreview(backup);return;}
 default:throw Error('当前表单不属于云端操作');
 }
 toast('已保存；未执行 Agent 或对外发送。');
}
