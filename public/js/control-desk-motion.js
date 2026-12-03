import {createCurtainMotion,curtainClip} from './curved-curtain.js';
// The same desk moves to a viewport layer while its edge crosses the film.
// A marker retains its place in the scrollable Overview chapter.
const clamp=value=>Math.min(1,Math.max(0,value));
const ease=value=>1-(1-clamp(value))**3;
const groupClasses=['.cc-top','.cc-kpis','.cc-main'];
export function createControlDeskMotion(section){
 const doc=section.ownerDocument,win=doc.defaultView;
 const reduced=win.matchMedia('(prefers-reduced-motion: reduce)');
 const quiet=()=>reduced.matches||doc.documentElement.dataset.reducedMotion==='true'||doc.hidden;
 const motion=createCurtainMotion(win);
 let complete=null,listeners=null,preferences=null,marker=null,posedTop=0,mask=0,groups=[0,0,0],nodes=[];
 section.dataset.controlPhase='closed';
 const changing=()=>['opening','closing'].includes(section.dataset.controlPhase);
 function paint(previous,nativeClip){
  if(!nativeClip)section.style.setProperty('clip-path',curtainClip(mask));
  nodes.forEach((node,i)=>{
   if(node&&previous[i]!==groups[i]){
    node.style.opacity=String(groups[i]);
    node.style.translate=`0 ${(1-groups[i])*10}px`;
   }
  });
 }
 function stop(){
  motion.cancel();
  listeners?.abort();listeners=null;
  preferences?.disconnect();preferences=null;
 }
 function finish(open){
  const callback=complete;complete=null;stop();
  const focused=doc.activeElement;
  const restoreFocus=open&&focused&&section.contains(focused);
  if(marker){marker.replaceWith(section);marker=null;}
  section.dataset.controlPhase=open?'open':'closed';
  mask=open?1:0;groups.fill(mask);
  section.style.removeProperty('clip-path');
  nodes.forEach(node=>{
   node?.style.removeProperty('opacity');
   node?.style.removeProperty('translate');
  });
  nodes=[];
  if(open){
   const top=win.scrollY+section.getBoundingClientRect().top-posedTop;
   win.scrollTo({top,left:win.scrollX,behavior:'instant'});
   if(restoreFocus&&doc.activeElement!==focused)focused.focus({preventScroll:true});
  }
  callback?.();
 }
 function run(open,{home,immediate=false,onFinish,startedAt=win.performance.now()}={}){
  const phase=section.dataset.controlPhase;
  if(!immediate&&phase===(open?'opening':'closing'))return;
  const wasChanging=changing();stop();complete=onFinish;
  if(!wasChanging)posedTop=open?0:Math.min(0,section.getBoundingClientRect().top);

  if(!wasChanging&&!immediate&&!quiet()){
   marker=doc.createComment('control-screen');
   section.before(marker);
   doc.body.append(section);
  }
  section.dataset.controlPhase=open?'opening':'closing';
  section.scrollTop=-posedTop;
  if(home)win.scrollTo({top:home.top,left:home.left,behavior:'instant'});
  if(immediate||quiet()){finish(open);return;}
  const fromGroups=groups.slice();
  if(!wasChanging){
   nodes=groupClasses.map(selector=>section.querySelector(selector));
   paint([]);
  }
  listeners=new AbortController();
  const opts={capture:true,signal:listeners.signal};
  // Keep the exposed chapter at its saved position until the moving surface lands.
  const holdScroll=event=>{if(event.cancelable)event.preventDefault();};
  for(const event of ['wheel','touchmove'])win.addEventListener(event,holdScroll,{...opts,passive:false});
  const preference=()=>{if(quiet())finish(open);};
  doc.addEventListener('visibilitychange',preference,opts);reduced.addEventListener('change',preference,opts);
  preferences=new win.MutationObserver(preference);preferences.observe(doc.documentElement,{attributes:true,attributeFilter:['data-reduced-motion']});
  motion.run({target:section,opening:open,startedAt,from:mask,paint(value,t,nativeClip){
   mask=value;
   const previous=groups;
   groups=fromGroups.map((from,i)=>open?from+(1-from)*ease((t-.10-i*.075)/.75):from*(1-ease((t-(2-i)*.055)/.58)));
   paint(previous,nativeClip);
  },finish:()=>finish(open)});
 }
 return {run};
}
