import {afterFirstScreenIdle,prepareProjectPhoto} from './chapter-assets.js';
import {projectCategory} from './business-categories.js';
import {projectSceneSample,projectStripLight} from './round-scene.js';
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Adapted from the supplied LiamHome.tsx. See vendor/bg-transform/PORT.md.
export const PROJECT_BG_POOL=Object.freeze([
 '/assets/projects/revelation/clean-01.png',
 '/assets/projects/revelation/clean-02.jpg',
 '/assets/projects/revelation/clean-03.jpg',
 '/assets/projects/revelation/clean-04.png',
 '/assets/projects/revelation/clean-05.png',
 '/assets/projects/revelation/clean-06.png',
 '/assets/projects/revelation/clean-07.jpg',
 '/assets/projects/revelation/clean-08.png',
 '/assets/projects/revelation/clean-09.png',
 '/assets/projects/revelation/10.jpg',
 '/assets/projects/revelation/clean-11.png',
 '/assets/projects/revelation/clean-12.png',
 '/assets/projects/revelation/clean-13.jpg',
 '/assets/projects/revelation/scene-02.jpg',
 '/assets/projects/revelation/14.jpg',
 '/assets/projects/revelation/scene-03.jpg'
]);
export const PROJECT_DEFAULT_BACKGROUND='/assets/projects/revelation/scene-03.jpg';
// Assign the selected artwork in stable order; do not use old project previews
// or arbitrary attachments as full-screen backgrounds.
export function projectBackground(project,data){
 const index=Math.max(0,data.projects.findIndex(p=>p.id===project.id));
 const fallback=PROJECT_BG_POOL[index%PROJECT_BG_POOL.length];
 return {src:fallback,fallback};
}
export function projectBackgroundMarkup({d,list,params={}}){
 const empty=list.length?'':'<p class="bt-project-empty" role="status">'+(d.projects.length?'没有符合筛选条件的项目。':'还没有项目。')+'</p>';
 return `<div class="bt-home bt-fade-in" data-reference-text-motion="off"><div class="bt-home-bg" aria-hidden="true"><div class="bt-home-plate"><img class="bt-home-base is-active" src="${PROJECT_DEFAULT_BACKGROUND}" alt="" draggable="false"><div class="bt-photo-crossfade">${list.map(p=>{const {src,fallback}=projectBackground(p,d);return `<img data-bg-project="${escape(p.id)}" src="${escape(src)}" data-bg-fallback="${escape(fallback)}" alt="" draggable="false">`;}).join('')}</div><div class="bt-home-bg-veil"></div></div></div><span class="bt-hover-band" aria-hidden="true"></span><ul class="bt-projects" aria-label="项目列表">${list.map(p=>`<li><button type="button" class="bt-project" data-project-id="${escape(p.id)}" data-noor-route="${escape('#/projects/'+p.id+(Object.keys(params).length?'?'+new URLSearchParams(params):''))}" aria-label="查看 ${escape(p.name)} 详情"><span class="bt-project-title">${escape(p.name)}</span><span class="bt-project-client">${escape(p.description)}</span><span class="bt-project-industry">${escape(projectCategory(p.category))}</span></button></li>`).join('')}</ul>${empty}</div>`;
}
export function mountProjectBackgroundTransform(root,selection){
 const section=root.querySelector('#chapter-projects'),home=section?.querySelector('.bt-home');
 if(!home)return()=>{};
 const doc=root.ownerDocument,win=doc.defaultView;
 const band=home.querySelector('.bt-hover-band'),bg=home.querySelector('.bt-home-bg');
 const rows=[...home.querySelectorAll('.bt-project')];
 const photos=new Map([...bg.querySelectorAll('[data-bg-project]')].map(image=>[image.dataset.bgProject,image]));
 const pending=new Set(photos.values()),ready=new Set(),failed=new Set();
 const stopTools=mountProjectMenuTools(section,root);
 section.prepend(bg,band);
 let active=null,mode=null,shown=null,pointer='',mouse=null,frame=0,downloads=0,disposed=false;
 let restoring=Boolean(selection),warming=false,retryTimer=0,retryDelay=1000;

 function showPhoto(image){
  delete bg.dataset.holding;
  if(image===shown)return;
  shown?.classList.remove('is-active');
  image?.classList.add('is-active');
  shown=image;
  schedule();
 }
 function pump(){
  while(!disposed&&warming&&downloads<2&&pending.size){
   const preferred=photos.get(active?.dataset.projectId);
   const image=pending.has(preferred)?preferred:pending.values().next().value;
   pending.delete(image);downloads++;
   prepareProjectPhoto(image).then(ok=>{
    if(!disposed&&ok){
     ready.add(image);image.dataset.photoReady='true';
     if(photos.get(active?.dataset.projectId)===image)showPhoto(image);
    }
   }).catch(()=>{
    if(disposed)return;
    failed.add(image);
    if(!retryTimer)retryTimer=win.setTimeout(()=>{
     retryTimer=0;retryDelay=Math.min(30000,retryDelay*2);warm();
    },retryDelay);
   }).finally(()=>{downloads--;pump();});
  }
 }
 function paint(){
  frame=0;
  if(!active)return;
  // Grid items are centered and shrink-wrap their visible line boxes, including
  // the two-line clamp. Button padding belongs only to the hit target.
  const boxes=[...active.children].map(node=>node.getBoundingClientRect());
  const text=boxes.reduce((highest,box)=>box.height>highest.height?box:highest);
  const height=text.height+8,top=text.top-4;
  band.style.height=height+'px';
  band.style.transform='translate3d(0,'+(top-section.getBoundingClientRect().top)+'px,0)';
  if(home.getAnimations().some(animation=>animation.playState==='running'))schedule();
  const image=shown||bg.querySelector('.bt-home-base');
  const sample=projectSceneSample(image);
  if(!sample)return;
  const light=projectStripLight(sample,image,{left:0,right:win.innerWidth,top,bottom:top+height})*.84;
  const bright=light>.55;
  section.style.setProperty('--bt-tone',sample.tone);
  section.style.setProperty('--bt-band-alpha',String(bright ? .18+light*.12 : .26-light*.12));
  // Screen lifts shadows; the historical difference blend preserves definition
  // across illuminated skin, sky and other midtones.
  section.style.setProperty('--bt-band-blend',light>.21?'difference':'screen');
  section.style.setProperty('--bt-active-ink',bright?'#121519':'#fff');
  section.style.setProperty('--bt-active-shadow',bright?'0 1px 3px #ffffff94':'0 1px 4px #000b');
 }
 function schedule(){if(active&&!frame)frame=win.requestAnimationFrame(paint);}
 function select(row,source=null){
  if(row===active&&mode===source)return;
  active?.classList.remove('is-hovered');active=row;mode=source;
  if(row){row.classList.add('is-hovered');home.dataset.activeProject=row.dataset.projectId;}
  else delete home.dataset.activeProject;
  if(source==='touch')home.dataset.touchProject=row.dataset.projectId;
  else delete home.dataset.touchProject;
  band.classList.toggle('is-active',!!row);home.classList.toggle('is-active',!!row);bg.classList.toggle('is-active',!!row);
  if(!row){showPhoto(null);return;}
  schedule();
  const image=photos.get(row.dataset.projectId);
  if(ready.has(image))showPhoto(image);
 }
 function move(event){
  if(event.pointerType!=='mouse')return;
  if(mouse&&mouse.x===event.clientX&&mouse.y===event.clientY)return;
  mouse={x:event.clientX,y:event.clientY};pointer='mouse';restoring=false;
  const row=event.target.closest('.bt-project');
  if(row&&home.contains(row))select(row,'hover');
  else if(!home.contains(event.target)&&(mode==='hover'||mode==='return'))select(null);
 }
 function down(event){
  pointer=event.pointerType;
  if(!home.contains(event.target))select(null);
 }
 function click(event){
  const row=event.target.closest('.bt-project');
  if(!row||!home.contains(row)||event.defaultPrevented||event.detail===0)return;
  if(!['touch','pen'].includes(pointer||event.pointerType)||active===row&&mode==='touch')return;
  event.preventDefault();event.stopPropagation();restoring=false;select(row,'touch');
 }
 function focus(event){
  const row=event.target.closest('.bt-project');
  if(row&&row.matches(':focus-visible')&&!restoring)select(row,'focus');
 }
 function blur(event){if(mode==='focus'&&!home.contains(event.relatedTarget))select(null);}
 function key(event){restoring=false;if(event.key==='Escape')select(null);}
 function route(){if(!/^#\/projects(?:\?|$)/.test(win.location.hash))select(null);}
 function warm(){
  for(const image of failed)pending.add(image);
  failed.clear();pump();
 }
 const near=new win.IntersectionObserver(entries=>{
  warming=entries.some(entry=>entry.isIntersecting);
  if(!warming)return;
  if(win.location.hash.startsWith('#/projects'))warm();
  else void afterFirstScreenIdle().then(warm);
 },{rootMargin:'65% 0px'});
 near.observe(section);win.addEventListener('online',warm);
 const resize=new win.ResizeObserver(schedule);
 win.addEventListener('scroll',schedule,{passive:true});
 resize.observe(section);resize.observe(home);for(const row of rows)resize.observe(row);
 doc.addEventListener('pointermove',move,{passive:true});
 doc.addEventListener('pointerdown',down,true);
 doc.addEventListener('keydown',key);
 home.addEventListener('focusin',focus);home.addEventListener('focusout',blur);
 win.addEventListener('click',click,true);
 win.addEventListener('hashchange',route);win.addEventListener('noor:route-context',route);
 function restore(mark){
  const selected=mark&&rows.find(row=>row.dataset.projectId===mark.id);
  if(!selected)return;
  restoring=true;
  if(mark.photo){bg.dataset.holding='true';bg.style.setProperty('--project-return-photo',mark.photo);}
  select(selected,mark.touch?'touch':'return');
  win.cancelAnimationFrame(frame);paint();band.getAnimations().forEach(animation=>animation.finish());
 }
 const returned=event=>restore(event.detail);
 section.addEventListener('noor:project-list-return',returned);restore(selection);
 return ()=>{
  disposed=true;section.removeEventListener('noor:project-list-return',returned);win.clearTimeout(retryTimer);win.removeEventListener('online',warm);near.disconnect();resize.disconnect();stopTools();win.removeEventListener('scroll',schedule);win.cancelAnimationFrame(frame);bg.remove();band.remove();
  doc.removeEventListener('pointermove',move);doc.removeEventListener('pointerdown',down,true);doc.removeEventListener('keydown',key);
  home.removeEventListener('focusin',focus);home.removeEventListener('focusout',blur);win.removeEventListener('click',click,true);
  win.removeEventListener('hashchange',route);win.removeEventListener('noor:route-context',route);
 };
}

// Project controls live in the existing top navigation panel and use its buttons.
// The template keeps one copy of the app's original filter form and action.
function mountProjectMenuTools(section,root){
 const template=section.querySelector('template[data-project-tools]'),nav=root.querySelector('.stream-nav'),menu=nav?.querySelector('.stream-menu-scroll');
 if(!template||!menu)return()=>{};
 const doc=root.ownerDocument,win=doc.defaultView,tools=template.content.firstElementChild.cloneNode(true);
 menu.querySelector('[data-stream-jump="projects"]').after(tools);
 const toggle=tools.querySelector('[data-project-filter-toggle]'),panel=tools.querySelector('[data-project-filter-panel]');
 const click=()=>{const open=toggle.getAttribute('aria-expanded')!=='true';toggle.setAttribute('aria-expanded',String(open));panel.hidden=!open;panel.inert=!open;};
 const fieldKeys=e=>{if(e.target.matches('input,select,textarea')&&['ArrowDown','ArrowUp','Home','End'].includes(e.key))e.stopPropagation();};
 const sync=()=>{const visible=nav.dataset.navChapter==='projects';tools.hidden=!visible;tools.inert=!visible;if(!visible){toggle.setAttribute('aria-expanded','false');panel.hidden=true;panel.inert=true;}};
 toggle.addEventListener('click',click);panel.addEventListener('keydown',fieldKeys);
 const observer=new win.MutationObserver(sync);observer.observe(nav,{attributes:true,attributeFilter:['data-nav-chapter']});sync();
 return()=>{observer.disconnect();toggle.removeEventListener('click',click);panel.removeEventListener('keydown',fieldKeys);tools.remove();};
}
