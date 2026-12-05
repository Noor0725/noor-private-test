import {stageChapterMarkup,refreshChapterAssets} from './chapter-assets.js';
import {mountProjectBackgroundTransform} from './project-background-transform.js';
import {mountActivityTimeline,anchorChapterEntry} from './reference-activity.js';
import {settingsOverlayMarkup,mountReferenceSettings} from './reference-settings.js';
import {mountReferenceTextMotion} from './reference-text-motion.js';
import {mountWorkflowCanvas,workflowReadingStop} from './workflow-canvas.js';
import {mountReferenceAgentMotion} from './reference-agent-motion.js';
import {mountReferenceChapterCover} from './reference-chapter-cover.js';
import {editorialOpening} from './editorial-opening.js';
import {mountSettingsMotion} from './settings-motion.js';
import {mountFlowSurfaces} from './flow-surfaces.js';
import {mountProjectDisclosure} from './project-disclosure.js';
import {internalActionMarkup} from './internal-actions.js';
import {mountRefinements,internalRoute,isInspectorRoute,pressFeedback,highlightArrival} from './chapter-refinements.js';
import {demoHeading,workflowIntroMarkup,mountDemoMotion,demoTicker} from './demo-story.js';
import {mountDynamicScroll} from './dynamic-scroll.js';
import {readDisplayMode,navigateDisplayMode} from './display-mode.js';
import {chapterVideoMarkup,mountChapterVideos} from './chapter-video.js';
import {mountNarrativeMotion} from './narrative-motion.js';
import {nightSceneHeading,mountNightScenes} from './night-scenes.js';
import {mountChapterNavigation} from './chapter-navigation.js';
import {studyVariantFor} from './study-layout.js';
import {PAGE_THEMES,CHAPTER_COUNT} from './page-theme-config.js';
export const chapters=Object.entries(PAGE_THEMES).map(([id,page])=>[id,page.label]);
const chapterCopy={overview:['THE BEGINNING','审批与进展','从此刻的决定，走向下一步。'],projects:['IN PROGRESS','项目与下一步','目标、材料与下一步，在这里汇合。'],artifacts:['THE COLLECTION','文件与版本','每一次完成，都留下一个版本。'],workflows:['THE PROCESS','从输入到人工交接','从一份输入，到一次确认。'],library:['SOURCE BOOK','来源与引用','收藏线索，让下一次创作有迹可循。'],agents:['WORKING TOGETHER','任务与最近提交','一起工作的角色，各自留下的进展。'],activity:['THE RECORD','操作与结果','把工作串成一条可回看的时间线。'],settings:['MAKE IT YOURS','浏览器与工作区偏好','为下一次开始，整理好这里。']};
// Dynamic chapters have their own art direction. Static theme preferences and
// their saved values are deliberately not read or written by this presentation.
const scenes={
 overview:{palette:'pearl',theme:'paradise',caption:'云端乐土',crop:['paradise.png','700 0 1100 216']},
 projects:{palette:'ink',theme:'black',caption:'启示录 · REVELATION',image:'red-sea-source.png'},
 artifacts:{palette:'silver',theme:'next-era',caption:'THE COLLECTION',crop:['freedom.png','940 0 830 216']},
 workflows:{palette:'eclipse',theme:'freedom',caption:'从输入，到交接',crop:['paradise.png','1000 0 800 216']},
 library:{palette:'lilac',theme:'revelation',caption:'启示录 · 线索与书页',crop:['revelation.png','1300 0 500 216']},
 agents:{palette:'wine',theme:'still-light',caption:'I AM GLORIA · G.E.M. 邓紫棋',image:'styles/still-light-hero-original.jpg'},
 activity:{palette:'paper',theme:'revelation',caption:'WORK IN TIME',type:'ledger'},
 settings:{palette:'rose',theme:'rose',caption:'NOOR · TO BE CONTINUED',type:'closing'}
};
export function chapterURL(hash){return location.pathname+location.search+hash;}
const contexts=new Map();let dispose=()=>{},lastRoute='',drafts=[],viewportAnchor=null,settingsReturnHash='#/overview',settingsReturnPosition=null;
let videoRoot=null,stopVideos=()=>{},activityEntryPending=false,libraryEntryPending=false,workflowEntryPending=false,projectReturn=null;
let workflowRoot=null,workflowMarkup=null,workflowClock=null,stopWorkflow=()=>{};
function releaseWorkflow(){
 stopWorkflow();stopWorkflow=()=>{};workflowRoot=null;workflowClock=null;workflowMarkup=null;
}
// Keep the mounted chapter and its measured layout for a round trip to a reader.
let resumeChapter=null;
export function canResumeList(){return Boolean(resumeChapter&&workflowClock);}
export function resumeList(chapter,mark){resumeChapter(chapter,chapter==='projects'?projectReturn:mark);projectReturn=null;}
export function restoreProjectList(mark){projectReturn=mark;}
export function adoptWorkflowInspectorRoute(path,q){
 contexts.set('workflows',{path,q:new URLSearchParams(q)});lastRoute=location.hash;
 window.dispatchEvent(new Event('noor:workflow-inspector-route'));
}
export function resetStreamContexts(){
 dispose();releaseWorkflow();dispose=()=>{};activityEntryPending=false;libraryEntryPending=false;workflowEntryPending=false;contexts.clear();drafts=[];viewportAnchor=null;lastRoute='';settingsReturnHash='#/overview';settingsReturnPosition=null;
}
export function matchesStreamField(saved,chapter,field){return saved.key!=='review-comment'&&chapter.dataset.context===saved.context&&(field.id||field.name)===saved.key&&(field.form?.id||field.form?.dataset.filter)===saved.form;}
export const mountAgentDetailVideo=root=>mountChapterVideos(root);
export function suspendStream(){releaseWorkflow();stopVideos();stopVideos=()=>{};videoRoot=null;}
function projectListEntrance(row){
 return row.closest('.bt-fade-in')?.getAnimations?.().find(animation=>animation.animationName==='bt-fade-up');
}
export function captureStream(){
 const visible=[...document.querySelectorAll('.dynamic-chapter')].map(n=>({id:n.id,top:n.getBoundingClientRect().top,bottom:n.getBoundingClientRect().bottom})).findLast(n=>n.top<=100&&n.bottom>100);
 viewportAnchor=visible?{id:visible.id,top:visible.top}:null;
 if(workflowRoot&&location.hash===lastRoute&&lastRoute==='#/workflows'){
  const stage=workflowRoot.querySelector('.workflow-cases-stage');
  const track=stage?.parentElement.getBoundingClientRect();
  if(track&&track.top<=1&&track.bottom>=stage.clientHeight-1)
   viewportAnchor={id:'chapter-workflows',route:lastRoute,offset:-track.top};
 }
 const readingChapter=lastRoute.split('?')[0].slice(2);
 if(location.hash===lastRoute&&['library','agents'].includes(readingChapter)&&!document.documentElement.dataset.detailPage){
  const id='chapter-'+readingChapter,section=document.getElementById(id),rect=section?.getBoundingClientRect();
  if(rect&&rect.top<window.innerHeight&&rect.bottom>0){
   const agentFanOpen=readingChapter==='agents'&&Boolean(section.querySelector('[data-fan-open=true]'));
   viewportAnchor={id,route:lastRoute,top:rect.top,agentFanOpen};
  }
 }
 const atProjects=location.hash===lastRoute&&lastRoute.split('?')[0]==='#/projects';
 if(atProjects&&document.documentElement.dataset.chapterJump==='true'){
  // A read can settle while the home button is scrolling past Overview.
  // Finish at the chosen chapter when the old scroll clock is disposed.
  viewportAnchor={id:'chapter-projects',top:0};
 }else if(atProjects){
  const home=document.querySelector('#chapter-projects .bt-home');
  const touched=home?.dataset.touchProject;
  const rows=home?.querySelectorAll(home.dataset.activeProject?'.bt-project.is-hovered':'.bt-project')||[];
  for(const row of rows){
   const rect=row.getBoundingClientRect();
   if(rect.bottom<=0||rect.top>=window.innerHeight)continue;
   viewportAnchor={id:'chapter-projects',route:lastRoute,projectId:row.dataset.projectId,active:home.dataset.activeProject,touched,top:rect.top,chapterTop:home.closest('#chapter-projects').getBoundingClientRect().top,entranceTime:projectListEntrance(row)?.currentTime};
   break;
  }
 }
 if(location.hash===lastRoute&&lastRoute.split('?')[0]==='#/activity'){
  for(const selector of ['.activity-timeline','.audit-dossier']){
   const rect=document.querySelector(selector)?.getBoundingClientRect();
   if(rect&&rect.bottom>0&&rect.top<window.innerHeight){
    viewportAnchor={id:'chapter-activity',selector,top:rect.top,route:lastRoute};
    break;
   }
  }
 }
 const filterForm=document.querySelector('[data-audit-controls] form[data-restore-filter]');
 if(filterForm){
  const name=filterForm.dataset.restoreFilter;
  const summary=filterForm.elements.namedItem(name)?.parentElement.querySelector('summary');
  if(summary)viewportAnchor={id:'chapter-activity',filter:name,top:summary.getBoundingClientRect().top};
 }
 drafts=[...document.querySelectorAll('.dynamic-chapter input:not([type=file]),.dynamic-chapter textarea,.dynamic-chapter select')].map(n=>({chapter:n.closest('.dynamic-chapter').dataset.chapter,context:n.closest('.dynamic-chapter').dataset.context,key:n.id||n.name,form:n.form?.id||n.form?.dataset.filter,value:n.value,checked:n.checked})).filter(x=>x.key&&x.key!=='review-comment'&&x.chapter!=='settings');dispose({preserveOpen:location.hash===lastRoute});
}
function artwork(id){
 const video=chapterVideoMarkup(id);if(video)return video;
 const scene=scenes[id];
 if(scene.type==='ledger')return '<div class="stream-time-art"><span>WORK</span><i></i><span>IN TIME.</span></div>';
 if(scene.type==='closing')return '<div class="stream-closing-art"><span>NOOR</span><small>TO BE CONTINUED</small></div>';
 const media=scene.crop?`<svg viewBox="${scene.crop[1]}" preserveAspectRatio="xMidYMid slice" focusable="false"><image href="./assets/styles/${scene.crop[0]}" width="1800" height="1180" /></svg>`:`<img src="./assets/${scene.image}" alt="" loading="lazy" decoding="async">`;
 return `<div class="stream-art-frame">${media}</div><span class="stream-art-caption">${scene.caption}</span>`;
}
function chapterHeading(id,label,i){
 const night=demoHeading(id,i);if(night)return night;
 const [en,headline,description]=chapterCopy[id];
 return `<header class="stream-chapter-heading narrative-chapter-heading"><div class="stream-heading-copy"><p class="stream-kicker"><span>${String(i+1).padStart(2,'0')} / ${CHAPTER_COUNT}</span><span>${en}</span></p><h2 id="stream-title-${id}" tabindex="-1">${label}</h2><p class="stream-headline">${headline}</p><p class="stream-description">${description}</p></div><div class="stream-chapter-art" data-stream-scene="${id}">${artwork(id)}</div><span class="narrative-chapter-word chapter-display-title chapter-hero-title" aria-hidden="true">${({projects:'PROJECTS',approvals:'MY DECISION',artifacts:'COLLECTION',workflows:'STEP BY STEP',library:'SOURCE BOOK',agents:'TOGETHER',activity:'IN TIME',settings:'NOOR'})[id]}</span></header>`;
}
function pendingChapter(failed){
 if(failed)return '<p class="subtle stream-read-failed" role="status" data-stream-loading>这一部分的记录暂时读不到。<button type="button" class="outline-button" data-action="retry">重新加载</button></p>';
 return '<div class="chapter-pending" aria-busy="true" data-stream-loading><div aria-hidden="true"><i></i><i></i><i></i></div></div>';
}
export function streamMarkup(d,path,q,renderPage,getOverview,{loading=false,readFailed=false,hasIndependentEvent=false}={}){
 const active=path[0];contexts.set(active,{path,q:new URLSearchParams(q)});
 const counts=loading?undefined:getOverview(d).c;
 return internalActionMarkup(`<nav class="stream-nav" aria-label="动态章节导航" data-nav-chapter="overview"><button type="button" class="stream-nav-toggle" data-stream-menu aria-expanded="false" aria-controls="stream-menu" aria-label="打开章节目录，当前总览"><span class="stream-nav-current-wrap"><span data-stream-current>总览</span></span><span class="stream-nav-glyph" aria-hidden="true"><i></i><i></i></span></button><div id="stream-menu" data-menu-open="false" aria-hidden="true" inert hidden><div class="stream-menu-clip"><div class="stream-menu-scroll">${chapters.map(([id,label],i)=>`<button type="button" data-stream-jump="${id}" style="--menu-order:${i};--menu-reverse:${chapters.length-i}"><strong>${label}</strong></button>`).join('')}<p class="stream-nav-error" role="status" hidden></p></div></div></div></nav>`+chapters.filter(([id])=>id!=='settings').map(([id,label],i)=>{
 const c=contexts.get(id)||{path:[id],q:new URLSearchParams()},scene=scenes[id];
  const heading=id==='overview'?editorialOpening(counts):chapterHeading(id,label,i);
  const body=`<div class="stream-chapter-body">${id==='overview'?'':loading&&id!=='agents'&&!(id==='activity'&&hasIndependentEvent)?pendingChapter(readFailed):renderPage(id==='agents'&&loading?{...d,agentReadPending:readFailed?'failed':'loading'}:d,c.path,c.q).replaceAll('id="page-title"',`id="chapter-title-${id}"`)}</div>`;
  const content=id==='activity'
   ? `<div class="reference-activity-film" data-stream-scene="activity">${chapterVideoMarkup(id)}</div><div class="activity-workbench">${heading}${body}</div>`
   : heading+body;
  return `<section class="dynamic-chapter ${['projects','artifacts','activity'].includes(id)?'study-target':''} stream-layout-${id} ${id!=='overview'?'demo-chapter':''}" id="chapter-${id}" data-chapter="${id}" ${id==='projects'&&loading?'data-projects-loading="true"':''} data-study-variant="${studyVariantFor(id)}" data-context="${encodeURIComponent(c.path.join('/')+'?'+c.q.toString())}" ${nightSceneHeading(id,i)?'data-night-layout="true"':''} data-chapter-theme="${scene.theme}" data-stream-palette="${scene.palette}" aria-labelledby="stream-title-${id}">
  ${id==='workflows'?workflowIntroMarkup(d.projects)+'<div class="workflow-cases-space" data-workflow-cases><div class="workflow-cases-stage">':''}${content}${id==='workflows'?'</div></div>':''}</section>`;
 }).join('')+settingsOverlayMarkup(renderPage(d,['settings'],contexts.get('settings')?.q||new URLSearchParams()).replaceAll('id="page-title"','id="chapter-title-settings"'),chapterHeading('settings','设置',chapters.length-1)));
}
// Only business bodies and live overview counts change on a read/filter/write.
// The media headings never leave the DOM: decoded frames and native buffers
// survive data refreshes rather than tearing down and re-requesting each clip.
export function updateStreamMarkup(root,markup){
 const template=document.createElement('template');template.innerHTML=markup;
 stageChapterMarkup(template.content);
 const pairs=chapters.map(([id])=>[root.querySelector('#chapter-'+id),template.content.querySelector('#chapter-'+id)]);
 function placeAuditControls(chapter){
  if(!chapter)return;
  const header=chapter.querySelector('.audit-heading-row');
  const restoreFilter=header?.querySelector('form')?.dataset.restoreFilter;
  header?.querySelector('[data-audit-controls]')?.remove();
  const controls=chapter.querySelector('.stream-chapter-body [data-audit-controls]');
  if(controls&&header){header.append(controls);if(restoreFilter)controls.querySelector('input[name="'+CSS.escape(restoreFilter)+'"]')?.parentElement.querySelector('summary').focus({preventScroll:true});}
 }
 function placeArtifactHud(chapter){
  const gallery=chapter?.querySelector('.study-gallery');
  if(!gallery)return;
  gallery.querySelector('[data-artifact-hud]')?.remove();
  const hud=chapter.querySelector('.stream-chapter-body [data-artifact-hud]');
  if(hud)gallery.append(hud);
 }
 // Compare pristine markup. The mounted cards carry focus, GPU textures and
 // fractional scroll progress that an unrelated data response must preserve.
 const nextWorkflow=template.content.querySelector('#chapter-workflows .stream-chapter-body')?.innerHTML;
 if(!root.querySelector('.stream-nav')||pairs.some(([old,next])=>!old||!next)){
  // Carry the pre-rendered opening's elapsed time into the interactive markup.
  const previousType=root.querySelector('.opening-type-loop')?.getAnimations().find(animation=>animation.animationName==='overview-type-loop');
  const opening=template.content.querySelector('[data-narrative-opening]');
  if(opening&&previousType?.currentTime>0)opening.style.setProperty('--overview-elapsed',previousType.currentTime+'ms');
  releaseWorkflow();workflowMarkup=nextWorkflow;stopVideos();stopVideos=()=>{};videoRoot=null;placeAuditControls(template.content.querySelector('#chapter-activity'));placeArtifactHud(template.content.querySelector('#chapter-artifacts'));root.replaceChildren(template.content);refreshChapterAssets(root);return;
 }
 for(const [old,next] of pairs){
  old.dataset.context=next.dataset.context;
  if(old.id==='chapter-projects'){if(next.hasAttribute('data-projects-loading'))old.setAttribute('data-projects-loading','true');else old.removeAttribute('data-projects-loading');}
  const index=old.querySelector('.workflow-project-index'),freshIndex=next.querySelector('.workflow-project-index');
  if(index&&freshIndex)index.replaceChildren(...freshIndex.childNodes);
  const body=old.querySelector('.stream-chapter-body'),fresh=next.querySelector('.stream-chapter-body');
  if(old.id!=='chapter-workflows')body.replaceChildren(...fresh.childNodes);
  else if(workflowRoot!==root||nextWorkflow!==workflowMarkup){
   releaseWorkflow();workflowMarkup=nextWorkflow;body.replaceChildren(...fresh.childNodes);
  }
  if(old.id==='chapter-activity')placeAuditControls(old);
  if(old.id==='chapter-artifacts')placeArtifactHud(old);
  if(old.id==='chapter-agents'){old.querySelector('.reference-agent-workspace')?.remove();const workspace=next.querySelector('.reference-agent-workspace');if(workspace)body.before(workspace);}
  if(old.id==='chapter-overview')for(const count of next.querySelectorAll('[data-opening-count]')){
   const current=old.querySelector(`[data-opening-count="${count.dataset.openingCount}"]`);
   if(current&&current.textContent!==count.textContent)current.textContent=count.textContent;
  }
 }
 refreshChapterAssets(root);
}
export function mountStream(rerender,ready=true,{ticker=demoTicker,mountStory=mountDemoMotion,fromControl=false,data,chapterReturn}={}){
 // Presentation is independent of the business request. Loading affects data
 // labels and context synchronization, never the videos or visual clock.
 if(readDisplayMode()!=='dynamic')return;
 const root=document.querySelector('#route-view'),nav=root?.querySelector('.stream-nav'),toggle=nav?.querySelector('[data-stream-menu]');if(!toggle)return;
 // On a cold atlas visit the preceding chapters grow when the workspace and
 // webfonts arrive. Carry the requested section through those re-renders.
 const libraryEntry=location.hash==='#/library'||location.hash==='#/library?view=categories';
 if(!libraryEntry)libraryEntryPending=false;
 else if(!lastRoute)libraryEntryPending=true;
 const workflowEntry=location.hash==='#/workflows';
 if(!workflowEntry)workflowEntryPending=false;
 else if(!lastRoute||!ready)workflowEntryPending=true;
 const activityEntry=location.hash.split('?')[0]==='#/activity';
 const activitySelected=activityEntry&&new URLSearchParams(location.hash.split('?')[1]).has('selected');
 if(!ready&&activityEntry)activityEntryPending=true;
 const auditReading=activityEntry&&viewportAnchor?.route===location.hash&&!fromControl?viewportAnchor:null;
 const projectReading=!fromControl&&viewportAnchor?.projectId&&viewportAnchor.route===location.hash?viewportAnchor:null;
 const projectRow=projectReading&&root.querySelector('#chapter-projects .bt-project[data-project-id="'+CSS.escape(projectReading.projectId)+'"]');
 const projectEntry=location.hash.split('?')[0]==='#/projects';
 const returning=projectEntry&&projectReturn;
 const agentFanAlreadyOpen=chapterReturn?.chapter==='agents'||viewportAnchor?.agentFanOpen&&viewportAnchor.route===location.hash;
 if(!projectEntry||ready)projectReturn=null;
 const selection=returning||(projectReading?.active?{id:projectReading.active,touch:Boolean(projectReading.touched)}:null);
 const stopSettingsMotion=mountSettingsMotion(root),stopFlowSurfaces=mountFlowSurfaces(document),stopActivityTimeline=mountActivityTimeline(root,data,{restoreReading:Boolean(auditReading),auditReturn:chapterReturn?.audit});
 for(const s of drafts){const chapter=root.querySelector(`[data-chapter="${s.chapter}"]`);for(const n of chapter?.querySelectorAll('input:not([type=file]),textarea,select')||[])if(matchesStreamField(s,chapter,n)){n.value=s.value;if(n.type==='checkbox')n.checked=s.checked;}}
 let settings,navigation,scrollClock,entryAnchor=null,interactionChapter=null,stopRefinements=()=>{},stopProjects=()=>{};
 const restoreSettingsPosition=()=>{if(settingsReturnPosition)window.scrollTo({...settingsReturnPosition,behavior:'instant'});};
 const activityTarget=section=>matchMedia('(min-width: 1024px)').matches?section?.querySelector('.activity-workbench')||section:section;
 settings=mountReferenceSettings(root,{manageScroll:false,beforeClose:restoreSettingsPosition,onClose:()=>{interactionChapter=null;restoreSettingsPosition();settingsReturnPosition=null;if(location.hash.startsWith('#/settings')){history.replaceState(history.state,'',chapterURL(settingsReturnHash));lastRoute=location.hash;const id=location.hash.replace(/^#\//,'').split(/[/?]/)[0];navigation?.setCurrent(id,chapters.find(([key])=>key===id)?.[1]||'');if(typeof document.title==='string')document.title='NOOR · '+(chapters.find(([key])=>key===id)?.[1]||'总览')+(document.title.includes('')?'':'');window.dispatchEvent(new Event('noor:route-context'));}}});
 const jump=(id,focus=false,smooth=false)=>{if(id==='settings'){scrollClock?.cancelMomentum();if(!settings.isOpen&&!settingsReturnPosition)settingsReturnPosition={top:window.scrollY,left:window.scrollX||0};navigation?.close();interactionChapter='settings';navigation?.setCurrent('settings','设置');settings.open({trigger:toggle});return;}if(settings.isOpen)settings.close({notify:false,restoreFocus:false,immediate:true});settingsReturnPosition=null;interactionChapter=null;scrollClock?.cancelMomentum();navigation?.close();const section=document.getElementById('chapter-'+id);if(focus)section?.querySelector(`#stream-title-${id}`)?.focus({preventScroll:true});
  if(id==='projects'&&section){
   const align=()=>{
    if(location.hash.split('?')[0]!=='#/projects'||document.documentElement.dataset.detailPage)return;
    interactionChapter='projects';navigation.setCurrent('projects','项目');
    entryAnchor?.dispose();entryAnchor=anchorChapterEntry(root,section);
    highlightArrival(section);
   };
   if(smooth&&scrollClock)scrollClock.scrollTo(window.scrollY+section.getBoundingClientRect().top,{duration:.9,onComplete:align});
   else align();
   return;
  }
  const target=id==='activity'?activityTarget(section):null;
  const source=section?.dataset.chapterCoverSource;
  const top=target?window.scrollY+target.getBoundingClientRect().top:id==='overview'?0:Math.max(0,source?window.scrollY+(section.nextElementSibling?.getBoundingClientRect().top||0)-section.offsetHeight-Number(section.dataset.chapterCoverGap||0):window.scrollY+(section?.getBoundingClientRect().top||0));
  if(smooth&&scrollClock)scrollClock.scrollTo(top,{duration:.9,onComplete:()=>{
   if(target){entryAnchor?.dispose();entryAnchor=anchorChapterEntry(root,target);}
   highlightArrival(section);
  }});
  else if(id==='overview'||source||target)window.scrollTo({top,behavior:'instant'});
  else section?.scrollIntoView({behavior:'instant',block:'start'});
  navigation?.close();
 };
 navigation=mountChapterNavigation(nav,{jump:id=>{if(id==='settings'&&!location.hash.startsWith('#/settings'))settingsReturnHash=location.hash||'#/overview';const next='#/'+id;if(location.hash!==next){history.pushState(history.state,'',chapterURL(next));lastRoute=location.hash;window.dispatchEvent?.(new Event('noor:route-context'));}jump(id,true,true);},toStatic:()=>navigateDisplayMode('static')});
 const click=e=>{
  if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  const a=e.target.closest('[data-noor-route]'),route=internalRoute(a?.dataset.noorRoute);
  if(route&&!a.matches('.reference-record-trigger')&&!isInspectorRoute(route)&&!route.q.size&&route.path.length===1&&chapters.some(([id])=>id===route.path[0])){
   e.preventDefault();e.stopPropagation();pressFeedback(a);if(route.path[0]==='settings'&&!location.hash.startsWith('#/settings'))settingsReturnHash=location.hash||'#/overview';history.pushState(history.state,'',chapterURL(route.hash));lastRoute=location.hash;window.dispatchEvent?.(new Event('noor:route-context'));jump(route.path[0],true,true);return;
  }
  const b=e.target.closest('button');if(!b)return;
  if(b.hasAttribute('data-settings-content')){const section=root.querySelector('#settings-content');section?.scrollIntoView({behavior:'instant',block:'start'});section?.querySelector('h2')?.focus({preventScroll:true});}
 };
 // The expanded dashboard is part of Overview. During its layout change,
 // the chapter geometry cache can still put Projects at this scroll offset.
 const desk=document.getElementById('control-screen');
 let deskVisible=false;
 const deskObserver=desk?new IntersectionObserver(([entry])=>{deskVisible=entry.isIntersecting;}):null;
 if(desk)deskObserver.observe(desk);
 const readingControl=()=>deskVisible&&!desk.hidden;
 const syncContext=id=>{
  // A changed hash belongs to navigation that has not rendered yet.
  if(root.hidden||settings.isOpen||readingControl()||entryAnchor?.active()||interactionChapter||document.documentElement.dataset.chapterJump==='true'||document.documentElement.dataset.disclosureAnimating==='true'||document.querySelector('dialog[open]')||!ready||location.hash!==lastRoute||!chapters.some(([chapter])=>chapter===id))return;
  const saved=contexts.get(id),query=saved?.q?.toString();
  const next='#/'+(saved?.path||[id]).join('/')+(query?'?'+query:'');
  if(location.hash!==next){history.replaceState(history.state,'',chapterURL(next));lastRoute=location.hash;window.dispatchEvent?.(new Event('noor:route-context'));}
 };
 const context=e=>{
  if(e.type==='pointerdown'){activityEntryPending=false;libraryEntryPending=false;}
  const section=e.target.closest('.dynamic-chapter');
  if(!section)return;
  if(['activity','projects'].includes(interactionChapter)&&section.dataset.chapter!==interactionChapter)interactionChapter=null;
  const touchingProject=e.type==='pointerdown'&&['touch','pen'].includes(e.pointerType)&&e.target.closest('.bt-project');
  if(touchingProject&&document.documentElement.dataset.chapterJump==='true')scrollClock?.cancelMomentum();
  syncContext(section.dataset.chapter);
  if(touchingProject&&location.hash.split('?')[0]==='#/projects'){
   interactionChapter='projects';navigation.setCurrent('projects','项目');
  }
  if(e.target.closest('[data-activity-timeline],[data-audit-controls]')&&location.hash.split('?')[0]==='#/activity')interactionChapter='activity';
 };
 const releaseContext=e=>{if(e.defaultPrevented)return;if(e.type!=='keydown'||['ArrowDown','ArrowUp','PageDown','PageUp','Home','End',' '].includes(e.key)){interactionChapter=null;activityEntryPending=false;libraryEntryPending=false;workflowEntryPending=false;}};
 window.addEventListener('wheel',releaseContext,{passive:true});window.addEventListener('touchmove',releaseContext,{passive:true});window.addEventListener('keydown',releaseContext);
 root.addEventListener('pointerdown',context,true);root.addEventListener('focusin',context,true);root.addEventListener('click',click);
 let current='',disposed=false,motionCleanup=()=>{},nightCleanup=()=>{};
 const startMotion=()=>{if(disposed)return;
  // Restore a deep link before choosing its first visible movie: no hidden
  // overview download when the user opens another chapter directly.
  scrollClock=mountDynamicScroll(root,{ticker});
  // A late workflow canvas callback must preserve archive and audit deep links.
  workflowClock=scrollClock;
  if(workflowRoot!==root){
   workflowRoot=root;
   stopWorkflow=mountWorkflowCanvas(root,()=>{workflowClock?.cancelMomentum();workflowClock?.syncLock();});
  }
  if(root.ownerDocument.getElementById('workflow-case-dialog'))root.ownerDocument.dispatchEvent(new Event('noor:workflow-stage-ready'));
  const stopChapterCover=mountReferenceChapterCover(root,scrollClock);
  if(videoRoot!==root){stopVideos();videoRoot=root;stopVideos=mountChapterVideos(root);}
  else root.dispatchEvent?.(new Event('noor:content-update'));
  stopProjects=mountProjectDisclosure(root,(section,extra,open)=>{const top=window.scrollY+section.getBoundingClientRect().top;if(open){const next=extra.getBoundingClientRect().top;if(next>window.innerHeight-100)scrollClock.scrollTo(window.scrollY+Math.min(80,next-window.innerHeight+160),{duration:.45});}else if(window.scrollY>top+200)scrollClock.scrollTo(top+100,{duration:.5});});
  stopRefinements=mountRefinements(root,{setContext:hash=>{const route=internalRoute(hash);interactionChapter=route.path[0];navigation.setCurrent(interactionChapter,chapters.find(([id])=>id===interactionChapter)?.[1]||'');contexts.set(route.path[0],{path:route.path,q:route.q});}});
  nightCleanup=mountNightScenes(root,scrollClock);const stopNarrative=mountNarrativeMotion(root,id=>{
  if(root.hidden||settings.isOpen||readingControl()||entryAnchor?.active()||interactionChapter||document.documentElement.dataset.chapterJump==='true'||document.documentElement.dataset.disclosureAnimating==='true'||document.querySelector('dialog[open]'))return;
  if(id!==current){current=id;const index=chapters.findIndex(x=>x[0]===id);if(index>=0)navigation.setCurrent(id,chapters[index][1]);}
  syncContext(id);
 },scrollClock);const stopDemo=mountStory(root,scrollClock);const stopText=mountReferenceTextMotion(root),stopAgents=mountReferenceAgentMotion(root,{initiallyOpen:agentFanAlreadyOpen}),stopProjectBackground=mountProjectBackgroundTransform(root,selection);motionCleanup=()=>{stopProjectBackground();stopChapterCover();stopAgents();stopText();stopNarrative();stopDemo();workflowClock=null;};};
 const route=location.hash;let restoreFrame=0;
 // The motion observer reports synchronously on mount: restore the requested
 // route/viewport first, so that report cannot replace an initial deep link.
 const restore=action=>requestAnimationFrame(()=>{
  if(disposed||location.hash!==lastRoute)return;
  // An internal focus/jump may have replaced the route without a new render.
  if(location.hash===route){
   action();
   // The desk scrolls independently. Its first chapter measurement may still
   // describe the old viewport. Keep the chosen route until the next gesture.
   if(fromControl){
    const chapter=chapters.find(([id])=>id===route.slice(2).split(/[/?]/)[0]);
    if(chapter){interactionChapter=chapter[0];navigation.setCurrent(...chapter);}
   }
  }
  startMotion();
 });
 const activityReadyEntry=ready&&activityEntryPending&&activityEntry;if(activityReadyEntry)activityEntryPending=false;
 const readingChapter=route.split('?')[0].slice(2);
 const savedChapter=!fromControl&&ready&&['agents','library'].includes(readingChapter)&&
  !(readingChapter==='library'&&libraryEntryPending)&&viewportAnchor?.id==='chapter-'+readingChapter&&viewportAnchor.route===route;
 if(chapterReturn||savedChapter){
  const id=chapterReturn?.chapter||readingChapter,top=chapterReturn?.top??viewportAnchor.top;
  const control=chapterReturn?.control&&document.getElementById(chapterReturn.control);
  if(id==='library')libraryEntryPending=false;
  lastRoute=route;interactionChapter=id;navigation.setCurrent(id,chapters.find(([key])=>key===id)[1]);
  const section=root.querySelector('#chapter-'+id);
  const target=chapterReturn?.target&&section?.querySelector(chapterReturn.target);
  startMotion();entryAnchor=anchorChapterEntry(root,control||target||section,top);
  control?.focus({preventScroll:true});
 }else if(returning||projectEntry&&!projectReading&&(!lastRoute||route!==lastRoute||viewportAnchor?.id==='chapter-projects'&&Math.abs(viewportAnchor.top)<=1)){
  lastRoute=route;interactionChapter='projects';navigation.setCurrent('projects','项目');
  const section=root.querySelector('#chapter-projects');
  if(returning)section.querySelector('.bt-fade-in')?.getAnimations().forEach(animation=>animation.finish());
  startMotion();
  entryAnchor=anchorChapterEntry(root,section,returning?.top||0);
  if(returning)root.querySelector('#chapter-projects .bt-project.is-hovered')?.focus({preventScroll:true});
 }else if(workflowRoot===root&&viewportAnchor?.id==='chapter-workflows'&&viewportAnchor.route===route&&viewportAnchor.offset!=null){
  const track=root.querySelector('.workflow-cases-space');
  const delta=track.getBoundingClientRect().top+viewportAnchor.offset;
  if(Math.abs(delta)>.55)window.scrollBy({top:delta,behavior:'instant'});
  workflowEntryPending=false;lastRoute=route;interactionChapter='workflows';
  navigation.setCurrent('workflows','工作流');startMotion();
 }else if(workflowReadingStop(root.querySelector('#chapter-workflows'))){
  // A data refresh can land during return. Restore the parked card in this
  // paint before browser scroll anchoring or a deferred chapter jump runs.
  workflowEntryPending=false;lastRoute=route;interactionChapter='workflows';
  navigation.setCurrent('workflows','工作流');startMotion();
 }else if(projectRow){
  // Keep the same project under the reader's finger when new workspace data arrives.
  lastRoute=route;interactionChapter='projects';navigation.setCurrent('projects','项目');
  const entrance=projectListEntrance(projectRow);
  if(entrance&&projectReading.entranceTime!=null)entrance.currentTime=projectReading.entranceTime;
  startMotion();
  // A short list already fills the viewport. Anchor its section instead of the
  // row moving through its entrance animation as asynchronous reads complete.
  const section=projectRow.closest('#chapter-projects');
  const aligned=Math.abs(projectReading.chapterTop)<=1&&section.offsetHeight<=window.innerHeight+1;
  entryAnchor=aligned?anchorChapterEntry(root,section):anchorChapterEntry(root,projectRow,projectReading.top);
 }else if(auditReading){
  // Pinned chapters above the reader temporarily collapse during disposal.
  // Rebuild their layout and restore the visible row in this same paint.
  lastRoute=route;interactionChapter='activity';navigation.setCurrent('activity','活动记录');
  startMotion();
  entryAnchor=anchorChapterEntry(root,root.querySelector(auditReading.selector),auditReading.top);
 }else if(activityEntry&&viewportAnchor?.filter){
  const saved=viewportAnchor;
  lastRoute=route;restoreFrame=restore(()=>{
   const input=root.querySelector('[data-audit-controls] form')?.elements.namedItem(saved.filter);
   const summary=input?.parentElement.querySelector('summary');
   if(summary){interactionChapter='activity';entryAnchor=anchorChapterEntry(root,summary,saved.top);}
  });
 }else if(libraryEntryPending||workflowEntryPending){
  lastRoute=route;restoreFrame=restore(()=>{
   const id=workflowEntry?'workflows':'library',section=document.getElementById('chapter-'+id);
   if(section){
    navigation.setCurrent(id,workflowEntry?'工作流':'资料库');
    const target=workflowEntry?section.querySelector('.workflow-cases-space'):section;
    entryAnchor=anchorChapterEntry(root,target||section);
   }
  });
 }else if(fromControl||route!==lastRoute||activityReadyEntry){const id=route.replace(/^#\//,'').split(/[/?]/)[0],prior=lastRoute.replace(/^#\//,'').split(/[/?]/)[0];restoreFrame=restore(()=>{if(id==='activity'&&prior==='activity'&&!activityReadyEntry&&!activitySelected&&viewportAnchor?.id==='chapter-activity'){const section=root.querySelector('#chapter-activity');window.scrollBy(0,section.getBoundingClientRect().top-viewportAnchor.top);}else if(activityReadyEntry||(id==='activity'&&activityEntry)){jump('activity');if(ready){const section=root.querySelector('#chapter-activity');const detail=activitySelected&&section?.querySelector('.activity-record-detail');entryAnchor=anchorChapterEntry(root,detail||activityTarget(section));}}else if(id===prior&&id!=='overview'&&id!=='settings'){const section=document.getElementById('chapter-'+id);const detail=section?.querySelector('.night-review-detail,.night-file-detail,.night-detail-view,.night-material-view,.night-event.is-open');(detail||section?.querySelector('.stream-chapter-body'))?.scrollIntoView({behavior:'instant',block:'start'});}else jump(id||'overview');});lastRoute=route;}else if(viewportAnchor){const anchor=viewportAnchor;restoreFrame=restore(()=>{const section=document.getElementById(anchor.id);if(section)window.scrollBy(0,section.getBoundingClientRect().top-anchor.top);});}else startMotion();
 resumeChapter=(id,mark)=>{
  const section=root.querySelector('#chapter-'+id);
  lastRoute=location.hash;interactionChapter=id;navigation.setCurrent(id,chapters.find(([key])=>key===id)[1]);
  const target=mark?.target&&section?.querySelector(mark.target);
  entryAnchor?.dispose();entryAnchor=anchorChapterEntry(root,target||section,mark?.top||0);
  if(id==='projects')section.dispatchEvent(new CustomEvent('noor:project-list-return',{detail:mark}));
  scrollClock?.cancelMomentum();
 };
 dispose=(options)=>{resumeChapter=null;if(entryAnchor&&!entryAnchor.active()){if(libraryEntry)libraryEntryPending=false;if(workflowEntry)workflowEntryPending=false;}entryAnchor?.dispose();deskObserver?.disconnect();stopActivityTimeline();settings.dispose();stopFlowSurfaces();stopSettingsMotion();disposed=true;cancelAnimationFrame(restoreFrame);motionCleanup();nightCleanup();stopRefinements();stopProjects();scrollClock?.dispose();navigation.dispose(options);window.removeEventListener('wheel',releaseContext);window.removeEventListener('touchmove',releaseContext);window.removeEventListener('keydown',releaseContext);root.removeEventListener('pointerdown',context,true);root.removeEventListener('focusin',context,true);root.removeEventListener('click',click);};
}
