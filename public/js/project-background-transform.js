import {WORKFLOW_BG_POOL} from './workflow-backgrounds.js';
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Adapted from the supplied LiamHome.tsx. See vendor/bg-transform/PORT.md.
export function projectBackground(project,data){
 const index=Math.max(0,data.projects.findIndex(p=>p.id===project.id));
 const fallback=WORKFLOW_BG_POOL[index%WORKFLOW_BG_POOL.length].src;
 const imageFile=data.files?.find(f=>f.projectId===project.id&&f.type==='image');
 const version=imageFile?.versions?.find(v=>v.id===imageFile.currentVersionId)||imageFile?.versions?.at(-1);
 const candidates=[project.cover,project.coverImage,project.backgroundImage,project.customBg,version?.previewImage,version?.url];
 for(const value of candidates){
  const src=typeof value==='string'?value:value?.src;
  if(!src)continue;
  try{const url=new URL(src,'https://ethansilas.com');if(['http:','https:'].includes(url.protocol)&&!url.username&&!url.password)return {src,fallback};}catch{}
 }
 return {src:fallback,fallback};
}
export function projectBackgroundMarkup({d,list,params={}}){
 return `<div class="bt-home" data-reference-text-motion="off"><div class="bt-home-bg" aria-hidden="true">${list.map(p=>{const {src,fallback}=projectBackground(p,d);return `<img data-bg-project="${escape(p.id)}" src="${escape(src)}" data-bg-fallback="${escape(fallback)}" alt="" draggable="false">`;}).join('')}<div class="bt-home-bg-veil"></div></div><div class="bt-hover-band" aria-hidden="true"></div><ul class="bt-projects bt-fade-in" aria-label="项目列表">${list.map(p=>`<li><div class="bt-project" data-project-id="${escape(p.id)}"><button type="button" class="bt-project-trigger" aria-pressed="false" aria-label="切换 ${escape(p.name)} 背景"><span class="bt-project-title">${escape(p.name)}</span><span class="bt-project-client">${escape(p.description)}</span></button><span class="bt-project-industry"><a href="${escape('#/projects/'+p.id+(Object.keys(params).length?'?'+new URLSearchParams(params):''))}" aria-label="查看 ${escape(p.name)} 详情">${escape(p.category||p.stage||'查看详情')} ↗</a></span></div></li>`).join('')}</ul>${list.length?'':'<p role="status">暂无符合条件的项目。</p>'}</div>`;
}
export function mountProjectBackgroundTransform(root){
 const section=root.querySelector('#chapter-projects'),home=section?.querySelector('.bt-home');
 if(!home)return()=>{};
 const doc=root.ownerDocument,win=doc.defaultView,band=home.querySelector('.bt-hover-band'),bg=home.querySelector('.bt-home-bg');
 const rows=[...home.querySelectorAll('.bt-project')],images=[...bg.querySelectorAll('img')];
 let active=null,mode=null,lastPointer='';
 function position(){
  if(!active)return;
  const bounds=section.getBoundingClientRect();
  // A fixed viewport layer is clipped at chapter edges, so neighbouring chapters stay intact.
  if(bounds.bottom<=0||bounds.top>=win.innerHeight){setActive(null);return;}
  const clip=`inset(${Math.max(0,bounds.top)}px 0 ${Math.max(0,win.innerHeight-bounds.bottom)}px)`;
  bg.style.clipPath=clip;
  const rect=active.getBoundingClientRect(),bandHeight=18;
  if(mode==='hover'&&(rect.bottom<=0||rect.top>=win.innerHeight)){setActive(null);return;}
  band.style.height=`${bandHeight}px`;
  band.style.transform=`translate3d(0, ${rect.top+(rect.height-bandHeight)/2}px, 0)`;
 }
 function setActive(row,source=null){
  active=row;mode=source;home.classList.toggle('is-active',!!row);
  for(const item of rows){const selected=item===row;item.classList.toggle('is-hovered',selected);item.querySelector('.bt-project-trigger').setAttribute('aria-pressed',String(selected));}
  for(const image of images)image.classList.toggle('is-active',image.dataset.bgProject===row?.dataset.projectId);
  band.style.opacity=row?'1':'0';position();
 }
 const enter=e=>{if(e.pointerType==='mouse'&&win.matchMedia('(any-hover: hover)').matches)setActive(e.currentTarget,'hover');};
 const leave=e=>{if(e.pointerType==='mouse'&&mode==='hover')setActive(null);};
 const down=e=>{lastPointer=e.pointerType;};
 const click=e=>{
  const row=e.target.closest('.bt-project');
  if(!row||!home.contains(row)||e.target.closest('[data-noor-route],a'))return;
  e.preventDefault();e.stopPropagation();
  // Pointer events avoid the emulated mouseenter/click pair on iOS.
  if(lastPointer==='mouse'&&win.matchMedia('(hover: hover)').matches&&e.detail!==0)return;
  setActive(active===row?null:row,'toggle');
 };
 const outside=e=>{if(!e.target.closest('.bt-project')||!home.contains(e.target))setActive(null);};
 const key=e=>{if(e.key==='Escape')setActive(null);};
 const focus=e=>{if(e.target.matches(':focus-visible'))setActive(e.currentTarget,'focus');};
 const blur=e=>{if(mode==='focus'&&!e.currentTarget.contains(e.relatedTarget))setActive(null);};
 const route=()=>setActive(null);
 const errors=[];
 for(const image of images){const fallback=()=>{if(image.getAttribute('src')!==image.dataset.bgFallback)image.src=image.dataset.bgFallback;};image.addEventListener('error',fallback);errors.push(()=>image.removeEventListener('error',fallback));if(image.complete&&!image.naturalWidth)fallback();}
 for(const row of rows){row.addEventListener('pointerenter',enter);row.addEventListener('pointerleave',leave);row.addEventListener('focusin',focus);row.addEventListener('focusout',blur);}
 home.addEventListener('pointerdown',down);home.addEventListener('click',click);
 doc.addEventListener('pointerdown',outside);doc.addEventListener('keydown',key);
 win.addEventListener('scroll',position,{passive:true});win.addEventListener('resize',position);win.addEventListener('hashchange',route);win.addEventListener('noor:route-context',route);
 return()=>{setActive(null);errors.forEach(stop=>stop());for(const row of rows){row.removeEventListener('pointerenter',enter);row.removeEventListener('pointerleave',leave);row.removeEventListener('focusin',focus);row.removeEventListener('focusout',blur);}home.removeEventListener('pointerdown',down);home.removeEventListener('click',click);doc.removeEventListener('pointerdown',outside);doc.removeEventListener('keydown',key);win.removeEventListener('scroll',position);win.removeEventListener('resize',position);win.removeEventListener('hashchange',route);win.removeEventListener('noor:route-context',route);};
}
