import {drawWorkflowConnections} from './workflow-connections.js';
import {mountWorkflowReadingPreferences} from './workflow-reading-preferences.js';
// Native vertical scrolling advances only this chapter's sticky reading rail.
// Small/touch/reduced-motion viewports retain a normal horizontal scroll region.
// All input paths use the shared camera; no extra scroll lock or animation clock.
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const documentTop=node=>{let top=0;for(let item=node;item;item=item.offsetParent)top+=item.offsetTop;return top;};
const readingPositions=new WeakMap();

// The reference travels 3.11 browser widths. Expand the six real stages to
// that measured distance; never fake the length with slowed input or blank ends.
export function workflowReadingGeometry(screenWidth,viewportWidth,count){
 const stopWidth=Math.max(340,Math.max(0,viewportWidth)*.36);
 const distance=Math.max(0,stopWidth*Math.max(1,count)-Math.max(0,viewportWidth));
 return {distance,stopWidth};
}

// Photography's live journey: quarter-circle entrance, one-to-one cruise,
// integrated smoothstep exit, then vertical travel at the final X coordinate.
export function workflowCameraMetrics(viewport,distance){
 const span=Math.min(Math.max(1,viewport),Math.max(0,distance));
 const entrySpan=span*.72,entryDistance=entrySpan*2/Math.PI,exitSpan=span*.44;
 const exitStart=entrySpan+Math.max(0,distance-entryDistance-exitSpan*.5);
 return{entrySpan,entryDistance,exitSpan,exitStart,releaseAt:exitStart+exitSpan};
}
// Keep the following chapter below the viewport during horizontal reading.
// The same exit curve then uncovers it continuously; no visibility toggle or
// change to the original camera path is needed, including when scrolling back.
export function workflowContinuationClip(scroll,viewport,distance,hiddenHeight){
 const {exitStart,exitSpan}=workflowCameraMetrics(viewport,distance);
 const t=exitSpan?clamp((scroll-exitStart)/exitSpan,0,1):1;
 return Math.max(0,hiddenHeight)*(1-t*t*(3-2*t));
}
const integratedEase=t=>t*t*t*(1-t*.5);
const smooth=value=>{const t=clamp(value,0,1);return t*t*(3-2*t);};
export function workflowEntrancePose(raw,viewport,distance){
 const span=workflowCameraMetrics(viewport,distance).entrySpan;
 const p=smooth((raw+120)/Math.max(1,120+span));
 return {opacity:.65+.35*p,scale:.985+.015*p};
}
export function workflowScrollPath(scroll,viewport,distance){
 const m=workflowCameraMetrics(viewport,distance);
 let x=0,y=m.entryDistance;
 if(scroll>=0&&scroll<m.entrySpan){const angle=scroll/m.entrySpan*Math.PI*.5;x=m.entryDistance*(1-Math.cos(angle));y=m.entryDistance*(1-Math.sin(angle));}
 else if(scroll>=m.entrySpan&&scroll<m.exitStart){x=m.entryDistance+scroll-m.entrySpan;y=0;}
 else if(scroll>=m.exitStart){const t=m.exitSpan?clamp((scroll-m.exitStart)/m.exitSpan,0,1):1,bend=integratedEase(t);x=distance-m.exitSpan*.5+m.exitSpan*(t-bend);y=-m.exitSpan*bend-Math.max(0,scroll-m.releaseAt);}
 return{x:clamp(x,0,distance),y,phase:scroll<0?'approach':scroll<m.entrySpan?'enter':scroll<m.exitStart?'horizontal':scroll<m.releaseAt?'exit':'continuation'};
}
export function workflowScrollForX(x,viewport,distance){
 const m=workflowCameraMetrics(viewport,distance);x=clamp(x,0,distance);
 if(x<=0)return 0;if(x>=distance)return m.releaseAt;
 if(x<m.entryDistance)return m.entrySpan*2/Math.PI*Math.acos(1-x/m.entryDistance);
 if(x<=distance-m.exitSpan*.5)return m.entrySpan+x-m.entryDistance;
 let lo=0,hi=1;
 for(let i=0;i<40;i++){const t=(lo+hi)/2,at=distance-m.exitSpan*.5+m.exitSpan*(t-integratedEase(t));if(at<x)lo=t;else hi=t;}
 return m.exitStart+(lo+hi)*.5*m.exitSpan;
}

