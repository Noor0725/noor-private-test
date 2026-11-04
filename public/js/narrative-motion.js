import {createScrollGeometry} from './scroll-geometry.js';
import {openingKineticValues} from './opening-kinetic.js';
import {createMotionStyleBatch} from './motion-style-batch.js';
// Natural document scrolling drives the decorative layers only. Business
// headings, forms, cards and the media control rows keep their layout geometry.
const clamp=value=>Math.max(0,Math.min(1,value));
const ease=value=>value*value*(3-2*value);
export function mountNarrativeMotion(root,onChapter,clock){
 const chapters=[...root.querySelectorAll('.dynamic-chapter')];
 const opening=root.querySelector('[data-narrative-opening]');
 const statement=root.querySelector('[data-narrative-statement]');
 const lines=[...root.querySelectorAll('[data-statement-line],.demo-english > span')];
 const collage=root.querySelector('[data-narrative-collage]');
 const water=root.querySelector('[data-water-journey]');
 const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
 const coarse=window.matchMedia('(pointer: coarse)');
 let frame=0,disposed=false,held=false,lastTop=null,lastTime=0,velocity=0;const makeBatch=createMotionStyleBatch();
 const geometry=createScrollGeometry([...chapters,...lines,opening,statement,collage,water],{request:schedule});
 const quiet=()=>reduced.matches||coarse.matches||document.documentElement.dataset.reducedMotion==='true';
 function update(){
  frame=0;if(disposed||document.hidden)return;
  if(document.documentElement.dataset.inspectorOpen==='true')return;
  const scrollY=window.scrollY;geometry.measure(scrollY);
  const height=window.innerHeight||800,noMotion=quiet(),batch=makeBatch(),textUpdates=[];let active=chapters[0];
  const positions=chapters.map(section=>({section,rect:geometry.rect(section,scrollY)}));
  for(const {section,rect} of positions)if(rect.top<=Math.min(160,height*.24))active=section;
  const reduceOnly=reduced.matches||document.documentElement.dataset.reducedMotion==='true';
  for(const {section,rect} of positions){
   const progress=clamp((height-rect.top)/(height+rect.height));
   batch.set(section,'--chapter-progress',progress.toFixed(3));
   batch.set(section,'--atmosphere-shift',`${reduceOnly?0:((progress-.5)*(coarse.matches?24:60)).toFixed(2)}px`);
  }
  if(opening){
   const rect=geometry.rect(opening,scrollY);
   const progress=noMotion?0:ease(clamp(-rect.top/Math.max(1,rect.height-height)));
   // One shared clock drives decoration, including a real scroll-speed readout.
   // Focus / pointer interaction holds media geometry while it is being used.
   const now=performance.now(),visible=rect.bottom>0&&rect.top<height;
   const delta=lastTop===null?0:Math.abs(rect.top-lastTop),dt=Math.max(8,now-lastTime);
   velocity=visible&&!noMotion?(velocity*.7+Math.min(9999,delta*1000/dt)*.3):0;
   lastTop=rect.top;lastTime=now;
   if(!held||noMotion){
    const values=openingKineticValues(progress);
    for(const [key,value] of Object.entries(values))batch.set(opening,key,value);
   }
   const speed=opening.querySelector('[data-opening-velocity]'),counter=opening.querySelector('[data-opening-frame]');
   const speedText=`SCROLL // ${velocity.toFixed(1).padStart(5,'0')} PX/S`;
   const countText=`SCROLL FRAME // ${String(Math.round(1+progress*83)).padStart(3,'0')}—084`;
   if(speed&&speed.textContent!==speedText)textUpdates.push([speed,speedText]);
   if(counter&&counter.textContent!==countText)textUpdates.push([counter,countText]);
   if(visible&&!noMotion&&velocity>.2)clock?.request();
  }
  // Existing complete line nodes are the animation unit: no split text,
  // masks, per-character spans or font-dependent character measurements.
  for(const line of lines){
   const rect=geometry.rect(line,scrollY);
   const amount=reduceOnly?1:ease(clamp((height*.92-rect.top)/(height*.38)));
   batch.set(line,'--line-light',amount.toFixed(3));
  }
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
 function hold(event){held=Boolean(event.target.closest('.narrative-opening .chapter-video'));schedule();}
 const preference=new MutationObserver(()=>{geometry.invalidate();schedule();});
 preference.observe(document.documentElement,{attributes:true,attributeFilter:['data-reduced-motion','data-inspector-open']});

 root.addEventListener('pointerdown',hold,true);root.addEventListener('focusin',hold,true);
 if(!clock)window.addEventListener('scroll',schedule,{passive:true});window.addEventListener('resize',schedule,{passive:true});
 document.addEventListener('visibilitychange',schedule);reduced.addEventListener('change',schedule);coarse.addEventListener('change',schedule);
 const unsubscribe=clock?.subscribe(update);update();
 return()=>{unsubscribe?.();disposed=true;cancelAnimationFrame(frame);preference.disconnect();geometry.dispose();root.removeEventListener('pointerdown',hold,true);root.removeEventListener('focusin',hold,true);window.removeEventListener('scroll',schedule);window.removeEventListener('resize',schedule);document.removeEventListener('visibilitychange',schedule);reduced.removeEventListener('change',schedule);coarse.removeEventListener('change',schedule);};
}
