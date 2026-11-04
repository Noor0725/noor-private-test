import {mountXdrSurfaceLight} from './xdr-surface-light.js';
// Presentation only: keep each original control as the outer element so its
// identity, ARIA, event handlers and delegated routing remain intact.
const PILL_SELECTOR = '.badge,.night-project-status,.night-review-state,.night-file-ledger-row>[data-label="状态"],.night-step>strong,.night-step-state:not(.night-step-state-visually-hidden),.library-type-pill,.workflow-token,.workflow-word,.filter-pill';
const SCOPE_SELECTOR = '.dynamic-chapter,#detail-dialog';
export function mountFlowSurfaces(root=document){
 const doc=root.ownerDocument||root;
 const win=doc.defaultView;
 if(!win)return ()=>{};
 const owned=new Map();
 const reduced=()=>win.matchMedia?.('(prefers-reduced-motion: reduce)').matches||doc.documentElement.dataset.reducedMotion==='true';
 const observer=win.IntersectionObserver?new win.IntersectionObserver(entries=>{
  let index=0;
  entries.filter(entry=>entry.isIntersecting).sort((a,b)=>a.boundingClientRect.top-b.boundingClientRect.top||a.boundingClientRect.left-b.boundingClientRect.left).forEach(({target})=>{
   target.style.setProperty('--flow-reveal-delay',reduced()?'0ms':`${index++*50}ms`);
   target.dataset.flowReveal='visible';observer.unobserve(target);
  });
 },{threshold:.05}):null;
 function enhance(node){
  if(node.nodeType!==1&&node.nodeType!==9)return;
  const pills=[...(node.matches?.(PILL_SELECTOR)?[node]:[]),...node.querySelectorAll(PILL_SELECTOR)];
  for(const pill of pills){
   if(owned.has(pill)||pill.classList.contains('flow-tactile-pill')||!pill.closest(SCOPE_SELECTOR)||pill.closest('.setting-pills'))continue;
   // Do not nest a second pill inside an already enhanced status control.
   if(pill.parentElement?.closest('.flow-tactile-pill'))continue;
   const inner=doc.createElement('span');inner.className='flow-pill-inner';
   while(pill.firstChild)inner.append(pill.firstChild);
   pill.append(inner);pill.classList.add('flow-tactile-pill');owned.set(pill,inner);
   pill.dataset.flowReveal=observer&&!reduced()?'pending':'visible';
   if(observer&&!reduced())observer.observe(pill);
  }
 }
 enhance(root);
 const stopActivity=mountActivityDisclosure(root),stopSurfaceLight=mountXdrSurfaceLight(root);
 const mutations=win.MutationObserver?new win.MutationObserver(records=>{
  for(const record of records)for(const node of record.addedNodes)enhance(node);
  // Retain only live controls after a section or dialog rerender.
  for(const [pill] of owned)if(!root.contains(pill)){observer?.unobserve(pill);owned.delete(pill);}
 }):null;
 mutations?.observe(root,{subtree:true,childList:true});
 return ()=>{
  stopActivity();stopSurfaceLight();mutations?.disconnect();observer?.disconnect();
  for(const [pill,inner] of owned){
   if(inner.parentNode===pill)inner.replaceWith(...inner.childNodes);
   pill.classList.remove('flow-tactile-pill');delete pill.dataset.flowReveal;
   pill.style.removeProperty('--flow-reveal-delay');
  }
  owned.clear();
 };
}


// The section survives business rerenders. Keep only disclosure state there;
// every render owns and cleans up its own listener and pending animation timer.
export function mountActivityDisclosure(root){
 const section=root.querySelector('#chapter-activity');
 const toggle=section?.querySelector('[data-activity-toggle]');
 const extra=section?.querySelector('.night-activity-extra');
 if(!toggle||!extra)return ()=>{};
 const doc=root.ownerDocument||root,win=doc.defaultView;
 if(!win)return ()=>{};
 let timer,dead=false;
 const quiet=()=>win.matchMedia?.('(prefers-reduced-motion: reduce)').matches||doc.documentElement.dataset.reducedMotion==='true';
 function settle(open){
  extra.classList.toggle('is-expanded',open);extra.inert=!open;
  extra.setAttribute('aria-hidden',String(!open));toggle.setAttribute('aria-expanded',String(open));
  toggle.textContent=open?'收起其余记录 ↑':`展开全部${toggle.dataset.total}条记录（还有${toggle.dataset.extra}条） ↓`;
  section.dataset.activityExpanded=String(open);
 }
 settle(extra.dataset.activitySelectedExtra==='true'||section.dataset.activityExpanded==='true');
 function click(){
  if(dead)return;
  const open=toggle.getAttribute('aria-expanded')!=='true';
  win.clearTimeout(timer);
  if(!open&&extra.contains(doc.activeElement))toggle.focus({preventScroll:true});
  extra.style.setProperty('--activity-drawer-duration',quiet()?'0ms':open?'520ms':'380ms');
  settle(open);
  extra.dataset.activityAnimating='true';
  timer=win.setTimeout(()=>{if(!dead)delete extra.dataset.activityAnimating;},quiet()?0:open?520:380);
 }
 toggle.addEventListener('click',click);
 return ()=>{dead=true;toggle.removeEventListener('click',click);win.clearTimeout(timer);delete extra.dataset.activityAnimating;extra.style.removeProperty('--activity-drawer-duration');};
}
