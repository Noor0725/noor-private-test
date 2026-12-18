import {withMotionStyleFrame} from './motion-style-batch.js';
// Native wheel/touch scrolling and one decorative frame clock. Only an explicit
// chapter navigation animates position; user input always interrupts that journey.
export function mountDynamicScroll(root,{ticker=null}={}){
 const win=root.ownerDocument.defaultView,doc=root.ownerDocument,html=doc.documentElement;
 const reduced=win.matchMedia('(prefers-reduced-motion: reduce)'),touch=win.matchMedia('(pointer: coarse)');
 const desk=doc.querySelector('#control-screen');
 const subscribers=new Set(),cleanups=[];
 let frame=0,disposed=false,locked=false,menuLocked=false,previousOverflow='',journey=null;
 const quiet=()=>reduced.matches||html.dataset.reducedMotion==='true';
 const listen=(target,type,fn,opts)=>{target.addEventListener(type,fn,opts);cleanups.push(()=>target.removeEventListener(type,fn,opts));};
 function tick(time){
  if(ticker&&!frame&&!journey)return;
  frame=0;if(disposed||doc.hidden||root.hidden)return;
  const now=ticker?time*1000:time;
  if(journey){if(journey.start===null)journey.start=now;const p=Math.min(1,(now-journey.start)/(journey.duration*1000));win.scrollTo({top:journey.from+(journey.top-journey.from)*chapterEase(p),behavior:'instant'});if(p===1)finishJourney();}
  // The desk holds the exposed hero at a fixed scroll position. Sampling the
  // buried scroll effects would force a style flush on every curtain frame.
  const phase=desk?.dataset.controlPhase;
  if(phase!=='opening'&&phase!=='closing'){
   withMotionStyleFrame(()=>{for(const fn of subscribers)fn(time);});
  }
  if(journey)request();
 }
 function request(){if(!disposed&&!frame&&!doc.hidden)frame=ticker?1:win.requestAnimationFrame(tick);}
 function finishJourney(){const done=journey?.onComplete;journey=null;delete html.dataset.chapterJump;done?.();}
 function cancelMomentum(){journey=null;delete html.dataset.chapterJump;request();}
 function scrollTo(top,{duration=.9,onComplete}={}){
  syncLock();cancelMomentum();
  if(quiet()){win.scrollTo({top,behavior:'instant'});onComplete?.();return;}
  top=Math.max(0,Math.min(top,Math.max(0,doc.documentElement.scrollHeight-win.innerHeight)));
  journey={top,from:win.scrollY,start:null,duration,onComplete};html.dataset.chapterJump='true';
  request();
 }
 function configure(){
  cancelMomentum();
  // Wheel and touch stay browser-native; only explicit chapter navigation animates.
  html.dataset.scrollEngine='native';
  request();
 }
 // A locked document keeps its scrollbar gutter to hold the page still.
 // A top-layer inspector aligns to the window, including that empty strip.
 function alignInspector(){
  if(!locked)return;
  const panel=doc.querySelector('#detail-dialog.noor-inspector[open]');
  if(!panel)return;
  const gutter=Math.max(0,win.innerWidth-html.getBoundingClientRect().width);
  panel.style.setProperty('--inspector-gutter',gutter+'px');
 }
 function syncLock(){
  const menuNext=Boolean(doc.querySelector('.stream-nav [data-stream-menu][aria-expanded=true]'));
  if(menuNext!==menuLocked){
   menuLocked=menuNext;cancelMomentum();
   if(menuLocked)doc.addEventListener('wheel',blockMenuScroll,{passive:false});
   else doc.removeEventListener('wheel',blockMenuScroll);
  }
  // The workflow modal contains its own scrolling. Changing root overflow
  // unpins its sticky WebGL canvas and stops the opening animation offscreen.
  const next=!doc.querySelector('#workflow-case-dialog')?.open&&Boolean(doc.querySelector('dialog[open]'));
  if(next===locked)return;
  cancelMomentum();locked=next;
  if(next){previousOverflow=html.style.overflow;html.style.overflow='hidden';html.dataset.scrollLocked='true';alignInspector();}
  else{html.style.overflow=previousOverflow;delete html.dataset.scrollLocked;}
  request();
 }
 const blockMenuScroll=e=>{
  if(!menuLocked||e.target?.closest?.('#stream-menu'))return;
  if(e.type==='keydown'&&!['ArrowDown','ArrowUp','PageDown','PageUp','Home','End',' '].includes(e.key))return;
  if(e.cancelable)e.preventDefault();
 };

 listen(doc,'keydown',blockMenuScroll);
 const prefs=new MutationObserver(configure);prefs.observe(html,{attributes:true,attributeFilter:['data-reduced-motion']});
 const deskPhase=new MutationObserver(request);
 if(desk)deskPhase.observe(desk,{attributes:true,attributeFilter:['data-control-phase']});
 const locks=new MutationObserver(syncLock);locks.observe(root,{attributes:true,subtree:true,attributeFilter:['aria-expanded','data-settings-open']});
 for(const dialog of doc.querySelectorAll('dialog'))locks.observe(dialog,{attributes:true,attributeFilter:['open']});
 const size=new ResizeObserver(request);size.observe(root);
 listen(win,'resize',alignInspector,{passive:true});
 listen(win,'wheel',()=>{if(journey)cancelMomentum();request();},{passive:true});listen(win,'touchstart',cancelMomentum,{passive:true});listen(win,'scroll',request,{passive:true});listen(win,'resize',request,{passive:true});
 listen(doc,'visibilitychange',()=>{cancelMomentum();request();});
 listen(doc,'pointerdown',cancelMomentum,true);listen(doc,'focusin',cancelMomentum,true);
 listen(win,'hashchange',cancelMomentum);listen(win,'popstate',cancelMomentum);
 listen(doc,'keydown',e=>{if(['Tab','Escape','ArrowDown','ArrowUp','PageDown','PageUp','Home','End',' '].includes(e.key))cancelMomentum();},true);
 listen(reduced,'change',configure);listen(touch,'change',configure);
 if(ticker)ticker.add(tick,false,true);
 configure();syncLock();
 return {
  subscribe(fn){subscribers.add(fn);request();return()=>subscribers.delete(fn);},request,cancelMomentum,scrollTo,syncLock,
  dispose(){if(disposed)return;disposed=true;if(ticker)ticker.remove(tick);else win.cancelAnimationFrame(frame);prefs.disconnect();deskPhase.disconnect();locks.disconnect();size.disconnect();cleanups.forEach(fn=>fn());doc.removeEventListener('wheel',blockMenuScroll);subscribers.clear();if(locked)html.style.overflow=previousOverflow;delete html.dataset.scrollLocked;delete html.dataset.scrollEngine;delete html.dataset.chapterJump;journey=null;}
 };
}

// Cubic-bezier(.22,1,.36,1) for deliberate chapter navigation only.
export function chapterEase(t){if(t<=0)return 0;if(t>=1)return 1;let lo=0,hi=1,u=t;for(let i=0;i<16;i++){u=(lo+hi)/2;const x=3*(1-u)*(1-u)*u*.22+3*(1-u)*u*u*.36+u*u*u;if(x<t)lo=u;else hi=u;}return 1-Math.pow(1-u,3);}
