import {revealChapterImage} from './chapter-assets.js';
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
 return `<div class="bt-home" data-reference-text-motion="off"><div class="bt-home-bg" aria-hidden="true"><div class="bt-home-plate"><img class="bt-home-base is-active" src="${PROJECT_DEFAULT_BACKGROUND}" alt="" draggable="false">${list.map(p=>{const {src,fallback}=projectBackground(p,d);return `<img data-bg-project="${escape(p.id)}" src="${escape(src)}" data-bg-fallback="${escape(fallback)}" alt="" draggable="false">`;}).join('')}<div class="bt-home-bg-veil"></div></div></div><span class="bt-hover-band" aria-hidden="true"></span><ul class="bt-projects bt-fade-in" aria-label="项目列表">${list.map(p=>`<li><button type="button" class="bt-project" data-project-id="${escape(p.id)}" data-noor-route="${escape('#/projects/'+p.id+(Object.keys(params).length?'?'+new URLSearchParams(params):''))}" aria-label="查看 ${escape(p.name)} 详情"><span class="bt-project-title">${escape(p.name)}</span><span class="bt-project-client">${escape(p.description)}</span><span class="bt-project-industry">${escape(p.category||p.stage||'')}</span></button></li>`).join('')}</ul>${empty}</div>`;
}
export function mountProjectBackgroundTransform(root,touchedProjectId){
 const section=root.querySelector('#chapter-projects'),home=section?.querySelector('.bt-home');
 if(!home)return()=>{};
 const doc=root.ownerDocument,win=doc.defaultView,band=home.querySelector('.bt-hover-band'),bg=home.querySelector('.bt-home-bg');
 const rows=[...home.querySelectorAll('.bt-project')],images=[...bg.querySelectorAll('[data-bg-project]')],base=bg.querySelector('.bt-home-base');
 section.prepend(bg);
 const stopTools=mountProjectMenuTools(section,root);
 let active=null,mode=null,lastPointer='',lastMouse=null,lastScroll=-Infinity,scrollTimer=0;
 const scrolling=()=>win.performance.now()-lastScroll<150;
 function setActive(row,source=null){
  if(row===active&&mode===source)return;
  if(row&&source==='touch')home.dataset.touchProject=row.dataset.projectId;
  else delete home.dataset.touchProject;
  active=row;mode=source;home.classList.toggle('is-active',!!row);bg.classList.toggle('is-active',!!row);base.classList.toggle('is-active',!row);
  for(const item of rows)item.classList.toggle('is-hovered',item===row);
  for(const image of images){const selected=image.dataset.bgProject===row?.dataset.projectId;image.classList.toggle('is-active',selected);if(selected)revealChapterImage(image);}
  (row||home).append(band);band.style.opacity=row?'1':'0';
 }
 const enter=e=>{if(e.pointerType!=='mouse')return;if(!lastMouse)lastMouse={x:e.clientX,y:e.clientY};if(!scrolling()&&win.matchMedia('(any-hover: hover)').matches)setActive(e.currentTarget,'hover');};
 const leave=e=>{if(!scrolling()&&e.pointerType==='mouse'&&mode==='hover')setActive(null);};
 const move=e=>{if(e.pointerType!=='mouse')return;const moved=!lastMouse||lastMouse.x!==e.clientX||lastMouse.y!==e.clientY;lastMouse={x:e.clientX,y:e.clientY};if(!moved)return;lastPointer='mouse';const row=e.target.closest('.bt-project');if(row&&home.contains(row))setActive(row,'hover');else if(mode==='hover')setActive(null);};
 const scroll=()=>{
  lastScroll=win.performance.now();
  if(!lastMouse||lastPointer==='touch'||lastPointer==='pen')return;
  win.clearTimeout(scrollTimer);
  scrollTimer=win.setTimeout(()=>{
   if(!lastMouse||lastPointer==='touch'||lastPointer==='pen')return;
   const target=doc.elementFromPoint(lastMouse.x,lastMouse.y),row=target?.closest('.bt-project');
   if(row&&home.contains(row))setActive(row,'hover');else if(mode==='hover')setActive(null);
  },150);
 };
 const down=e=>{lastPointer=e.pointerType;};
 const click=e=>{
  const row=e.target.closest('.bt-project');
  if(!row||!home.contains(row)||e.defaultPrevented)return;
  // Let the existing delegated route handler own mouse/keyboard navigation.
  // Touch/pen consumes only the first tap; the second tap on this row opens it.
  // WebKit can label the compatibility click as mouse after a touch pointerdown.
  const pointer=lastPointer||e.pointerType;
  if(e.detail===0||!['touch','pen'].includes(pointer)||active===row&&mode==='touch')return;
  e.preventDefault();e.stopPropagation();setActive(row,'touch');
 };
 const outside=e=>{if(!e.target.closest('.bt-project')||!home.contains(e.target))setActive(null);};
 const key=e=>{if(e.key==='Escape')setActive(null);};
 const focus=e=>{if(e.target.matches(':focus-visible'))setActive(e.currentTarget,'focus');};
 const blur=e=>{if(mode==='focus'&&!e.currentTarget.contains(e.relatedTarget))setActive(null);};
 const route=()=>setActive(null);
 const errors=[];
 for(const image of images){const fallback=()=>{if(image.getAttribute('src')!==image.dataset.bgFallback)image.src=image.dataset.bgFallback;};image.addEventListener('error',fallback);errors.push(()=>image.removeEventListener('error',fallback));if(!image.dataset.chapterSrc&&image.complete&&!image.naturalWidth)fallback();}
 for(const row of rows){row.addEventListener('pointerenter',enter);row.addEventListener('pointerleave',leave);row.addEventListener('focusin',focus);row.addEventListener('focusout',blur);}
 home.addEventListener('pointerdown',down);
 // The shared router listens on document capture; consume a first touch before
 // it reaches that handler, without changing navigation for any other chapter.
 win.addEventListener('click',click,true);
 doc.addEventListener('pointerdown',outside);doc.addEventListener('keydown',key);doc.addEventListener('pointermove',move);
 const visibility=new win.IntersectionObserver(entries=>{if(!entries[0].isIntersecting&&active)setActive(null);});
 visibility.observe(section);
 const touchedRow=touchedProjectId&&rows.find(row=>row.dataset.projectId===touchedProjectId);
 if(touchedRow){lastPointer='touch';setActive(touchedRow,'touch');}
 win.addEventListener('scroll',scroll,{passive:true});win.addEventListener('hashchange',route);win.addEventListener('noor:route-context',route);
 return()=>{stopTools();visibility.disconnect();bg.remove();band.remove();win.clearTimeout(scrollTimer);errors.forEach(stop=>stop());for(const row of rows){row.removeEventListener('pointerenter',enter);row.removeEventListener('pointerleave',leave);row.removeEventListener('focusin',focus);row.removeEventListener('focusout',blur);}home.removeEventListener('pointerdown',down);win.removeEventListener('click',click,true);doc.removeEventListener('pointerdown',outside);doc.removeEventListener('keydown',key);doc.removeEventListener('pointermove',move);win.removeEventListener('scroll',scroll);win.removeEventListener('hashchange',route);win.removeEventListener('noor:route-context',route);};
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
