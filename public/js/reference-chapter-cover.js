import {createScrollGeometry} from './scroll-geometry.js';

// In the reference the outgoing scene stays in place while the next chapter
// rises over it. Keep the section itself in normal flow so history, focus and
// cached chapter positions continue to use untransformed layout geometry.
export function chapterCoverOffset(nextTop,height,reduced=false){
 return reduced?0:Math.max(0,Math.min(height,height-nextTop));
}
export function mountReferenceChapterCover(root,clock){
 const outgoing=root.querySelector('#chapter-agents');
 const incoming=root.querySelector('#chapter-activity');
 if(!incoming||outgoing?.nextElementSibling!==incoming)return ()=>{};
 const view=root.ownerDocument.defaultView,html=root.ownerDocument.documentElement;
 const preference=view.matchMedia('(prefers-reduced-motion: reduce)');
 let disposed=false,frame=0,focusFrame=0,keyboardHeld=false,lastTop='';
 const request=()=>{if(disposed)return;if(clock)clock.request();else if(!frame)frame=view.requestAnimationFrame(update);};
 // Upstream disclosures and status hydration can move the boundary without
 // resizing the incoming section itself. Observe their common layout as well.
 const geometry=createScrollGeometry([incoming,outgoing,root],{win:view,request});
 function update(){
  frame=0;if(disposed)return;
  geometry.measure(view.scrollY);
  const height=view.innerHeight,top=geometry.rect(incoming,view.scrollY).top;
  const reduced=preference.matches||html.dataset.reducedMotion==='true';
  const offset=chapterCoverOffset(top,height,reduced),target=root.ownerDocument.activeElement;
  // Only a keyboard target that would actually be covered suspends the hold.
  // Off-screen chapter headings focused by navigation do not disable motion.
  let obscured=false;
  if(top>0&&target?.matches(':focus-visible')&&outgoing.querySelector('.stream-chapter-body')?.contains(target)){
   const rect=target.getBoundingClientRect(),correction=keyboardHeld?offset:0;
   const bottom=rect.bottom+correction,targetTop=rect.top+correction;
   obscured=bottom>top&&targetTop<height&&bottom>0;
  }
  keyboardHeld=obscured;
  if(outgoing.dataset.chapterCoverKeyboard!==String(obscured))outgoing.dataset.chapterCoverKeyboard=String(obscured);
  const pinTop=`${height-geometry.rect(outgoing,view.scrollY).height}px`;
  if(pinTop!==lastTop){outgoing.style.setProperty('--chapter-cover-top',pinTop);lastTop=pinTop;}
  const covering=String(!reduced&&top<height&&top>0);if(outgoing.dataset.chapterCover!==covering)outgoing.dataset.chapterCover=covering;
 }
 const preferences=new view.MutationObserver(request);
 preferences.observe(html,{attributes:true,attributeFilter:['data-reduced-motion']});
 outgoing.dataset.chapterCoverGap=String(incoming.getBoundingClientRect().top-outgoing.getBoundingClientRect().bottom);
 outgoing.dataset.chapterCoverSource='true';incoming.dataset.chapterCoverTarget='true';
 preference.addEventListener('change',request);
  // Focus visibility and the browser's automatic focus scroll can settle after
  // focusin. Request the shared clock once more after that browser frame.
  const focusChanged=()=>{request();view.cancelAnimationFrame(focusFrame);focusFrame=view.requestAnimationFrame(()=>{focusFrame=0;request();});};
  for(const type of ['focusin','focusout','pointerdown','keyup'])root.addEventListener(type,focusChanged,true);
 if(!clock)view.addEventListener('scroll',request,{passive:true});
 const unsubscribe=clock?.subscribe(update);update();
 return ()=>{disposed=true;unsubscribe?.();view.cancelAnimationFrame(frame);view.cancelAnimationFrame(focusFrame);geometry.dispose();preferences.disconnect();preference.removeEventListener('change',request);for(const type of ['focusin','focusout','pointerdown','keyup'])root.removeEventListener(type,focusChanged,true);if(!clock)view.removeEventListener('scroll',request);outgoing.style.removeProperty('--chapter-cover-top');delete outgoing.dataset.chapterCover;delete outgoing.dataset.chapterCoverKeyboard;delete outgoing.dataset.chapterCoverSource;delete outgoing.dataset.chapterCoverGap;delete incoming.dataset.chapterCoverTarget;};
}
