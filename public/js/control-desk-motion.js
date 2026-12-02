import {curtainClip,curtainDuration,curtainProgress} from './curved-curtain.js';
// The same desk moves to a viewport layer while its edge crosses the film.
// A marker retains its place in the scrollable Overview chapter.
const clamp=value=>Math.min(1,Math.max(0,value));
const ease=value=>1-(1-clamp(value))**3;
const groupNames=['top','kpis','main'];
export function createControlDeskMotion(section){
 const doc=section.ownerDocument,win=doc.defaultView;
 const reduced=win.matchMedia('(prefers-reduced-motion: reduce)');
 const quiet=()=>reduced.matches||doc.documentElement.dataset.reducedMotion==='true'||doc.hidden;
 let frame=0,complete=null,listeners=null,preferences=null,marker=null,posedTop=0,mask=0,groups=[0,0,0];
 section.dataset.controlPhase='closed';
 const changing=()=>['opening','closing'].includes(section.dataset.controlPhase);
 function paint(){
  section.style.setProperty('--cc-clip',curtainClip(mask));
  section.style.setProperty('--cc-reveal',String(mask));
  groupNames.forEach((name,i)=>section.style.setProperty('--cc-show-'+name,String(groups[i])));
 }
 function stop(){
  win.cancelAnimationFrame(frame);frame=0;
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
  for(const key of ['--cc-clip','--cc-reveal',...groupNames.map(name=>'--cc-show-'+name)])section.style.removeProperty(key);
  if(open){
   const top=win.scrollY+section.getBoundingClientRect().top-posedTop;
   win.scrollTo({top,left:win.scrollX,behavior:'instant'});
   if(restoreFocus&&doc.activeElement!==focused)focused.focus({preventScroll:true});
  }
  callback?.();
 }
 function run(open,{home,immediate=false,onFinish}={}){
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
  const fromMask=mask,fromGroups=groups.slice();
  const distance=open?1-Math.min(mask,...groups):Math.max(mask,...groups);
  if(distance<.001){finish(open);return;}
  const duration=curtainDuration(open)*distance,start=win.performance.now();
  const tick=now=>{
   const t=clamp((now-start)/duration);
   if(t>=1){finish(open);return;}
   mask=curtainProgress(t,open,fromMask);
   groups=fromGroups.map((from,i)=>open?from+(1-from)*ease((t-.10-i*.075)/.75):from*(1-ease((t-(2-i)*.055)/.58)));
   paint();frame=win.requestAnimationFrame(tick);
  };
  listeners=new AbortController();const opts={capture:true,passive:true,signal:listeners.signal};
  // Native scrolling and business controls take precedence over an unfinished reveal.
  const settle=()=>finish(open);
  for(const event of ['wheel','touchmove','resize'])win.addEventListener(event,settle,opts);
  section.addEventListener('pointerdown',event=>{if(!event.target.closest('[data-action="close-control"]'))settle();},opts);
  doc.addEventListener('keydown',event=>{if(['Tab','PageUp','PageDown','Home','End','ArrowUp','ArrowDown'].includes(event.key))settle();},opts);
  const preference=()=>{if(quiet())settle();};
  doc.addEventListener('visibilitychange',preference,opts);reduced.addEventListener('change',preference,opts);
  preferences=new win.MutationObserver(preference);preferences.observe(doc.documentElement,{attributes:true,attributeFilter:['data-reduced-motion']});
  tick(start);
 }
 return {run};
}
