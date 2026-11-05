// One reflection on an existing main-page surface. Delegated pointer events
// survive business rerenders; frames run only while a new position settles.
const TARGETS=[
 '#route-view #chapter-overview .approval-card',
 '#route-view #chapter-overview .stream-agent-list > *',
 '#route-view #chapter-workflows .workflow-scene-frame',
 '#route-view #chapter-projects .night-project-row',
 '#route-view #chapter-approvals .night-review-row',
 '#route-view #chapter-artifacts .night-file-ledger-row',
 '#route-view #chapter-activity .night-event-trigger',
 '#route-view #chapter-library .library-atlas-entry',
 '#route-view #chapter-settings .dynamic-setting-card',
 '#route-view #chapter-agents .night-agent-image'
].join(',');
const ACTIVE='data-xdr-light-active';
const X='--xdr-light-x',Y='--xdr-light-y';
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));

export function mountXdrSurfaceLight(root=document){
 const doc=root.ownerDocument||root,win=doc.defaultView,html=doc.documentElement;
 if(!win?.matchMedia||!win.requestAnimationFrame||!root.addEventListener)return()=>{};
 const reduced=win.matchMedia('(prefers-reduced-motion: reduce)');
 const precise=win.matchMedia('(hover: hover) and (pointer: fine)');
 const owned=new Map();
 let active=null,frame=0,dead=false,x=0,y=0,targetX=0,targetY=0,lastTime=0;
 const allowed=()=>!dead&&!doc.hidden&&html.dataset.displayMode==='dynamic'&&precise.matches&&!reduced.matches&&html.dataset.reducedMotion!=='true'&&!html.hasAttribute('data-detail-page')&&html.dataset.inspectorOpen!=='true'&&!doc.querySelector('dialog[open]');
 function cancel(){if(frame)win.cancelAnimationFrame(frame);frame=0;lastTime=0;}
 function clear(){cancel();active?.removeAttribute(ACTIVE);active=null;}
 function remember(surface){
  if(owned.has(surface))return;
  owned.set(surface,{active:surface.getAttribute(ACTIVE),x:surface.style.getPropertyValue(X),y:surface.style.getPropertyValue(Y),xp:surface.style.getPropertyPriority?.(X)||'',yp:surface.style.getPropertyPriority?.(Y)||''});
 }
 function paint(){
  active.style.setProperty(X,`${x.toFixed(2)}px`);
  active.style.setProperty(Y,`${y.toFixed(2)}px`);
 }
 function settle(time){
  frame=0;
  if(!active||!allowed()||!root.contains(active)||active.closest('[hidden],[inert]')){clear();return;}
  const dt=lastTime&&Number.isFinite(time)?clamp(time-lastTime,0,64):1000/60;lastTime=Number.isFinite(time)?time:0;
  const amount=1-Math.pow(.78,dt/(1000/60));
  x+=(targetX-x)*amount;y+=(targetY-y)*amount;
  if(Math.abs(targetX-x)<.25&&Math.abs(targetY-y)<.25){x=targetX;y=targetY;paint();return;}
  paint();frame=win.requestAnimationFrame(settle);
 }
 function targetFor(node){
  let surface=node?.closest?.(TARGETS);
  if(!surface||!root.contains(surface)||surface.closest('#detail-page,#detail-dialog,[hidden],[inert]'))return null;
  // The nearest card owns the light; a surrounding board never inherits it.
  return surface;
 }
 function move(event){
  if(event.pointerType!=='mouse'||event.isPrimary===false||!allowed()){clear();return;}
  const surface=targetFor(event.target);
  if(!surface){clear();return;}
  const rect=surface.getBoundingClientRect();
  if(!rect.width||!rect.height||!Number.isFinite(event.clientX)||!Number.isFinite(event.clientY)){clear();return;}
  const nextX=clamp(event.clientX-rect.left,0,rect.width),nextY=clamp(event.clientY-rect.top,0,rect.height);
  if(surface!==active){
   clear();remember(surface);active=surface;x=targetX=nextX;y=targetY=nextY;
   paint();surface.setAttribute(ACTIVE,'true');return;
  }
  targetX=nextX;targetY=nextY;
  if(!frame&&(Math.abs(targetX-x)>=.25||Math.abs(targetY-y)>=.25))frame=win.requestAnimationFrame(settle);
 }
 function leave(event){if(active&&!active.contains(event.relatedTarget))clear();}
 function sync(){if(!allowed()||(active&&(!root.contains(active)||active.closest('[hidden],[inert]'))))clear();}
 root.addEventListener('pointermove',move,{passive:true});
 root.addEventListener('pointerout',leave,{passive:true});
 root.addEventListener('pointercancel',clear,{passive:true});
 win.addEventListener('blur',clear);
 win.addEventListener('pagehide',clear);
 win.addEventListener('scroll',clear,{passive:true});
 doc.addEventListener('visibilitychange',sync);
 reduced.addEventListener('change',sync);precise.addEventListener('change',sync);
 const preferences=win.MutationObserver?new win.MutationObserver(sync):null;
 preferences?.observe(html,{attributes:true,attributeFilter:['data-reduced-motion','data-display-mode','data-detail-page','data-inspector-open']});
 const routeView=root.matches?.('#route-view')?root:root.querySelector('#route-view');
 if(routeView)preferences?.observe(routeView,{attributes:true,attributeFilter:['hidden','inert']});
 return()=>{
  if(dead)return;dead=true;clear();preferences?.disconnect();
  root.removeEventListener('pointermove',move);root.removeEventListener('pointerout',leave);root.removeEventListener('pointercancel',clear);
  win.removeEventListener('blur',clear);win.removeEventListener('pagehide',clear);win.removeEventListener('scroll',clear);doc.removeEventListener('visibilitychange',sync);
  reduced.removeEventListener('change',sync);precise.removeEventListener('change',sync);
  for(const [surface,prior]of owned){
   if(prior.active===null)surface.removeAttribute(ACTIVE);else surface.setAttribute(ACTIVE,prior.active);
   if(prior.x)surface.style.setProperty(X,prior.x,prior.xp);else surface.style.removeProperty(X);
   if(prior.y)surface.style.setProperty(Y,prior.y,prior.yp);else surface.style.removeProperty(Y);
  }
  owned.clear();
 };
}
