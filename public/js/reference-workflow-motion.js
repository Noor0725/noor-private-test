// Native vertical scrolling advances only this chapter's sticky reading rail.
// Small/touch/reduced-motion viewports retain a normal horizontal scroll region.
// No wheel interception, scroll lock, video clone or additional animation clock.
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const documentTop=node=>{let top=0;for(let item=node;item;item=item.offsetParent)top+=item.offsetTop;return top;};
const readingPositions=new WeakMap();

// Both bends follow the same native scroll distance at unit travel speed.
// The exit keeps the final horizontal position and turns upward from there.
export function workflowScrollPath(scroll,radius,distance){
 if(scroll<=0)return{x:0,lift:0};
 radius=Math.min(Math.max(0,radius),distance/2);
 if(!radius)return{x:clamp(scroll,0,distance),lift:0};
 const arc=radius*Math.PI/2,travel=distance+radius*(Math.PI-2),exitStart=travel-arc;
 if(scroll>=travel)return{x:distance,lift:0};
 if(scroll<arc){const angle=scroll/radius;return{x:radius*(1-Math.cos(angle)),lift:Math.min(scroll,radius)-radius*Math.sin(angle)};}
 if(scroll<exitStart)return{x:radius+scroll-arc,lift:0};
 const angle=(scroll-exitStart)/radius;
 return{x:distance-radius+radius*Math.sin(angle),lift:Math.max(0,scroll-(travel-radius))-radius*(1-Math.cos(angle))};
}
export function workflowScrollForX(x,radius,distance=Infinity){
 radius=Math.min(Math.max(0,radius),distance/2);x=clamp(x,0,distance);
 if(!radius)return x;
 if(x<radius)return radius*Math.acos(1-x/radius);
 if(x>distance-radius)return distance+radius*(Math.PI-2)-radius*Math.PI/2+radius*Math.asin((x-distance+radius)/radius);
 return x+radius*(Math.PI/2-1);
}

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
 const phone=win.matchMedia('(max-width: 767px)');
 const previous=lane.querySelector('[data-workflow-browse="previous"]');
 const next=lane.querySelector('[data-workflow-browse="next"]');
 const position=lane.querySelector('[data-workflow-reading-position]');
 const projectList=chapter.querySelector('.reference-workflow-project-list');
 const selectedProject=projectList?.querySelector('[data-workflow-project][aria-current="true"]');
 const cleanups=[],homes=[],savedHeight=lane.style.height;
 const remembered=readingPositions.get(chapter);
 const viewChoices=[...lane.querySelectorAll('[data-workflow-mobile-view-choice]')];
 let mobileView=remembered?.mobileView==='project'?'project':'all',matrixX=remembered?.matrixX||0;
 const paintMobileView=()=>{
  lane.dataset.workflowMobileView=mobileView;
  for(const control of viewChoices)control.setAttribute('aria-pressed',String(control.dataset.workflowMobileViewChoice===mobileView));
 };
 paintMobileView();
 let dead=false,frame=0,dirty=true,initialized=false,pinned=false,tabFocus=false,nextProject=null,start=0,distance=0,travel=0,radius=0,x=0,lift=0,width=0,pinTop=80;
 let offsets=[],lastTransform='',lastLift='',lastRead='',lastPosition='';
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
 for(const slot of chapter.querySelectorAll('[data-workflow-media-slot]')){
  const scene=chapter.querySelector(`.workflow-gallery-canvas .workflow-scene-${slot.dataset.workflowMediaSlot}`);
  if(!scene)continue;
  const marker=doc.createComment('workflow media home');
  scene.before(marker);homes.push({scene,marker});slot.append(scene);
 }
 chapter.dataset.referenceWorkflowMounted='true';

 function measure(){
  dirty=false;
  const wasPinned=pinned,oldStart=start,oldTravel=travel,oldX=x;
  const wasReading=wasPinned&&win.scrollY>=oldStart&&win.scrollY<=oldStart+oldTravel;
  const keepAfter=following&&following.getBoundingClientRect().top<=80;
  const beforeAfter=keepAfter?following.getBoundingClientRect().top:0;
  let canPin=desktop.matches&&!quiet();
  lane.dataset.workflowScroll=canPin?'pinned':'native';
  width=viewport.clientWidth;
  distance=Math.max(0,track.scrollWidth-width);
  pinTop=parseFloat(win.getComputedStyle(sticky).top)||80;
  const turnRoom=Math.max(0,(win.innerHeight||pinTop+sticky.offsetHeight)-pinTop-sticky.offsetHeight);
  // Long translations, enlarged text or a short viewport must never clip the
  // controls into an inaccessible pinned panel. Native scrolling is the fallback.
  if(canPin&&(distance<Math.max(1,turnRoom)||track.offsetHeight>viewport.clientHeight+1))canPin=false;
  pinned=canPin;lane.dataset.workflowScroll=pinned?'pinned':'native';
  radius=pinned?Math.min(turnRoom,distance/2):0;travel=distance+radius*(Math.PI-2);
  const height=pinned?`${sticky.offsetHeight+travel-radius*2}px`:savedHeight;
  if(lane.style.height!==height)lane.style.height=height;
  start=documentTop(lane)-pinTop-radius;
  offsets=stops.map(stop=>({left:stop.offsetLeft,right:stop.offsetLeft+stop.offsetWidth}));
  // Keep a selected project visible even when its list grows beyond the panel.
  // Scroll only that list, never the document or the six-node reading viewport.
  if(selectedProject){
   const left=selectedProject.offsetLeft,top=selectedProject.offsetTop;
   if(left<projectList.scrollLeft)projectList.scrollLeft=left;
   else if(left+selectedProject.offsetWidth>projectList.scrollLeft+projectList.clientWidth)projectList.scrollLeft=left+selectedProject.offsetWidth-projectList.clientWidth;
   if(top<projectList.scrollTop)projectList.scrollTop=top;
   else if(top+selectedProject.offsetHeight>projectList.scrollTop+projectList.clientHeight)projectList.scrollTop=top+selectedProject.offsetHeight-projectList.clientHeight;
  }
  if(wasPinned&&!pinned){
   track.style.removeProperty('--workflow-x');lastTransform='';
   lane.style.setProperty('--workflow-turn-y','0px');lastLift='0px';lift=0;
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
  const path=pinned?workflowScrollPath(win.scrollY-start,radius,distance):{x:clamp(viewport.scrollLeft,0,distance),lift:0};
  x=restoreReading?clamp(remembered.x,0,distance):path.x;
  lift=restoreReading&&pinned?(remembered.lift||0):path.lift;
  if(restoreReading&&!pinned)viewport.scrollLeft=x;
  initialized=true;
  const turnLift=`${lift.toFixed(3)}px`;
  if(turnLift!==lastLift){lane.style.setProperty('--workflow-turn-y',turnLift);lastLift=turnLift;}
  const transform=pinned?`${(-x).toFixed(2)}px`:'0px';
  if(transform!==lastTransform){track.style.setProperty('--workflow-x',transform);lastTransform=transform;}
  const progress=(distance?x/distance:1).toFixed(4);
  if(progress!==lastRead){lane.style.setProperty('--workflow-read',progress);lastRead=progress;}
  if(following?.style){following.dataset.workflowContinuation=pinned?'true':'false';following.style.setProperty('--workflow-continuation-x',pinned?`${Math.max(0,distance-x).toFixed(3)}px`:'0px');}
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
   const top=start+workflowScrollForX(target,radius,distance);
   if(animate&&!quiet()&&scrollClock?.scrollTo)scrollClock.scrollTo(top,{duration:.48});
   else{scrollClock?.cancelMomentum();win.scrollTo({top:Math.max(0,top),behavior:'instant'});}
  }else viewport.scrollTo({left:target,behavior:animate&&!quiet()?'smooth':'instant'});
  schedule();
 }
 function reveal(stop){
  if(mobileView==='project'&&phone.matches){stop.scrollIntoView?.({block:'nearest',behavior:'instant'});return;}
  const index=stops.indexOf(stop);if(index<0)return;
  if(dirty)measure();
  const bounds=offsets[index];
  if(bounds.left<x+6)browseTo(bounds.left-8);
  else if(bounds.right>x+width-6)browseTo(bounds.right-width+8);
 }
 function click(event){
  const choice=event.target.closest('[data-workflow-mobile-view-choice]');
  if(choice?.dataset.workflowMobileViewChoice&&lane.contains(choice)){
   const nextView=choice.dataset.workflowMobileViewChoice;
   if(!['all','project'].includes(nextView)||nextView===mobileView)return;
   if(mobileView==='all')matrixX=viewport.scrollLeft;
   mobileView=nextView;paintMobileView();
   viewport.scrollLeft=mobileView==='all'?matrixX:0;
   invalidate();return;
  }
  const project=event.target.closest('[data-workflow-project]');
  if(project?.dataset.workflowProject&&chapter.contains(project)){
   if(!event.metaKey&&!event.ctrlKey&&!event.altKey&&!event.shiftKey&&(!event.button||event.button===0)&&project!==selectedProject)nextProject=project.dataset.workflowProject;
   return;
  }
  const control=event.target.closest('[data-workflow-browse]');
  if(!control||!lane.contains(control)||control.disabled)return;
  if(dirty)measure();
  const target=control.dataset.workflowBrowse==='next'
   ?offsets.find(offset=>offset.right>x+width-8)?.left??distance
   :[...offsets].reverse().find(offset=>offset.left<x-8)?.left??0;
  browseTo(target,{animate:true});
 }
 function focus(event){
  // Drawer/history restoration deliberately focuses with preventScroll. Only
  // user Tab navigation should move an otherwise visible reading position.
  if(!tabFocus)return;tabFocus=false;
  const stop=event.target.closest('[data-reference-workflow-stop]');if(stop)reveal(stop);
 }
 function key(event){
  const vertical=mobileView==='project'&&phone.matches;
  const keys=vertical?['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End']:['ArrowLeft','ArrowRight','Home','End'];
  if(event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||!keys.includes(event.key))return;
  // Native video controls keep their own key bindings.
  if(event.target!==viewport&&!event.target.matches('[data-workflow-step]'))return;
  if(dirty)measure();
  const focused=event.target.closest('[data-reference-workflow-stop]');
  const current=focused?stops.indexOf(focused):Math.max(0,offsets.findIndex(offset=>offset.right>x+2));
  const index=event.key==='Home'?0:event.key==='End'?stops.length-1:clamp(current+(['ArrowRight','ArrowDown'].includes(event.key)?1:-1),0,stops.length-1);
  event.preventDefault();
  const project=event.target.dataset?.workflowProjectId;
  const control=project?[...stops[index].querySelectorAll('[data-workflow-step]')].find(node=>node.dataset.workflowProjectId===project):stops[index].querySelector('[data-workflow-step]');
  control?.focus({preventScroll:true});reveal(stops[index]);
 }
 const resize=win.ResizeObserver?new win.ResizeObserver(invalidate):null;
 for(const node of [root,sticky,viewport,track])resize?.observe(node);
 const prefs=win.MutationObserver?new win.MutationObserver(invalidate):null;
 prefs?.observe(html,{attributes:true,attributeFilter:['data-reduced-motion','data-inspector-open','data-scroll-locked']});
 listen(win,'resize',invalidate,{passive:true});listen(reduced,'change',invalidate);listen(desktop,'change',invalidate);
 listen(win,'keydown',event=>{tabFocus=event.key==='Tab';},true);listen(win,'pointerdown',()=>{tabFocus=false;},true);
 listen(viewport,'scroll',schedule,{passive:true});listen(chapter,'click',click);listen(viewport,'keydown',key);listen(viewport,'focusin',focus);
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
 // A deliberate project choice starts with its whole process panel in view.
 // Drawer return and browser history have their own saved viewport and do not
 // set this one-shot intent.
 if(!locked()&&remembered?.nextProject&&remembered.nextProject===selectedProject?.dataset.workflowProject){
  win.scrollTo({top:Math.max(0,start),behavior:'instant'});update();
 }
 doc.fonts?.ready.then(()=>{if(!dead)invalidate();});
 return()=>{
  if(dead)return;readingPositions.set(chapter,{id:viewport.id,x,lift,nextProject,mobileView,matrixX:mobileView==='all'?x:matrixX});dead=true;unsubscribe?.();win.cancelAnimationFrame(frame);
  resize?.disconnect();prefs?.disconnect();cleanups.forEach(cleanup=>cleanup());
  lane.style.height=savedHeight;lane.style.removeProperty('--workflow-read');lane.style.removeProperty('--workflow-turn-y');track.style.removeProperty('--workflow-x');
  delete lane.dataset.workflowScroll;delete chapter.dataset.referenceWorkflowMounted;
  if(following?.style){following.style.removeProperty('--workflow-continuation-x');delete following.dataset.workflowContinuation;}
  for(const {scene,marker} of homes){if(marker.parentNode)marker.replaceWith(scene);}
 };
}
