// Native vertical scrolling advances only this chapter's sticky reading rail.
// Small/touch/reduced-motion viewports retain a normal horizontal scroll region.
// No wheel interception, scroll lock, video clone or additional animation clock.
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const documentTop=node=>{let top=0;for(let item=node;item;item=item.offsetParent)top+=item.offsetTop;return top;};
const readingPositions=new WeakMap();

export function mountReferenceWorkflowMotion(root,scrollClock){
 const chapter=root.querySelector('#chapter-workflows');
 const lane=chapter?.querySelector('[data-reference-workflow]');
 const sticky=lane?.querySelector('.reference-workflow-sticky');
 const viewport=lane?.querySelector('.reference-workflow-viewport');
 const track=lane?.querySelector('.reference-workflow-track');
 const stops=[...lane?.querySelectorAll('[data-reference-workflow-stop]')||[]];
 if(!chapter||!lane||!sticky||!viewport||!track||!stops.length)return()=>{};
 const doc=root.ownerDocument,win=doc.defaultView,html=doc.documentElement;
 const reduced=win.matchMedia('(prefers-reduced-motion: reduce)');
 const desktop=win.matchMedia('(min-width: 1000px) and (min-height: 700px) and (pointer: fine)');
 const previous=lane.querySelector('[data-workflow-browse="previous"]');
 const next=lane.querySelector('[data-workflow-browse="next"]');
 const position=lane.querySelector('[data-workflow-reading-position]');
 const cleanups=[],homes=[],savedHeight=lane.style.height;
 const remembered=readingPositions.get(chapter);
 let dead=false,frame=0,dirty=true,initialized=false,pinned=false,start=0,distance=0,x=0,width=0,pinTop=80;
 let offsets=[],lastTransform='',lastRead='',lastPosition='';
 const quiet=()=>reduced.matches||html.dataset.reducedMotion==='true';
 const locked=()=>html.dataset.inspectorOpen==='true'||html.dataset.scrollLocked==='true';
 const listen=(target,type,fn,options)=>{target.addEventListener(type,fn,options);cleanups.push(()=>target.removeEventListener(type,fn,options));};
 const schedule=()=>{if(dead)return;if(scrollClock)scrollClock.request();else if(!frame)frame=win.requestAnimationFrame(update);};
 const invalidate=()=>{dirty=true;schedule();};

 // Media headings are retained across business rerenders. Put each exact node
 // back at its marker before that body is replaced, preserving the decoder.
 const chapterRect=chapter.getBoundingClientRect();
 const retainChapter=chapterRect.top<=160&&chapterRect.bottom>160;
 const following=chapter.nextElementSibling;
 const followingTop=following?.getBoundingClientRect().top;
 const retainFollowing=Number.isFinite(followingTop)&&followingTop<=80;
 for(const slot of lane.querySelectorAll('[data-workflow-media-slot]')){
  const scene=chapter.querySelector(`.workflow-gallery-canvas .workflow-scene-${slot.dataset.workflowMediaSlot}`);
  if(!scene)continue;
  const marker=doc.createComment('workflow media home');
  scene.before(marker);homes.push({scene,marker});slot.append(scene);
 }
 chapter.dataset.referenceWorkflowMounted='true';

 function measure(){
  dirty=false;
  const wasPinned=pinned,oldStart=start,oldDistance=distance,oldX=x;
  const wasReading=wasPinned&&win.scrollY>=oldStart&&win.scrollY<=oldStart+oldDistance;
  const keepAfter=following&&following.getBoundingClientRect().top<=80;
  const beforeAfter=keepAfter?following.getBoundingClientRect().top:0;
  let canPin=desktop.matches&&!quiet();
  lane.dataset.workflowScroll=canPin?'pinned':'native';
  width=viewport.clientWidth;
  distance=Math.max(0,track.scrollWidth-width);
  // Long translations, enlarged text or a short viewport must never clip the
  // controls into an inaccessible pinned panel. Native scrolling is the fallback.
  if(canPin&&(distance<1||track.offsetHeight>viewport.clientHeight+1))canPin=false;
  pinned=canPin;lane.dataset.workflowScroll=pinned?'pinned':'native';
  pinTop=parseFloat(win.getComputedStyle(sticky).top)||80;
  const height=pinned?`${sticky.offsetHeight+distance}px`:savedHeight;
  if(lane.style.height!==height)lane.style.height=height;
  start=documentTop(lane)-pinTop;
  offsets=stops.map(stop=>({left:stop.offsetLeft,right:stop.offsetLeft+stop.offsetWidth}));
  if(wasPinned&&!pinned){
   track.style.removeProperty('--workflow-x');lastTransform='';
   viewport.scrollLeft=clamp(oldX,0,distance);
   if(wasReading&&!locked())win.scrollTo({top:Math.max(0,start),behavior:'instant'});
  }else if(pinned&&!wasPinned){
   viewport.scrollLeft=0;
  }
  // In particular, a library deep link is restored before the shared clock is
  // mounted. Expanding an earlier workflow must not move that library out of view.
  if(keepAfter&&!wasReading&&!locked()){
   const delta=following.getBoundingClientRect().top-beforeAfter;
   if(Math.abs(delta)>.5)win.scrollBy({top:delta,behavior:'instant'});
  }
 }

 function update(){
  frame=0;if(dead)return;
  if(dirty)measure();
  // An inspector/settings render replaces the business body while scrolling is
  // locked. Establish its full layout immediately, then freeze only movement.
  if(locked()&&initialized)return;
  // Native scrollLeft belongs to the replaced business body, so restore it on
  // unlocked drawer return too. Desktop continues to derive position from Y.
  const restoreReading=!initialized&&remembered&&remembered.id===viewport.id&&(!pinned||locked());
  x=restoreReading?clamp(remembered.x,0,distance):pinned?clamp(win.scrollY-start,0,distance):clamp(viewport.scrollLeft,0,distance);
  if(restoreReading&&!pinned)viewport.scrollLeft=x;
  initialized=true;
  const transform=pinned?`${(-x).toFixed(2)}px`:'0px';
  if(transform!==lastTransform){track.style.setProperty('--workflow-x',transform);lastTransform=transform;}
  const progress=(distance?x/distance:1).toFixed(4);
  if(progress!==lastRead){lane.style.setProperty('--workflow-read',progress);lastRead=progress;}
  const visible=offsets.map((offset,index)=>({...offset,index})).filter(offset=>offset.right>x+2&&offset.left<x+width-2);
  const first=visible[0]?.index||0,last=visible.at(-1)?.index??first;
  const label=`${String(first+1).padStart(2,'0')}${last===first?'':'–'+String(last+1).padStart(2,'0')} / ${String(stops.length).padStart(2,'0')}`;
  if(position&&label!==lastPosition){position.textContent=label;lastPosition=label;}
  if(previous)previous.disabled=x<=1;
  if(next)next.disabled=x>=distance-1;
 }

 function browseTo(target,{animate=false}={}){
  if(dead||locked())return;
  if(dirty)measure();
  target=clamp(target,0,distance);
  if(pinned){
   if(animate&&!quiet()&&scrollClock?.scrollTo)scrollClock.scrollTo(start+target,{duration:.48});
   else{scrollClock?.cancelMomentum();win.scrollTo({top:Math.max(0,start+target),behavior:'instant'});}
  }else viewport.scrollTo({left:target,behavior:animate&&!quiet()?'smooth':'instant'});
  schedule();
 }
 function reveal(stop){
  const index=stops.indexOf(stop);if(index<0)return;
  if(dirty)measure();
  const bounds=offsets[index];
  if(bounds.left<x+6)browseTo(bounds.left-8);
  else if(bounds.right>x+width-6)browseTo(bounds.right-width+8);
 }
 function click(event){
  const control=event.target.closest('[data-workflow-browse]');
  if(!control||!lane.contains(control)||control.disabled)return;
  if(dirty)measure();
  const target=control.dataset.workflowBrowse==='next'
   ?offsets.find(offset=>offset.right>x+width-8)?.left??distance
   :[...offsets].reverse().find(offset=>offset.left<x-8)?.left??0;
  browseTo(target,{animate:true});
 }
 function focus(event){
  const stop=event.target.closest('[data-reference-workflow-stop]');if(stop)reveal(stop);
 }
 function key(event){
  if(event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
  // Native video controls keep their own key bindings.
  if(event.target!==viewport&&!event.target.matches('[data-workflow-step]'))return;
  if(dirty)measure();
  const focused=event.target.closest('[data-reference-workflow-stop]');
  const current=focused?stops.indexOf(focused):Math.max(0,offsets.findIndex(offset=>offset.right>x+2));
  const index=event.key==='Home'?0:event.key==='End'?stops.length-1:clamp(current+(event.key==='ArrowRight'?1:-1),0,stops.length-1);
  event.preventDefault();
  const control=stops[index].querySelector('[data-workflow-step]');
  control?.focus({preventScroll:true});reveal(stops[index]);
 }
 const resize=win.ResizeObserver?new win.ResizeObserver(invalidate):null;
 for(const node of [root,sticky,viewport,track])resize?.observe(node);
 const prefs=win.MutationObserver?new win.MutationObserver(invalidate):null;
 prefs?.observe(html,{attributes:true,attributeFilter:['data-reduced-motion','data-inspector-open','data-scroll-locked']});
 listen(win,'resize',invalidate,{passive:true});listen(reduced,'change',invalidate);listen(desktop,'change',invalidate);
 listen(viewport,'scroll',schedule,{passive:true});listen(lane,'click',click);listen(viewport,'keydown',key);listen(viewport,'focusin',focus);
 listen(root,'load',invalidate,true);listen(root,'loadedmetadata',invalidate,true);
 if(!scrollClock)listen(win,'scroll',schedule,{passive:true});
 const unsubscribe=scrollClock?.subscribe(update);
 update();
 if(!locked()&&(retainFollowing||retainChapter)){
  // Moving the existing media also collapses their old collage. Native scroll
  // anchoring can compensate during that change, moving an initial workflow
  // deep link back into the preceding chapter before its route observer runs.
  const delta=retainFollowing?following.getBoundingClientRect().top-followingTop:chapter.getBoundingClientRect().top-chapterRect.top;
  if(Math.abs(delta)>.5){win.scrollBy({top:delta,behavior:'instant'});update();}
 }
 doc.fonts?.ready.then(()=>{if(!dead)invalidate();});
 return()=>{
  if(dead)return;readingPositions.set(chapter,{id:viewport.id,x});dead=true;unsubscribe?.();win.cancelAnimationFrame(frame);
  resize?.disconnect();prefs?.disconnect();cleanups.forEach(cleanup=>cleanup());
  lane.style.height=savedHeight;lane.style.removeProperty('--workflow-read');track.style.removeProperty('--workflow-x');
  delete lane.dataset.workflowScroll;delete chapter.dataset.referenceWorkflowMounted;
  for(const {scene,marker} of homes){if(marker.parentNode)marker.replaceWith(scene);}
 };
}
