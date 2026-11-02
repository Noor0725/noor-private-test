import Lenis from './vendor/lenis-1.3.27/lenis.js';

// One document engine / one visual frame clock, disposed with each route render.
// Touch retains the browser's own inertia. No video seek is part of this clock.
export function mountDynamicScroll(root,{Engine=Lenis,ticker=null}={}){
 const win=root.ownerDocument.defaultView,doc=root.ownerDocument,html=doc.documentElement;
 const reduced=win.matchMedia('(prefers-reduced-motion: reduce)'),touch=win.matchMedia('(pointer: coarse)');
 const subscribers=new Set(),cleanups=[];
 let engine=null,frame=0,disposed=false,locked=false,previousOverflow='',pendingResize=false,journey=null;
 const quiet=()=>reduced.matches||html.dataset.reducedMotion==='true';
 const listen=(target,type,fn,opts)=>{target.addEventListener(type,fn,opts);cleanups.push(()=>target.removeEventListener(type,fn,opts));};
 const nested=node=>Boolean(node.closest?.('dialog,[role=dialog],.stream-menu-scroll,textarea,select,[contenteditable=true],[data-lenis-prevent],.text-document,.file-preview'));
 function tick(time){
  if(ticker&&!frame&&engine?.isScrolling!=='smooth'&&!journey)return;
  frame=0;if(disposed||doc.hidden)return;
  const now=ticker?time*1000:time;
  engine?.raf(now);
  if(journey&&!engine){if(journey.start===null)journey.start=now;const p=Math.min(1,(now-journey.start)/(journey.duration*1000));win.scrollTo({top:journey.from+(journey.top-journey.from)*chapterEase(p),behavior:'instant'});if(p===1)finishJourney();}
  for(const fn of subscribers)fn(time);
  if(engine?.isScrolling==='smooth'||journey)request();
  else if(pendingResize){pendingResize=false;engine?.resize();request();}
 }
 function request(){if(!disposed&&!frame&&!doc.hidden)frame=ticker?1:win.requestAnimationFrame(tick);}
 function finishJourney(){const done=journey?.onComplete;journey=null;delete html.dataset.chapterJump;done?.();}
 function cancelMomentum(){journey=null;delete html.dataset.chapterJump;engine?.scrollTo(win.scrollY,{immediate:true,force:true});request();}
 function scrollTo(top,{duration=.9,onComplete}={}){
  syncLock();cancelMomentum();
  if(quiet()){win.scrollTo({top,behavior:'instant'});onComplete?.();return;}
  top=Math.max(0,Math.min(top,Math.max(0,doc.documentElement.scrollHeight-win.innerHeight)));
  journey={top,from:win.scrollY,start:null,duration,onComplete};html.dataset.chapterJump='true';
  if(engine)engine.scrollTo(top,{force:true,duration,easing:chapterEase,onComplete:finishJourney});request();
 }
 function configure(){
  cancelMomentum();engine?.destroy();engine=null;
  if(!quiet()&&!touch.matches)engine=new Engine({
   autoRaf:false,smoothWheel:true,syncTouch:false,lerp:.085,anchors:false,
   allowNestedScroll:true,prevent:nested,stopInertiaOnNavigate:true,
   virtualScroll:({event,deltaX,deltaY})=>!event.ctrlKey&&!event.shiftKey&&Math.abs(deltaY)>Math.abs(deltaX)
  });
  html.dataset.scrollEngine=engine?'lenis':'native';
  if(locked)engine?.stop();request();
 }
 function syncLock(){
  const next=Boolean(doc.querySelector('dialog[open],.stream-nav [data-stream-menu][aria-expanded=true]'));
  if(next===locked)return;
  cancelMomentum();locked=next;
  if(next){previousOverflow=html.style.overflow;html.style.overflow='hidden';html.dataset.scrollLocked='true';engine?.stop();}
  else{html.style.overflow=previousOverflow;delete html.dataset.scrollLocked;engine?.start();}
  request();
 }
 const prefs=new MutationObserver(configure);prefs.observe(html,{attributes:true,attributeFilter:['data-reduced-motion']});
 const locks=new MutationObserver(syncLock);locks.observe(root,{attributes:true,subtree:true,attributeFilter:['aria-expanded']});
 const dialog=doc.querySelector('#detail-dialog');if(dialog)locks.observe(dialog,{attributes:true,attributeFilter:['open']});
 const size=new ResizeObserver(()=>{if(engine?.isScrolling==='smooth')pendingResize=true;else engine?.resize();request();});size.observe(root);
 listen(win,'wheel',()=>{if(journey)cancelMomentum();request();},{passive:true});listen(win,'touchstart',cancelMomentum,{passive:true});listen(win,'scroll',request,{passive:true});listen(win,'resize',request,{passive:true});
 listen(doc,'visibilitychange',()=>{cancelMomentum();request();});
 listen(doc,'pointerdown',cancelMomentum,true);listen(doc,'focusin',cancelMomentum,true);
 listen(win,'hashchange',cancelMomentum);listen(win,'popstate',cancelMomentum);
 listen(doc,'keydown',e=>{if(['Tab','Escape','ArrowDown','ArrowUp','PageDown','PageUp','Home','End',' '].includes(e.key))cancelMomentum();},true);
 listen(reduced,'change',configure);listen(touch,'change',configure);
 if(ticker)ticker.add(tick,false,true);
 configure();syncLock();
 return {
  subscribe(fn){subscribers.add(fn);request();return()=>subscribers.delete(fn);},request,cancelMomentum,scrollTo,
  dispose(){if(disposed)return;disposed=true;if(ticker)ticker.remove(tick);else win.cancelAnimationFrame(frame);engine?.destroy();prefs.disconnect();locks.disconnect();size.disconnect();cleanups.forEach(fn=>fn());subscribers.clear();if(locked)html.style.overflow=previousOverflow;delete html.dataset.scrollLocked;delete html.dataset.scrollEngine;delete html.dataset.chapterJump;journey=null;}
 };
}

// Cubic-bezier(.22,1,.36,1), shared by Lenis and the touch navigation fallback.
export function chapterEase(t){if(t<=0)return 0;if(t>=1)return 1;let lo=0,hi=1,u=t;for(let i=0;i<16;i++){u=(lo+hi)/2;const x=3*(1-u)*(1-u)*u*.22+3*(1-u)*u*u*.36+u*u*u;if(x<t)lo=u;else hi=u;}return 1-Math.pow(1-u,3);}
