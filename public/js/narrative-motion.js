import {mountCinematicAtmosphere} from './cinematic-atmosphere.js';
import {createScrollGeometry} from './scroll-geometry.js';
import {openingKineticValues} from './opening-kinetic.js';
import {createMotionStyleBatch} from './motion-style-batch.js';
// Natural document scrolling drives the decorative layers only. Business
// headings, forms, cards and the media control rows keep their layout geometry.
const clamp=value=>Math.max(0,Math.min(1,value));
const ease=value=>value*value*(3-2*value);
export function mountNarrativeMotion(root,onChapter,clock){
 const stopCinematic=mountCinematicAtmosphere(root,clock);
 const chapters=[...root.querySelectorAll('.dynamic-chapter')];
 const opening=root.querySelector('[data-narrative-opening]');
 const openingStage=opening?.querySelector('.narrative-opening-sticky');
 // The full-bleed opening only moves the title, signature and film. Keep
 // changing variables on those layers, not every descendant of the chapter.
 const title=opening?.querySelector('.narrative-backtype');
 const film=opening?.querySelector('.narrative-hero-film video');
 const signature=opening?.querySelector('.opening-gesture');
 const fullBleed=Boolean(title&&film&&signature&&opening.querySelector('.opening-footer'));
 const speed=!fullBleed&&opening?.querySelector('[data-opening-velocity]');
 const counter=!fullBleed&&opening?.querySelector('[data-opening-frame]');
 const statement=root.querySelector('[data-narrative-statement]');
 const lines=[...root.querySelectorAll('[data-statement-line],.demo-english > span,.narrative-backtype > .chapter-hero-title,.narrative-chapter-word.chapter-hero-title')];
 const collage=root.querySelector('[data-narrative-collage]');
 const water=root.querySelector('[data-water-journey]');
 const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
 const coarse=window.matchMedia('(pointer: coarse)');
 const compact=window.matchMedia('(max-width: 999px), (max-height: 699px), (pointer: coarse)');
 let frame=0,disposed=false,held=false,lastTop=null,lastTime=0,velocity=0;const makeBatch=createMotionStyleBatch();
 const lineStarts=new Map(),lineGroups=new Map();
 for(const line of lines){const group=line.parentElement||line;if(!lineGroups.has(group))lineGroups.set(group,[]);lineGroups.get(group).push(line);}
 const geometry=createScrollGeometry([...chapters,...lines,opening,openingStage,statement,collage,water],{request:schedule});
 // A touch screen is not a request to disable motion. Compact layouts use
 // the same native scroll clock, with a smaller scale and no inner zoom.
 const quiet=()=>reduced.matches||document.documentElement.dataset.reducedMotion==='true';
 function update(){
  frame=0;if(disposed||document.hidden)return;
  if(document.documentElement.dataset.inspectorOpen==='true')return;
  const scrollY=window.scrollY;geometry.measure(scrollY);
  const height=window.innerHeight||800,noMotion=quiet(),batch=makeBatch(),textUpdates=[];let active=chapters[0];
  const positions=chapters.map(section=>({section,rect:geometry.rect(section,scrollY)}));
  for(const {section,rect} of positions)if(rect.top<=Math.min(160,height*.24))active=section;
  const reduceOnly=reduced.matches||document.documentElement.dataset.reducedMotion==='true';
  for(const {section,rect} of positions){
   if(fullBleed&&section.dataset.chapter==='overview')continue;
   const progress=clamp((height-rect.top)/(height+rect.height));
   batch.set(section,'--chapter-progress',progress.toFixed(3));
   batch.set(section,'--atmosphere-shift',`${reduceOnly?0:((progress-.5)*(coarse.matches?24:60)).toFixed(2)}px`);
  }
  if(opening){
   const rect=geometry.rect(opening,scrollY);
   // The compact sticky stage uses svh, so browser toolbar resizing must not
   // change the distance of an already-started opening gesture.
   const stageHeight=compact.matches?(geometry.rect(openingStage,scrollY)?.height||height):height;
   const scrollDistance=rect.height>stageHeight+1?rect.height-stageHeight:compact.matches?stageHeight*.65:1;
   const progress=noMotion?0:ease(clamp(-rect.top/Math.max(1,scrollDistance)));
   // One shared clock drives decoration, including a real scroll-speed readout.
   // Focus / pointer interaction holds media geometry while it is being used.
   const now=performance.now(),visible=rect.bottom>0&&rect.top<height;
   // Scrolling can finish the ink early. CSS runs the signature and the two
   // tracks in sequence on first paint, even while the workspace is loading.
   if(opening.dataset.signatureComplete!=='true'&&((!held&&progress>=.78)||noMotion))opening.dataset.signatureComplete='true';
   batch.set(opening,'--overview-loop-state',visible?'running':'paused');
   const values=openingKineticValues(progress,{compact:compact.matches});
   // Holding the film geometry must not hold the type behind it. These two
   // text offsets keep following scroll while playback controls have focus.
   if(fullBleed){
    if(!held||noMotion){
     batch.set(title,'--opening-progress',values['--opening-progress']);
     batch.set(film,'--opening-inner-zoom',values['--opening-inner-zoom']);
     for(const key of ['--opening-progress','--opening-draw','--opening-gesture-opacity'])batch.set(signature,key,values[key]);
    }
   }else for(const [key,value] of Object.entries(values)){
    if(!held||noMotion||key==='--opening-control-x'||key==='--opening-archive-x')batch.set(opening,key,value);
   }
   if(speed||counter){
    const delta=lastTop===null?0:Math.abs(rect.top-lastTop),dt=Math.max(8,now-lastTime);
    velocity=visible&&!noMotion?(velocity*.7+Math.min(9999,delta*1000/dt)*.3):0;
    lastTop=rect.top;lastTime=now;
    const speedText=`SCROLL // ${velocity.toFixed(1).padStart(5,'0')} PX/S`;
    const countText=`SCROLL FRAME // ${String(Math.round(1+progress*83)).padStart(3,'0')}—084`;
    if(speed&&speed.textContent!==speedText)textUpdates.push([speed,speedText]);
    if(counter&&counter.textContent!==countText)textUpdates.push([counter,countText]);
    if(speed&&!coarse.matches&&visible&&!noMotion&&velocity>.2)clock?.request();
   }
  }
  // Existing complete line nodes are the animation unit: no split text,
  // masks, per-character spans or font-dependent character measurements.
  const lineTime=performance.now(),lineDelays=new Map();let entering=false;
  // Group the existing spans by their title, then by actual layout row. An
  // inline pair on mobile remains one phase; distinct rows arrive 160ms apart.
  for(const group of lineGroups.values()){
   const rows=group.map(line=>({line,top:geometry.rect(line,scrollY).top})).sort((a,b)=>a.top-b.top);
   let previousTop=null,row=0;
   for(const {line,top} of rows){if(previousTop!==null&&Math.abs(top-previousTop)>2)row++;lineDelays.set(line,row*160);previousTop=top;}
  }
  for(const line of lines){
   const rect=geometry.rect(line,scrollY),visible=rect.bottom>0&&rect.top<height*.92;
   if(reduceOnly||!visible)lineStarts.delete(line);
   if(!reduceOnly&&visible&&!lineStarts.has(line))lineStarts.set(line,lineTime+lineDelays.get(line));
   // A deep link lands at a fully scrolled position. Give that complete line
   // the same gentle arrival as a line reached by scrolling; adjacent spans
   // on one visual row start together. No timer or independent ticker lives on.
   const arrival=reduceOnly?1:visible?ease(clamp((lineTime-lineStarts.get(line))/900)):1;
   const amount=reduceOnly?1:ease(clamp((height*.92-rect.top)/(height*.38)))*(.12+.88*arrival);
   batch.set(line,'--line-light',amount.toFixed(3));
   if(!reduceOnly&&visible&&arrival<1)entering=true;
  }
  if(entering)schedule();
  if(collage){
   const rect=geometry.rect(collage,scrollY);
   const amount=noMotion?1:clamp((height*.5-rect.top)/Math.max(height,rect.height*.45));
   batch.set(collage,'--collage-light',amount.toFixed(3));
  }
  if(water){
   const rect=geometry.rect(water,scrollY);
   const progress=clamp(-rect.top/Math.max(1,rect.height-height));
   const open=reduceOnly?1:ease(clamp(progress/.58));
   const exit=reduceOnly?0:ease(clamp((progress-.66)/.34));
   batch.set(water,'--water-open',open.toFixed(3));
   batch.set(water,'--water-exit',exit.toFixed(3));
   batch.set(water,'--water-scale',(reduceOnly?1:.64+open*.36-exit*.16).toFixed(3));
   batch.set(water,'--water-lift',`${reduceOnly?0:((1-open)*28-exit*20).toFixed(2)}px`);
   const phase=progress<.24?'entry':progress<.72?'middle':'exit';
   if(water.dataset.scrollPhase!==phase)water.dataset.scrollPhase=phase;
  }
  batch.flush();for(const [node,text]of textUpdates)node.textContent=text;
  if(active)onChapter(active.dataset.chapter);
 }
 function schedule(){if(clock){clock.request();return;}if(!disposed&&!frame&&!document.hidden)frame=requestAnimationFrame(update);}
 function hold(event){held=!compact.matches&&Boolean(event.target.closest('.narrative-opening .chapter-video'));schedule();}
 const preference=new MutationObserver(()=>{geometry.invalidate();schedule();});
 preference.observe(document.documentElement,{attributes:true,attributeFilter:['data-reduced-motion','data-inspector-open']});

 root.addEventListener('pointerdown',hold,true);root.addEventListener('focusin',hold,true);
 if(!clock)window.addEventListener('scroll',schedule,{passive:true});window.addEventListener('resize',schedule,{passive:true});
 document.addEventListener('visibilitychange',schedule);reduced.addEventListener('change',schedule);coarse.addEventListener('change',schedule);
 const unsubscribe=clock?.subscribe(update);update();
 return()=>{stopCinematic();unsubscribe?.();disposed=true;cancelAnimationFrame(frame);preference.disconnect();geometry.dispose();lineStarts.clear();lineGroups.clear();root.removeEventListener('pointerdown',hold,true);root.removeEventListener('focusin',hold,true);window.removeEventListener('scroll',schedule);window.removeEventListener('resize',schedule);document.removeEventListener('visibilitychange',schedule);reduced.removeEventListener('change',schedule);coarse.removeEventListener('change',schedule);};
}
