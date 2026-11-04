import {LANDO_EXPO,flashPress} from './interaction-motion.js';
import {detailPresentation} from './detail-navigation.js';
// Presentation only: existing data and permissions remain authoritative.

export const SPRING_SMOOTH='cubic-bezier(0.22, 1, 0.36, 1)';
export function internalRoute(href){
 if(typeof href!=='string'||!href.startsWith('#/'))return null;
 const [path,query='']=href.slice(2).split('?');
 return {path:path.split('/'),q:new URLSearchParams(query),hash:href};
}
export function isInspectorRoute(route){
 return detailPresentation(route)==='inspector';
}
export function motionQuiet(doc=document){return doc.defaultView.matchMedia('(prefers-reduced-motion: reduce)').matches||doc.documentElement.dataset.reducedMotion==='true';}
export const pressFeedback=flashPress;
const arrivals=new WeakMap();
export function highlightArrival(section){
 const target=section?.querySelector('.night-review-row,.night-project-row,.night-file-ledger-row,.night-event,.night-library-portal,.night-agent-entry')||section?.querySelector('.demo-title');
 if(!target)return;arrivals.get(target)?.cancel();arrivals.delete(target);if(motionQuiet(target.ownerDocument))return;
 const animation=target.animate([{backgroundColor:'#d2c2a422',boxShadow:'inset 2px 0 #d2c2a4'},{backgroundColor:'transparent',boxShadow:'inset 0 0 transparent'}],{duration:650,easing:LANDO_EXPO});
 arrivals.set(target,animation);animation.onfinish=()=>{if(arrivals.get(target)===animation)arrivals.delete(target);};
}
// Optional for a host that actually exposes a second presentation. The current
// public showcase intentionally has one mode, so this never invents a switch.
export async function withModeCurtain(change,{doc=document}={}){
 if(motionQuiet(doc))return change();
 const curtain=doc.createElement('div');curtain.className='noor-mode-curtain';curtain.setAttribute('aria-hidden','true');
 for(let i=0;i<7;i++)curtain.append(doc.createElement('i'));
 doc.body.append(curtain);
 try{
  await Promise.all([...curtain.children].map((bar,i)=>bar.animate([{transform:'translateY(-115%) skewY(-7deg)'},{transform:'translateY(0) skewY(-7deg)'}],{duration:190,delay:i*5,easing:SPRING_SMOOTH,fill:'forwards'}).finished));
  await change();
  await Promise.all([...curtain.children].map((bar,i)=>bar.animate([{transform:'translateY(0) skewY(-7deg)'},{transform:'translateY(115%) skewY(-7deg)'}],{duration:200,delay:i*5,easing:SPRING_SMOOTH,fill:'forwards'}).finished));
 }finally{curtain.remove();}
}
export function mountRefinements(root,{setContext=()=>{}}={}){
 const doc=root.ownerDocument,win=doc.defaultView,animations=new Map();
 const nearby=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(items=>{for(const item of items)item.target.dataset.refinementNear=String(item.isIntersecting);},{rootMargin:'15% 0px'});
 for(const section of root.querySelectorAll('.demo-chapter'))nearby?.observe(section);
 const syncPills=()=>{
  let changed=false;
  for(const control of root.querySelectorAll('[data-setting-choice]')){
   const source=doc.getElementById(control.dataset.settingChoice);if(!source)continue;
   const checked=source.type==='checkbox'?String(source.checked)===control.value:source.value===control.value;
   if(control.checked!==checked){control.checked=checked;changed=true;}
  }
  // Restored preferences can arrive after the motion layer's initial frames.
  // Property assignment emits no change event; notify only the visual layer.
  if(changed)root.dispatchEvent(new win.Event('noor:settings-synced'));
 };
 const frame=win.requestAnimationFrame(syncPills);
 function toggleEvent(trigger){
  const row=trigger.closest('.night-event'),body=row.querySelector('.night-event-body'),open=trigger.getAttribute('aria-expanded')!=='true';
  const from=body.hidden?0:body.getBoundingClientRect().height;
  animations.get(body)?.cancel();animations.delete(body);doc.documentElement.dataset.disclosureAnimating='true';body.hidden=false;
  trigger.setAttribute('aria-expanded',String(open));row.classList.toggle('is-open',open);
  trigger.querySelector('.night-event-toggle').innerHTML=(open?'收起记录':'展开记录')+' <span aria-hidden="true">＋</span>';
  if(!open&&body.contains(doc.activeElement))trigger.focus({preventScroll:true});
  const expanded=body.scrollHeight;
  const finish=()=>{body.hidden=!open;body.style.removeProperty('overflow');animations.delete(body);if(!animations.size)delete doc.documentElement.dataset.disclosureAnimating;};
  if(motionQuiet(doc))finish();else{
   body.style.overflow='hidden';const animation=body.animate([{height:from+'px',opacity:open?0:1},{height:(open?expanded:0)+'px',opacity:open?1:0}],{duration:380,easing:LANDO_EXPO});
   animations.set(body,animation);animation.onfinish=finish;
  }
  const route=internalRoute(trigger.dataset.noorRoute||trigger.getAttribute('href'));if(route){if(open)route.q.set('selected',row.dataset.eventId);else route.q.delete('selected');const next='#/activity'+(route.q.size?'?'+route.q:'');setContext(next);}
 }
 const click=event=>{const trigger=event.target.closest('.night-event-trigger');if(!trigger||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;event.preventDefault();pressFeedback(trigger);toggleEvent(trigger);};
 const change=event=>{const choice=event.target.closest('[data-setting-choice]');if(!choice)return;const source=doc.getElementById(choice.dataset.settingChoice);if(!source)return;if(source.type==='checkbox')source.checked=choice.value==='true';else source.value=choice.value;source.dispatchEvent(new Event('change',{bubbles:true}));syncPills();};
 const key=event=>{if(event.key==='Escape'){const help=event.target.closest('.setting-help[open]');if(help){help.open=false;help.querySelector('summary').focus();event.stopPropagation();}}};
 const outside=event=>{for(const help of root.querySelectorAll('.setting-help[open]'))if(!help.contains(event.target))help.open=false;};
 root.addEventListener('click',click);root.addEventListener('change',change);root.addEventListener('keydown',key);doc.addEventListener('pointerdown',outside);
 return()=>{delete doc.documentElement.dataset.disclosureAnimating;nearby?.disconnect();win.cancelAnimationFrame(frame);for(const [body,animation]of animations){animation.cancel();body.style.removeProperty('overflow');}root.removeEventListener('click',click);root.removeEventListener('change',change);root.removeEventListener('keydown',key);doc.removeEventListener('pointerdown',outside);};
}
