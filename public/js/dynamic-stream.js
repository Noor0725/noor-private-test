import {mountSettingsMotion} from './settings-motion.js';
import {mountFlowSurfaces} from './flow-surfaces.js';
import {mountProjectDisclosure} from './project-disclosure.js';
import {internalActionMarkup} from './internal-actions.js';
import {mountRefinements,internalRoute,isInspectorRoute,pressFeedback,highlightArrival} from './chapter-refinements.js';
import {demoHeading,mountDemoMotion,demoTicker} from './demo-story.js';
import {mountDynamicScroll} from './dynamic-scroll.js';
import {readDisplayMode,navigateDisplayMode} from './display-mode.js';
import {chapterVideoMarkup,mountChapterVideos} from './chapter-video.js';
import {mountNarrativeMotion} from './narrative-motion.js';
import {nightSceneHeading,mountNightScenes} from './night-scenes.js';
import {mountChapterNavigation} from './chapter-navigation.js';
import {studyVariantFor} from './study-layout.js';
export const chapters=[['overview','总览'],['projects','项目'],['approvals','待我审批'],['artifacts','项目产物'],['workflows','工作流'],['library','资料库'],['agents','智能体'],['activity','活动记录'],['settings','设置']];
const chapterCopy={overview:['THE BEGINNING','审批与进展','从此刻的决定，走向下一步。'],projects:['IN PROGRESS','项目与下一步','目标、材料与下一步，在这里汇合。'],approvals:['YOUR DECISION','核对版本，再审批','看清材料，留下你的决定。'],artifacts:['THE COLLECTION','文件与版本','每一次完成，都留下一个版本。'],workflows:['THE PROCESS','从输入到人工交接','从一份输入，到一次确认。'],library:['SOURCE BOOK','来源与引用','收藏线索，让下一次创作有迹可循。'],agents:['WORKING TOGETHER','任务与最近提交','一起工作的角色，各自留下的进展。'],activity:['THE RECORD','操作与结果','把工作串成一条可回看的时间线。'],settings:['MAKE IT YOURS','浏览器与工作区偏好','为下一次开始，整理好这里。']};
// Dynamic chapters have their own art direction. Static theme preferences and
// their saved values are deliberately not read or written by this presentation.
const scenes={
 overview:{palette:'pearl',theme:'paradise',caption:'云端乐土',crop:['paradise.png','700 0 1100 216']},
 projects:{palette:'ink',theme:'black',caption:'启示录 · REVELATION',image:'red-sea-source.png'},
 approvals:{palette:'rosepaper',theme:'rose',caption:'I AM GLORIA',crop:['rose.png','1000 0 800 216']},
 artifacts:{palette:'silver',theme:'next-era',caption:'THE COLLECTION',crop:['freedom.png','940 0 830 216']},
 workflows:{palette:'apricot',theme:'freedom',caption:'从输入，到交接',crop:['paradise.png','1000 0 800 216']},
 library:{palette:'lilac',theme:'revelation',caption:'启示录 · 线索与书页',crop:['revelation.png','1300 0 500 216']},
 agents:{palette:'wine',theme:'still-light',caption:'I AM GLORIA · G.E.M. 邓紫棋',image:'styles/still-light-hero-original.jpg'},
 activity:{palette:'paper',theme:'revelation',caption:'WORK IN TIME',type:'ledger'},
 settings:{palette:'rose',theme:'rose',caption:'NOOR · TO BE CONTINUED',type:'closing'}
};
export function chapterURL(hash){return location.pathname+location.search+hash;}
const contexts=new Map();let dispose=()=>{},lastRoute='',drafts=[],viewportAnchor=null;
let videoRoot=null,stopVideos=()=>{};
export function matchesStreamField(saved,chapter,field){return saved.key!=='review-comment'&&chapter.dataset.context===saved.context&&(field.id||field.name)===saved.key&&(field.form?.id||field.form?.dataset.filter)===saved.form;}
export function captureStream(){
 const visible=[...document.querySelectorAll('.dynamic-chapter')].map(n=>({id:n.id,top:n.getBoundingClientRect().top,bottom:n.getBoundingClientRect().bottom})).find(n=>n.top<=100&&n.bottom>100);
 viewportAnchor=visible?{id:visible.id,top:visible.top}:null;
 drafts=[...document.querySelectorAll('.dynamic-chapter input:not([type=file]),.dynamic-chapter textarea,.dynamic-chapter select')].map(n=>({chapter:n.closest('.dynamic-chapter').dataset.chapter,context:n.closest('.dynamic-chapter').dataset.context,key:n.id||n.name,form:n.form?.id||n.form?.dataset.filter,value:n.value,checked:n.checked})).filter(x=>x.key&&x.key!=='review-comment'&&x.chapter!=='settings');dispose();
}
function artwork(id){
 const video=chapterVideoMarkup(id);if(video)return video;
 if(id==='approvals')return '<div class="decision-mark" aria-hidden="true"><span>YOUR</span><em>DECISION.</em><i>03 / NOOR</i></div>';
 const scene=scenes[id];
 if(scene.type==='ledger')return '<div class="stream-time-art"><span>WORK</span><i></i><span>IN TIME.</span></div>';
 if(scene.type==='closing')return '<div class="stream-closing-art"><span>NOOR</span><small>TO BE CONTINUED</small></div>';
 const media=scene.crop?`<svg viewBox="${scene.crop[1]}" preserveAspectRatio="xMidYMid slice" focusable="false"><image href="./assets/styles/${scene.crop[0]}" width="1800" height="1180" /></svg>`:`<img src="./assets/${scene.image}" alt="" loading="lazy" decoding="async">`;
 return `<div class="stream-art-frame">${media}</div><span class="stream-art-caption">${scene.caption}</span>`;
}
function overviewMarkup(d,v){
 return `<details class="night-overview-disclosure" open>
 <summary aria-label="工作区摘要" title="展开或收起工作区摘要"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true" focusable="false"><path d="M4 5h16M4 12h10M4 19h10M16 19h6"/><path class="night-overview-plus" d="M19 16v6"/></svg></summary>
 <div class="night-overview-content">
 <section class="narrative-statement" aria-label="工作空间的用途" data-narrative-statement>
  <p class="narrative-eyebrow">NOOR / AGENTS / PROJECTS</p>
  <p class="narrative-statement-type"><span data-statement-line>项目、材料、<em>版本。</em></span><span data-statement-line>一起<em>工作，</em></span><span data-statement-line>由我确认。</span></p>
  <div class="narrative-statement-footer"><span>MY WORK, IN ONE PLACE.</span><p>从当前进展，到下一次提交。</p><a href="#/projects">查看当前项目 ↗</a></div>
 </section>
 <div class="stream-overview-grid narrative-collage reading-sequence" data-narrative-collage>

 <section class="panel page-panel stream-priority" data-stream-surface="focus"><div class="stream-panel-label"><span>01 / 需要你决定</span><span>${v.c.pending} 项待审批</span></div><h3>先处理待审批</h3><div class="stream-decisions">${v.approvals}</div><a class="text-link" href="#/approvals">查看全部审批 ↗</a></section>
 <section class="panel page-panel stream-projects" data-stream-surface="projects"><div class="stream-panel-label"><span>02 / 然后推进项目</span><span>${v.c.projects} 个项目 · ${v.c.blocked} 个受阻</span></div><h3>下一步，做什么</h3><div class="local-table-scroll"><table><thead><tr><th scope="col">项目</th><th scope="col">状态</th><th scope="col">下一步</th><th scope="col">截止</th><th scope="col">操作</th></tr></thead><tbody>${v.projects}</tbody></table></div></section>
 <section class="panel page-panel stream-register" data-stream-surface="register"><div class="stream-panel-label"><span>03 / 协作角色</span><span>AGENTS</span></div><h3>协作中的角色</h3><div class="stream-agent-list">${v.agents}</div></section>

 <section class="panel page-panel stream-files" data-stream-surface="files"><div class="stream-panel-label"><span>04 / 已有产物</span><span>${v.c.files} 份文件</span></div><h3>已有的成果</h3><ul class="artifact-list">${v.files}</ul><a class="text-link" href="#/artifacts">查看全部产物 ↗</a></section>
 <section class="panel page-panel stream-recent" data-stream-surface="record"><div class="stream-panel-label"><span>05 / 最近记录</span><span>RECORD</span></div><h3>工作留下的轨迹</h3><ol class="timeline">${v.activity}</ol><a class="text-link" href="#/activity">查看完整记录 ↗</a></section>

 </div></div></details>`;
}
function openingMarkup(v){
 return `<header class="narrative-opening" data-narrative-opening data-video-scroll-region>
  <div class="narrative-opening-sticky">
   <svg class="opening-terrain" viewBox="0 0 1600 1000" fill="none" aria-hidden="true"><g stroke="currentColor" stroke-width=".7">${Array.from({length:9},(_,i)=>`<ellipse cx="900" cy="470" rx="${210+i*58}" ry="${90+i*42}" transform="rotate(-22 900 470)"/>`).join('')}</g></svg>
   <div class="narrative-backtype" aria-hidden="true"><span class="opening-type-control chapter-display-title">NOOR // CONTROL</span><strong class="opening-type-archive chapter-display-title">NOOR // ARCHIVE</strong></div>
   <div class="narrative-opening-title stream-chapter-heading"><h2 id="stream-title-overview" tabindex="-1">总览</h2><p>AGENTS / PROJECTS</p></div>
   <div class="narrative-hero-film stream-chapter-art" data-stream-scene="overview"><div class="opening-film-plane">${artwork('overview')}<div class="opening-slices" aria-hidden="true"><i></i><i></i></div><div class="opening-edge-pixels" aria-hidden="true">${Array.from({length:16},(_,i)=>`<i style="--pixel:${i};--px:${i%4};--py:${Math.floor(i/4)}"></i>`).join('')}</div><div class="opening-crosshairs" aria-hidden="true"><i>+</i><i>+</i><i>+</i><i>+</i></div><svg class="opening-gesture" viewBox="0 0 1000 420" fill="none" aria-hidden="true"><path pathLength="1" d="M38 303C260 135 472 58 559 95C638 128 408 367 311 347C220 328 640 164 888 183C1013 193 813 276 679 283L945 321"/></svg></div></div>
   <div class="opening-scroll-readout" aria-hidden="true"><span data-opening-velocity>SCROLL // 000.0 PX/S</span><span data-opening-frame>SCROLL FRAME // 001—084</span></div>
   <div class="narrative-now"><span class="narrative-now-label">此刻 / IN FOCUS</span><a href="#/approvals"><strong${String(v.c.pending)==='1'?' class="optical-one"':''}>${v.c.pending}</strong><span>项待我审批 <i aria-hidden="true">↗</i></span></a><a href="#/projects"><b${String(v.c.projects)==='1'?' class="optical-one"':''}>${v.c.projects}</b><span>个项目 <i aria-hidden="true">↗</i></span></a></div>
   <div class="narrative-opening-note"><span>NOOR</span><p>项目、材料与下一步。<br>在这里，继续。</p><a href="#/projects">查看项目 ↗</a></div>
   <span class="narrative-scroll-note" aria-hidden="true">PROJECTS ↓</span>
  </div>
 </header>`;
}
function waterHeading(){
 return `<header class="water-journey" data-water-journey>
  <div class="water-journey-sticky">
   <div class="water-depth" aria-hidden="true"><i></i><i></i><span>CONTINUE</span></div>
   <div class="water-heading-copy"><p class="stream-kicker"><span>09 / 09</span><span>MAKE IT YOURS</span></p><h2 id="stream-title-settings" tabindex="-1">设置</h2><p>为下一次开始，留出空间。</p></div>
   <div class="water-gates" aria-hidden="true"><span>此刻</span><span>下一次</span></div>
   <div class="stream-chapter-art water-stage" data-stream-scene="settings">${artwork('settings')}</div>
   <div class="water-footnote"><button type="button" class="text-link" data-settings-content>调整显示与偏好 ↓</button></div>
  </div>
 </header>`;
}
function chapterHeading(id,label,i){
 const night=demoHeading(id,i);if(night)return night;
 const [en,headline,description]=chapterCopy[id];
 return `<header class="stream-chapter-heading narrative-chapter-heading"><div class="stream-heading-copy"><p class="stream-kicker"><span>${String(i+1).padStart(2,'0')} / 09</span><span>${en}</span></p><h2 id="stream-title-${id}" tabindex="-1">${label}</h2><p class="stream-headline">${headline}</p><p class="stream-description">${description}</p></div><div class="stream-chapter-art" data-stream-scene="${id}">${artwork(id)}</div><span class="narrative-chapter-word chapter-display-title" aria-hidden="true">${({projects:'PROJECTS',approvals:'MY DECISION',artifacts:'COLLECTION',workflows:'STEP BY STEP',library:'SOURCE BOOK',agents:'TOGETHER',activity:'IN TIME',settings:'NOOR'})[id]}</span></header>`;
}
export function streamMarkup(d,path,q,renderPage,overview,{loading=false,readFailed=false}={}){
 const active=path[0];contexts.set(active,{path,q:new URLSearchParams(q)});
 const v=overview(d);
 if(loading)v.c={...v.c,pending:'—',projects:'—',blocked:'—',files:'—'};
 return internalActionMarkup(`<nav class="stream-nav" aria-label="动态章节导航" data-nav-chapter="overview"><button type="button" class="stream-nav-toggle" data-stream-menu aria-expanded="false" aria-controls="stream-menu" aria-label="打开章节目录，当前总览"><span class="stream-nav-current-wrap"><span data-stream-current>总览</span></span><span class="stream-nav-glyph" aria-hidden="true"><i></i><i></i></span></button><div id="stream-menu" data-menu-open="false" aria-hidden="true" inert hidden><div class="stream-menu-clip"><div class="stream-menu-scroll">${chapters.map(([id,label],i)=>`<button type="button" data-stream-jump="${id}" style="--menu-order:${i};--menu-reverse:${chapters.length-i}"><strong>${label}</strong></button>`).join('')}<p class="stream-nav-error" role="status" hidden></p></div></div></div></nav>`+chapters.map(([id,label],i)=>{
 const c=contexts.get(id)||{path:[id],q:new URLSearchParams()},scene=scenes[id],[en,headline,description]=chapterCopy[id];
  return `<section class="dynamic-chapter ${['projects','approvals','artifacts','activity'].includes(id)?'study-target':''} stream-layout-${id} ${id!=='overview'?'demo-chapter':''}" id="chapter-${id}" data-chapter="${id}" data-study-variant="${studyVariantFor(id)}" data-context="${encodeURIComponent(c.path.join('/')+'?'+c.q.toString())}" ${nightSceneHeading(id,i)?'data-night-layout="true"':''} data-chapter-theme="${scene.theme}" data-stream-palette="${scene.palette}" aria-labelledby="stream-title-${id}">
  ${id==='overview'?openingMarkup(v):chapterHeading(id,label,i)}
  <div class="stream-chapter-body"${id==='settings'?' id="settings-content"':''}>${loading?`<p class="subtle" role="status" data-stream-loading>${readFailed?'记录暂不可读取，请重新加载；影像仍可浏览。':'正在读取已保存记录…'}</p>`:id==='overview'?overviewMarkup(d,v):renderPage(d,c.path,c.q).replaceAll('id="page-title"',`id="chapter-title-${id}"`)}</div><div class="stream-chapter-end" aria-hidden="true"><span>${en}</span><span>${String(i+1).padStart(2,'0')} / 09</span></div></section>`;
 }).join(''));
}
// Only business bodies and live overview counts change on a read/filter/write.
// The media headings never leave the DOM: decoded frames and native buffers
// survive data refreshes rather than tearing down and re-requesting each clip.
export function updateStreamMarkup(root,markup){
 const template=document.createElement('template');template.innerHTML=markup;
 const pairs=chapters.map(([id])=>[root.querySelector('#chapter-'+id),template.content.querySelector('#chapter-'+id)]);
 if(!root.querySelector('.stream-nav')||pairs.some(([old,next])=>!old||!next)){
  stopVideos();stopVideos=()=>{};videoRoot=null;root.replaceChildren(template.content);return;
 }
 for(const [old,next] of pairs){
  old.dataset.context=next.dataset.context;
  const body=old.querySelector('.stream-chapter-body'),fresh=next.querySelector('.stream-chapter-body');
  body.replaceChildren(...fresh.childNodes);
  const counts=old.querySelector('.narrative-now'),newCounts=next.querySelector('.narrative-now');
  if(counts&&newCounts)counts.replaceChildren(...newCounts.childNodes);
 }
}
export function mountStream(rerender,ready=true,{ticker=demoTicker,mountStory=mountDemoMotion}={}){
 // Presentation is independent of the business request. Loading affects data
 // labels and context synchronization, never the videos or visual clock.
 if(readDisplayMode()!=='dynamic')return;
 const root=document.querySelector('#route-view'),nav=root?.querySelector('.stream-nav'),toggle=nav?.querySelector('[data-stream-menu]');if(!toggle)return;
 const stopSettingsMotion=mountSettingsMotion(root),stopFlowSurfaces=mountFlowSurfaces(document);
 for(const s of drafts){const chapter=root.querySelector(`[data-chapter="${s.chapter}"]`);for(const n of chapter?.querySelectorAll('input:not([type=file]),textarea,select')||[])if(matchesStreamField(s,chapter,n)){n.value=s.value;if(n.type==='checkbox')n.checked=s.checked;}}
 let navigation,scrollClock,interactionChapter=null,stopRefinements=()=>{},stopProjects=()=>{};
 const jump=(id,focus=false,smooth=false)=>{interactionChapter=null;scrollClock?.cancelMomentum();navigation?.close();const section=document.getElementById('chapter-'+id);if(focus)section?.querySelector(`#stream-title-${id}`)?.focus({preventScroll:true});const top=id==='overview'?0:Math.max(0,window.scrollY+(section?.getBoundingClientRect().top||0));if(smooth&&scrollClock)scrollClock.scrollTo(top,{duration:.9,onComplete:()=>highlightArrival(section)});else if(id==='overview')window.scrollTo({top:0,behavior:'instant'});else section?.scrollIntoView({behavior:'instant',block:'start'});navigation?.close();};
 navigation=mountChapterNavigation(nav,{jump:id=>{const next='#/'+id;if(location.hash!==next){history.pushState(history.state,'',chapterURL(next));lastRoute=location.hash;}jump(id,true,true);},toStatic:()=>navigateDisplayMode('static')});
 const click=e=>{
  if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  const a=e.target.closest('[data-noor-route]'),route=internalRoute(a?.dataset.noorRoute);
  if(route&&!isInspectorRoute(route)&&!route.q.size&&route.path.length===1&&chapters.some(([id])=>id===route.path[0])){
   e.preventDefault();e.stopPropagation();pressFeedback(a);history.pushState(history.state,'',chapterURL(route.hash));lastRoute=location.hash;jump(route.path[0],true,true);return;
  }
  const b=e.target.closest('button');if(!b)return;
  if(b.hasAttribute('data-settings-content')){const section=root.querySelector('#settings-content');section?.scrollIntoView({behavior:'instant',block:'start'});section?.querySelector('h2')?.focus({preventScroll:true});}
 };
 const syncContext=id=>{
  // A changed hash belongs to navigation that has not rendered yet.
  if(interactionChapter||document.documentElement.dataset.chapterJump==='true'||document.documentElement.dataset.disclosureAnimating==='true'||document.querySelector('dialog[open]')||!ready||location.hash!==lastRoute||!chapters.some(([chapter])=>chapter===id))return;
  const next='#/'+id;
  if(location.hash.split('?')[0]!==next)history.replaceState(history.state,'',chapterURL(next));
  lastRoute=location.hash;
 };
 const context=e=>{const section=e.target.closest('.dynamic-chapter');if(section)syncContext(section.dataset.chapter);};
 const releaseContext=e=>{if(e.type!=='keydown'||['ArrowDown','ArrowUp','PageDown','PageUp','Home','End',' '].includes(e.key))interactionChapter=null;};
 window.addEventListener('wheel',releaseContext,{passive:true});window.addEventListener('touchmove',releaseContext,{passive:true});window.addEventListener('keydown',releaseContext);
 root.addEventListener('pointerdown',context,true);root.addEventListener('focusin',context,true);root.addEventListener('click',click);
 let current='',disposed=false,motionCleanup=()=>{},nightCleanup=()=>{};
 const startMotion=()=>{if(disposed)return;
  // Restore a deep link before choosing its first visible movie: no hidden
  // overview download when the user opens another chapter directly.
  if(videoRoot!==root){stopVideos();videoRoot=root;stopVideos=mountChapterVideos(root);}
  else root.dispatchEvent?.(new Event('noor:content-update'));
  scrollClock=mountDynamicScroll(root,{ticker});
  stopProjects=mountProjectDisclosure(root,(section,extra,open)=>{const top=window.scrollY+section.getBoundingClientRect().top;if(open){const next=extra.getBoundingClientRect().top;if(next>window.innerHeight-100)scrollClock.scrollTo(window.scrollY+Math.min(80,next-window.innerHeight+160),{duration:.45});}else if(window.scrollY>top+200)scrollClock.scrollTo(top+100,{duration:.5});});
  stopRefinements=mountRefinements(root,{setContext:hash=>{const route=internalRoute(hash);interactionChapter=route.path[0];navigation.setCurrent(interactionChapter,chapters.find(([id])=>id===interactionChapter)?.[1]||'');contexts.set(route.path[0],{path:route.path,q:route.q});}});
  nightCleanup=mountNightScenes(root,scrollClock);const stopNarrative=mountNarrativeMotion(root,id=>{
  if(interactionChapter||document.documentElement.dataset.chapterJump==='true'||document.documentElement.dataset.disclosureAnimating==='true'||document.querySelector('dialog[open]'))return;
  if(id!==current){current=id;const index=chapters.findIndex(x=>x[0]===id);if(index>=0)navigation.setCurrent(id,chapters[index][1]);}
  syncContext(id);
 },scrollClock);const stopDemo=mountStory(root,scrollClock);motionCleanup=()=>{stopNarrative();stopDemo();};};
 const route=location.hash;let restoreFrame=0;
 // The motion observer reports synchronously on mount: restore the requested
 // route/viewport first, so that report cannot replace an initial deep link.
 const restore=action=>requestAnimationFrame(()=>{
  if(disposed||location.hash!==lastRoute)return;
  // An internal focus/jump may have replaced the route without a new render.
  if(location.hash===route)action();
  startMotion();
 });
 if(route!==lastRoute){const id=route.replace(/^#\//,'').split(/[/?]/)[0],prior=lastRoute.replace(/^#\//,'').split(/[/?]/)[0];restoreFrame=restore(()=>{if(id===prior&&id!=='overview'){const section=document.getElementById('chapter-'+id);const detail=section?.querySelector('.night-review-detail,.night-file-detail,.night-detail-view,.night-material-view,.night-event.is-open');(detail||section?.querySelector('.stream-chapter-body'))?.scrollIntoView({behavior:'instant',block:'start'});}else jump(id||'overview');});lastRoute=route;}else if(viewportAnchor){const anchor=viewportAnchor;restoreFrame=restore(()=>{const section=document.getElementById(anchor.id);if(section)window.scrollBy(0,section.getBoundingClientRect().top-anchor.top);});}else startMotion();
 dispose=()=>{stopFlowSurfaces();stopSettingsMotion();disposed=true;cancelAnimationFrame(restoreFrame);motionCleanup();nightCleanup();stopRefinements();stopProjects();scrollClock?.dispose();navigation.dispose();window.removeEventListener('wheel',releaseContext);window.removeEventListener('touchmove',releaseContext);window.removeEventListener('keydown',releaseContext);root.removeEventListener('pointerdown',context,true);root.removeEventListener('focusin',context,true);root.removeEventListener('click',click);};
}
