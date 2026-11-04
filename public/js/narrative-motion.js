import {createScrollGeometry} from './scroll-geometry.js';
import {createMotionStyleBatch} from './motion-style-batch.js';
// Natural document scrolling drives the decorative layers only. Business
// headings, forms, cards and the media control rows keep their layout geometry.
const clamp=value=>Math.max(0,Math.min(1,value));
const ease=value=>value*value*(3-2*value);
export function mountNarrativeMotion(root,onChapter,clock){
 const chapters=[...root.querySelectorAll('.dynamic-chapter')];
 const lines=[...root.querySelectorAll('[data-statement-line],.demo-english > span')];
 const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
 const coarse=window.matchMedia('(pointer: coarse)');
 let frame=0,disposed=false;const makeBatch=createMotionStyleBatch();
 const geometry=createScrollGeometry([...chapters,...lines],{request:schedule});
 function update(){
  frame=0;if(disposed||document.hidden)return;
  if(document.documentElement.dataset.inspectorOpen==='true')return;
  const scrollY=window.scrollY;geometry.measure(scrollY);
  const height=window.innerHeight||800,batch=makeBatch();let active=chapters[0];
  const positions=chapters.map(section=>({section,rect:geometry.rect(section,scrollY)}));
  for(const {section,rect} of positions)if(rect.top<=Math.min(160,height*.24))active=section;
  const reduceOnly=reduced.matches||document.documentElement.dataset.reducedMotion==='true';
  for(const {section,rect} of positions){
   const progress=clamp((height-rect.top)/(height+rect.height));
   batch.set(section,'--chapter-progress',progress.toFixed(3));
   batch.set(section,'--atmosphere-shift',`${reduceOnly?0:((progress-.5)*(coarse.matches?24:60)).toFixed(2)}px`);
  }
  // Existing complete line nodes are the animation unit: no split text,
  // masks, per-character spans or font-dependent character measurements.
  for(const line of lines){
   const rect=geometry.rect(line,scrollY);
   const amount=reduceOnly?1:ease(clamp((height*.92-rect.top)/(height*.38)));
   batch.set(line,'--line-light',amount.toFixed(3));
  }
  batch.flush();
  if(active)onChapter(active.dataset.chapter);
 }
 function schedule(){if(clock){clock.request();return;}if(!disposed&&!frame&&!document.hidden)frame=requestAnimationFrame(update);}
 const preference=new MutationObserver(()=>{geometry.invalidate();schedule();});
 preference.observe(document.documentElement,{attributes:true,attributeFilter:['data-reduced-motion','data-inspector-open']});

 if(!clock)window.addEventListener('scroll',schedule,{passive:true});window.addEventListener('resize',schedule,{passive:true});
 document.addEventListener('visibilitychange',schedule);reduced.addEventListener('change',schedule);coarse.addEventListener('change',schedule);
 const unsubscribe=clock?.subscribe(update);update();
 return()=>{unsubscribe?.();disposed=true;cancelAnimationFrame(frame);preference.disconnect();geometry.dispose();window.removeEventListener('scroll',schedule);window.removeEventListener('resize',schedule);document.removeEventListener('visibilitychange',schedule);reduced.removeEventListener('change',schedule);coarse.removeEventListener('change',schedule);};
}