// Deliberate keyboard reading must not move its focused row above the screen
// merely to finish the decorative exit. Natural document scrolling stays free.
export function workflowScrollForReadingX(x,viewport,distance,topInset=0){
 const m=workflowCameraMetrics(viewport,distance),target=workflowScrollForX(x,viewport,distance);
 const allowedLift=Math.max(0,topInset-8);
 if(target<=m.exitStart||allowedLift>=m.exitSpan*.5)return target;
 let lo=0,hi=1;
 for(let i=0;i<40;i++){const t=(lo+hi)/2;if(m.exitSpan*integratedEase(t)<=allowedLift)lo=t;else hi=t;}
 return Math.min(target,m.exitStart+lo*m.exitSpan);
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
 const desktop=win.matchMedia('(min-width: 1000px) and (min-height: 560px) and (pointer: fine)');
 const phone=win.matchMedia('(max-width: 767px)');
 const previous=lane.querySelector('[data-workflow-browse="previous"]');
 const next=lane.querySelector('[data-workflow-browse="next"]');
 const position=lane.querySelector('[data-workflow-reading-position]');
 const projectList=chapter.querySelector('.reference-workflow-project-list');
 const selectedProject=projectList?.querySelector('[data-workflow-project][aria-current="true"]');
 const cleanups=[],homes=[],savedHeight=lane.style.height;
 const gallery=chapter.querySelector('.workflow-gallery');
 const headings=[gallery,chapter.querySelector('.reference-workflow-intro')].filter(Boolean);
 let headingBoxes=[];
 const remembered=readingPositions.get(chapter);
 const viewChoices=[...lane.querySelectorAll('[data-workflow-mobile-view-choice]')];
 let mobileView=remembered?.mobileView==='project'?'project':'all',matrixX=remembered?.matrixX||0;
 const paintMobileView=()=>{
  lane.dataset.workflowMobileView=mobileView;
  for(const control of viewChoices)control.setAttribute('aria-pressed',String(control.dataset.workflowMobileViewChoice===mobileView));
 };
 paintMobileView();
 let dead=false,frame=0,dirty=true,initialized=false,pinned=false,tabFocus=false,nextProject=null,start=0,distance=0,travel=0,cameraViewport=0,entryDistance=0,exitHalf=0,holdEnd=0,x=0,lift=0,width=0,pinTop=80,continuationHidden=0,lastRaw=0;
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
 const disposeReadingPreferences=mountWorkflowReadingPreferences(chapter,{onChange:invalidate});
 for(const slot of chapter.querySelectorAll('[data-workflow-media-slot]')){
  const scene=chapter.querySelector(`.workflow-gallery-canvas .workflow-scene-${slot.dataset.workflowMediaSlot}`);
  if(!scene)continue;
  const marker=doc.createComment('workflow media home');
  scene.before(marker);homes.push({scene,marker});slot.append(scene);
 }
 // Keep the supplied title and artwork in the same camera as the project field.
 if(gallery&&lane.dataset.workflowLayout==='projects'){
  const marker=doc.createComment('workflow heading home');
  gallery.before(marker);homes.push({scene:gallery,marker});sticky.prepend(gallery);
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
  const reading=workflowReadingGeometry(win.innerWidth||width,width,stops.length);
  if(canPin)lane.style.setProperty('--workflow-stop-width',`${reading.stopWidth}px`);
  else lane.style.removeProperty('--workflow-stop-width');
  distance=Math.max(0,track.scrollWidth-width);
  pinTop=parseFloat(win.getComputedStyle(sticky).top)||80;
  const screenHeight=win.innerHeight||pinTop+sticky.offsetHeight;
  const computed=win.getComputedStyle(sticky),padding=(parseFloat(computed.paddingTop)||0)+(parseFloat(computed.paddingBottom)||0);
  const toolbar=lane.querySelector('.workflow-reading-preferences');
  const toolbarHeight=toolbar?.offsetHeight||0;
  const rowCount=Math.max(1,Number(lane.dataset.workflowReadingCount)||6);
  const fit=lane.dataset.workflowReadingDensity==='compact'?48:Math.max(64,Math.min(96,Math.floor((screenHeight-pinTop-toolbarHeight-80-padding-120)/rowCount)));
  lane.style.setProperty('--workflow-row-fit',`${fit}px`);
  const headingHeight=gallery&&gallery.parentNode===sticky?gallery.offsetHeight+10:0;
  const contentHeight=track.offsetHeight+padding+toolbarHeight+(toolbarHeight?10:0)+headingHeight+(headingHeight?18:0),turnRoom=Math.max(0,screenHeight-pinTop-contentHeight);
  // Long translations, enlarged text or a short viewport must never clip the
  // controls into an inaccessible pinned panel. Native scrolling is the fallback.
  if(canPin&&(distance<1||turnRoom<1||track.offsetHeight>viewport.clientHeight+1))canPin=false;
  pinned=canPin;lane.dataset.workflowScroll=pinned?'pinned':'native';
  // Layout fallbacks apply even under a drawer's motion lock. A retired camera
  // must not leave the next chapter translated or clipped on a native layout.
  if(!pinned&&following?.style){following.dataset.workflowContinuation='false';for(const axis of ['x','y','clip'])following.style.setProperty(`--workflow-continuation-${axis}`,'0px');}
  if(!pinned){lane.style.removeProperty('--workflow-stop-width');distance=Math.max(0,track.scrollWidth-width);}
  // Reserve the same long entrance without hiding any project row. A taller
  // matrix reduces the bend's viewport; inaccessible matrices stay native.
  cameraViewport=Math.min(screenHeight*.24,turnRoom*Math.PI/(2*.72));
  const metrics=workflowCameraMetrics(cameraViewport,distance);
  entryDistance=pinned?metrics.entryDistance:0;exitHalf=pinned?metrics.exitSpan*.5:0;travel=metrics.releaseAt;
  const stageHeight=contentHeight;
  if(pinned)lane.style.setProperty('--workflow-stage-height',`${stageHeight}px`);else lane.style.removeProperty('--workflow-stage-height');
  const laneHeight=lane.offsetHeight||parseFloat(lane.style.height)||sticky.offsetHeight;
  const followingLayoutTop=following?(Number.isFinite(following.offsetTop)?documentTop(following):following.getBoundingClientRect().top+win.scrollY):0;
  const gap=following?followingLayoutTop-documentTop(lane)-laneHeight:0;
  const continuationTop=Math.max(screenHeight*.68,stageHeight+gap);
  // One CSS pixel covers native scroll/layout subpixel rounding at the seam.
  continuationHidden=pinned?Math.max(0,screenHeight-pinTop-continuationTop+1):0;
  const height=pinned?`${travel+continuationTop-exitHalf-gap}px`:savedHeight;
  if(lane.style.height!==height)lane.style.height=height;
  holdEnd=pinned?parseFloat(height)-stageHeight:0;
  start=documentTop(lane)-pinTop;
  headingBoxes=headings.map(node=>({node,top:documentTop(node),height:node.offsetHeight||1}));
  lane.dataset.workflowCameraViewport=String(cameraViewport);
  drawWorkflowConnections(track);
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
  // Locked drawer rerenders restore the complete camera point, not only X.
  const raw=restoreReading&&pinned&&Number.isFinite(remembered.raw)?remembered.raw:win.scrollY-start;
  // Once both samples are outside this camera, leave its settled styles alone.
  // Re-entering in either direction still evaluates the same path immediately.
  const margin=win.innerHeight||900;
  if(initialized&&!restoreReading&&pinned&&((raw>travel+margin&&lastRaw>travel+margin)||(raw < -margin&&lastRaw < -margin))){lastRaw=raw;return;}
  lastRaw=raw;
  const path=pinned?workflowScrollPath(raw,cameraViewport,distance):{x:clamp(viewport.scrollLeft,0,distance),y:0,phase:'native'};
  x=restoreReading?clamp(remembered.x,0,distance):path.x;
  lift=restoreReading&&pinned?(remembered.lift||0):pinned?path.y+Math.max(0,raw-holdEnd):0;
  lane.dataset.workflowPhase=path.phase;
  const canvasActive=pinned&&raw>-(win.innerHeight||900)&&raw<travel+(win.innerHeight||900);
  html.toggleAttribute('data-workflow-canvas',canvasActive);
  if(canvasActive)html.style.setProperty('--workflow-canvas',win.getComputedStyle(chapter).getPropertyValue('--xdr-ground'));

  const entrance=pinned&&lane.dataset.workflowLayout!=='projects'?workflowEntrancePose(raw,cameraViewport,distance):{opacity:1,scale:1};
  lane.style.setProperty('--workflow-panel-opacity',String(entrance.opacity));
  lane.style.setProperty('--workflow-panel-scale',String(entrance.scale));
  for(const {node,top,height} of headingBoxes){
   if(node===gallery&&gallery.parentNode===sticky)continue;
   const screenTop=top-win.scrollY,h=win.innerHeight||900;
   const appear=quiet()?1:smooth((h-screenTop)/(h*.5));
   const leave=quiet()?0:smooth(-screenTop/Math.max(1,height));
   node.style.setProperty('--workflow-heading-y',`${((1-appear)*28-leave*18).toFixed(3)}px`);
   node.style.setProperty('--workflow-heading-opacity',String(.55+.45*appear-.18*leave));
   node.style.setProperty('--workflow-heading-scale',String(.985+.015*appear));
  }
  if(restoreReading&&!pinned)viewport.scrollLeft=x;
  initialized=true;
  const turnLift=`${lift.toFixed(3)}px`;
  if(turnLift!==lastLift){lane.style.setProperty('--workflow-turn-y',turnLift);lastLift=turnLift;}
  const transform=pinned?`${(-x).toFixed(2)}px`:'0px';
  if(transform!==lastTransform){track.style.setProperty('--workflow-x',transform);lastTransform=transform;}
  const progress=(distance?x/distance:1).toFixed(4);
  if(progress!==lastRead){lane.style.setProperty('--workflow-read',progress);lastRead=progress;}
  if(following?.style){
   // Release the completed chapter from the transformed camera plane. Keeping
   // a zero transform/clip on a large video section needlessly composites it
   // during later scrolling and can expose subpixel rounding at rest.
   following.dataset.workflowContinuation=pinned&&path.phase!=='continuation'?'true':'false';
   following.dataset.workflowWaiting=String(pinned&&['approach','enter','horizontal'].includes(path.phase));
   following.style.setProperty('--workflow-continuation-clip',pinned?`${workflowContinuationClip(raw,cameraViewport,distance,continuationHidden).toFixed(3)}px`:'0px');
   following.style.setProperty('--workflow-continuation-x',pinned?`${Math.max(0,distance-x).toFixed(3)}px`:'0px');
   // The next section shares the camera's Y as well as X. At release this
   // compensation reaches zero and natural document flow carries it onward.
   following.style.setProperty('--workflow-continuation-y',pinned?`${(path.y+Math.max(0,raw)-travel+exitHalf).toFixed(3)}px`:'0px');
  }
  const visible=offsets.map((offset,index)=>({...offset,index})).filter(offset=>offset.right>x+2&&offset.left<x+width-2);
  const first=visible[0]?.index||0,last=visible.at(-1)?.index??first;
  const label=`${String(first+1).padStart(2,'0')}${last===first?'':'–'+String(last+1).padStart(2,'0')} / ${String(stops.length).padStart(2,'0')}`;
  if(position&&label!==lastPosition){position.textContent=label;lastPosition=label;}
  if(previous)previous.disabled=x<=1;
  if(next)next.disabled=x>=distance-1;
 }

 function browseTo(target,{animate=false,readingInset}={}){
  if(dead||locked())return;
  if(dirty)measure();
  target=clamp(target,0,distance);
  if(pinned){
   const top=start+(Number.isFinite(readingInset)?workflowScrollForReadingX(target,cameraViewport,distance,readingInset):workflowScrollForX(target,cameraViewport,distance));
   if(animate&&!quiet()&&scrollClock?.scrollTo)scrollClock.scrollTo(top,{duration:.48});
   else{scrollClock?.cancelMomentum();win.scrollTo({top:Math.max(0,top),behavior:'instant'});}
  }else viewport.scrollTo({left:target,behavior:animate&&!quiet()?'smooth':'instant'});
  schedule();
 }
 function reveal(stop,control){
  if(mobileView==='project'&&phone.matches){stop.scrollIntoView?.({block:'nearest',behavior:'instant'});return;}
  const index=stops.indexOf(stop);if(index<0)return;
  if(dirty)measure();
  const bounds=offsets[index];
  let readingInset=0;for(let node=control||stop;node&&node!==sticky;node=node.offsetParent)readingInset+=node.offsetTop||0;
  if(bounds.left<x+6)browseTo(bounds.left-8,{readingInset});
  else if(bounds.right>x+width-6||pinned&&lift < 8-readingInset)browseTo(bounds.right-width+8,{readingInset});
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
  const stop=event.target.closest('[data-reference-workflow-stop]');if(stop)reveal(stop,event.target);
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
  const visibleControls=[...stops[index].querySelectorAll('[data-workflow-step]')].filter(node=>node.dataset.workflowReadingHidden!=='true'&&(!vertical||node.dataset.workflowSelected==='true'));
  const control=(project?visibleControls.find(node=>node.dataset.workflowProjectId===project):null)||visibleControls[0];
  control?.focus({preventScroll:true});reveal(stops[index],control);
 }
 const resize=win.ResizeObserver?new win.ResizeObserver(invalidate):null;
 for(const node of [root,sticky,viewport,track])resize?.observe(node);
 const prefs=win.MutationObserver?new win.MutationObserver(invalidate):null;
 prefs?.observe(html,{attributes:true,attributeFilter:['data-reduced-motion','data-inspector-open','data-scroll-locked']});
 listen(win,'resize',invalidate,{passive:true});listen(reduced,'change',invalidate);listen(desktop,'change',invalidate);
 listen(win,'keydown',event=>{tabFocus=event.key==='Tab';},true);listen(win,'pointerdown',()=>{tabFocus=false;},true);
 // Horizontal trackpad motion and a mouse drag share the same camera path.
 let drag=null,draggedUntil=0;
 listen(viewport,'wheel',event=>{
  if(!pinned||locked()||event.ctrlKey||Math.abs(event.deltaX)<4||Math.abs(event.deltaX)<Math.abs(event.deltaY)*1.5)return;
  if(x<=0&&event.deltaX<0||x>=distance&&event.deltaX>0)return;
  event.preventDefault();event.stopPropagation();browseTo(x+event.deltaX*(event.deltaMode===1?16:1));
 },{passive:false});
 listen(viewport,'pointerdown',event=>{if(event.pointerType!=='mouse'||event.button!==0||locked())return;drag={id:event.pointerId,clientX:event.clientX,clientY:event.clientY,x,moved:false};});
 listen(win,'pointermove',event=>{
  if(!drag||event.pointerId!==drag.id)return;
  const dx=event.clientX-drag.clientX,dy=event.clientY-drag.clientY;
  if(!drag.moved&&Math.abs(dy)>12&&Math.abs(dy)>Math.abs(dx)){drag=null;return;}
  if(Math.abs(dx)>8)drag.moved=true;
  if(drag.moved){event.preventDefault();browseTo(drag.x-dx);}
 },{passive:false});
 listen(win,'pointerup',()=>{if(drag?.moved)draggedUntil=win.performance.now()+400;drag=null;});
 listen(win,'pointercancel',()=>{drag=null;});
 listen(viewport,'dragstart',event=>event.preventDefault());
 listen(viewport,'click',event=>{if(win.performance.now()<draggedUntil){event.preventDefault();event.stopImmediatePropagation();}},true);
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
  if(dead)return;readingPositions.set(chapter,{id:viewport.id,x,lift,raw:lastRaw,nextProject,mobileView,matrixX:mobileView==='all'?x:matrixX});dead=true;html.removeAttribute('data-workflow-canvas');html.style.removeProperty('--workflow-canvas');unsubscribe?.();win.cancelAnimationFrame(frame);
  resize?.disconnect();prefs?.disconnect();disposeReadingPreferences();cleanups.forEach(cleanup=>cleanup());
   lane.style.height=savedHeight;lane.style.removeProperty('--workflow-read');lane.style.removeProperty('--workflow-turn-y');lane.style.removeProperty('--workflow-stage-height');track.style.removeProperty('--workflow-x');
   lane.style.removeProperty('--workflow-stop-width');lane.style.removeProperty('--workflow-row-fit');for(const key of ['opacity','scale'])lane.style.removeProperty(`--workflow-panel-${key}`);for(const node of headings)for(const key of ['y','opacity','scale'])node.style.removeProperty(`--workflow-heading-${key}`);delete lane.dataset.workflowScroll;delete lane.dataset.workflowPhase;delete lane.dataset.workflowCameraViewport;delete chapter.dataset.referenceWorkflowMounted;
   if(following?.style){following.style.removeProperty('--workflow-continuation-x');following.style.removeProperty('--workflow-continuation-y');following.style.removeProperty('--workflow-continuation-clip');delete following.dataset.workflowContinuation;}
  for(const {scene,marker} of homes){if(marker.parentNode)marker.replaceWith(scene);}
 };
}
