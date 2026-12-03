import {stageChapterImage,revealChapterImage,prepareProjectPhoto} from './chapter-assets.js';
import {mountWorkflowCaseStage} from './workflow-case-stage.js';
import {createSlider} from './workflow-case-engine.js';
import {workflowCardFonts,workflowCardTexture} from './workflow-card-texture.js';
import {workflowGlassPhotos,workflowSceneMix,mountWorkflowGlass,staticWorkflowGlass} from './workflow-glass.js';

import {WORKFLOW_BG_POOL,focalStyle} from './workflow-backgrounds.js';
// The original six-card stage used 380vh of travel for five changes.
const referenceCardTravel = .76;
const readingStops=new WeakMap();
export function workflowReadingStop(chapter){
 const stop=readingStops.get(chapter);
 return stop&&stop.href===chapter.ownerDocument.defaultView.location.hash?stop:null;
}
export function workflowTrackTravel(count,stageHeight){
 return Math.max(0,count-1)*stageHeight*referenceCardTravel;
}
export function trackProgress(scroll,top,span,count){
 if(count<2||span<=0)return 0;
 const step=span/(count-1),value=Math.max(0,Math.min(count-1,(scroll-top)/step));
 const stop=Math.round(value);
 return Math.abs(value-stop)*step<=8?stop:value;
}
function workflowSettled(state){
 const nearest=Math.round(state.targetProgress);
 return state.entry>=1&&!state.locked&&state.openPhase==='idle'&&
  Math.abs(state.targetProgress-nearest)<.00001&&Math.abs(state.outputProgress-nearest)<.00001;
}
export function mountWorkflowCanvas(root,syncLock){
 const chapter=root.querySelector('#chapter-workflows'),rail=chapter?.querySelector('.workflow-rail');
 const cards=[...(rail?.querySelectorAll('[data-workflow-card]')||[])];
 const track=chapter?.querySelector('.workflow-cases-space'),stage=track?.querySelector('.workflow-cases-stage');
 if(!stage||!cards.length)return()=>{};
 const doc=root.ownerDocument,win=doc.defaultView,html=doc.documentElement;
 const reduced=win.matchMedia('(prefers-reduced-motion: reduce)');
 const touch=win.matchMedia('(any-pointer: coarse)');
 const compactReading=win.matchMedia('(max-width:559px) and (max-height:475px), (max-height:279px)');
 chapter.toggleAttribute('data-workflow-multiple',cards.length>1);
 const canvas=doc.createElement('canvas');canvas.className='workflow-case-canvas';canvas.setAttribute('aria-hidden','true');canvas.hidden=true;
 const backgrounds=doc.createElement('div');backgrounds.className='workflow-scene-background';backgrounds.setAttribute('aria-hidden','true');
 cards.forEach((card,i)=>{
  const scene=doc.createElement('div'),img=doc.createElement('img');scene.dataset.scene=String(i);
  if(i===0)scene.className='is-active';
  scene.style.setProperty('--workflow-row',i+1);card.style.setProperty('--workflow-row',i+1);
  const fallback=card.dataset.workflowBgFallback;
  if(fallback)img.addEventListener('error',()=>{img.src=fallback;},{once:true});
  stageChapterImage(img,card.dataset.workflowBgSrc||WORKFLOW_BG_POOL[i%WORKFLOW_BG_POOL.length].src);
  img.alt='';img.decoding='async';img.loading=i===0?'eager':'lazy';
  img.style.cssText=card.dataset.workflowBgFocal||focalStyle(WORKFLOW_BG_POOL[i%WORKFLOW_BG_POOL.length].focalPoint);
  scene.append(img);backgrounds.append(scene);
 });
 const grain=doc.createElement('div');grain.className='workflow-stage-grain';grain.setAttribute('aria-hidden','true');
 stage.prepend(backgrounds);stage.append(canvas,grain);
 let pinnedPosition=null,parked=-1;
 let caseStage=null,navHeld=false,heldScroll=0,heldAnimations=[],wheelRemainder=0;
 let dead=false,slider=null,generation=0,ready=false;
 let start=0,trackHeight=0,span=0,width=0,height=0,viewWidth=0,viewHeight=0,textureSize='',builtQuiet=false,inView=false,active=-1,pointerDown=null,keyboard=false,keyMode=false,resizeTimer=0,measureFrame=0,lastTarget=-1,syncedScroll=null;
 const quiet=()=>reduced.matches||compactReading.matches||html.dataset.reducedMotion==='true';
 const modalOpen=()=>Boolean(doc.querySelector('#detail-dialog[open]'));
 const scenes=Array.from(backgrounds.children);
 let photoSources,decodedPhotos,sceneMix=workflowSceneMix(0,cards.length);
 function casePhoto(index){
  const img=scenes[index].querySelector('img');
  const glass=decodedPhotos?.[index];
  const photo=img.complete&&img.naturalWidth&&!img.currentSrc.startsWith('data:')
   ?{image:img,x:0,y:0,w:img.naturalWidth,h:img.naturalHeight,aspect:img.naturalWidth/img.naturalHeight}
   :glass;
  return photo?{...photo,glass,get railImage(){return chapter.dataset.workflowMotion==='webgl'?img:null;}}:null;
 }
 function paintScene(progress){
  sceneMix=workflowSceneMix(progress,cards.length);
  for(const [i,scene] of scenes.entries()){
   const alpha=i===sceneMix.lo?'1':i===sceneMix.hi?String(sceneMix.amount):'0';
   if(scene.style.opacity!==alpha)scene.style.opacity=alpha;
  }
 }
 const prepared=new Map();let pendingScroll=null;
 const glassSources=()=>photoSources??=workflowGlassPhotos(cards,backgrounds).then(photos=>(decodedPhotos=photos));
 function staticGlass(i){
  if(staticWorkflowGlass(scenes[i],decodedPhotos?.[i]))cards[i].setAttribute('data-workflow-static-glass','');
 }
 function refreshStaticGlass(){
  cards.forEach((c,i)=>{if(c.hasAttribute('data-workflow-photo-ready'))staticGlass(i);});
 }
 function prepareScene(index){
  if(prepared.has(index))return prepared.get(index);
  const card=cards[index],img=scenes[index].querySelector('img');
  img.loading='eager';
  const result=(async()=>{
   try{await prepareProjectPhoto(img);}
   catch{
    const backup=card.dataset.workflowBgFallback;
    if(backup){
     img.dataset.chapterSrc=backup;
     try{await prepareProjectPhoto(img);}catch{/* Retain the in-place preview offline. */}
    }
   }
   if(chapter.dataset.workflowMotion==='static'){
    await glassSources();
    if(!dead&&chapter.dataset.workflowMotion==='static')staticGlass(index);
   }
   if(!dead)card.setAttribute('data-workflow-photo-ready','');
  })();
  prepared.set(index,result);return result;
 }
 function warmScenes(index){
  const first=Math.max(0,index-1),last=Math.min(cards.length-1,index+1),group=[];
  for(let i=first;i<=last;i++)group.push(prepareScene(i));
  return Promise.all(group).then(()=>{
   if(!dead)for(let i=first;i<=last;i++)cards[i].setAttribute('data-workflow-neighbors-ready','');
  });
 }
 function activate(index){
  if(index===active||index<0)return;active=index;
  const card=cards[index];canvas.dataset.activeProject=card.dataset.workflowCard;
  backgrounds.querySelectorAll('[data-scene]').forEach((scene,i)=>{scene.classList.toggle('is-active',i===index);});
  if(inView)warmScenes(index);
  cards.forEach((c,i)=>{c.dataset.workflowCurrent=String(i===index);});
 }
 function pin(index,force=false){
  parked=index;
  const fixed=chapter.dataset.workflowMotion!=='static';
  if(force||pinnedPosition?.index!==index||pinnedPosition.fixed!==fixed){
   const bounds=(fixed?track:cards[index]).getBoundingClientRect();
   const offset=fixed?workflowTrackTravel(cards.length,stage.clientHeight)*index/Math.max(1,cards.length-1):(bounds.height-win.innerHeight)/2;
   const origin=caseStage?.originFor(index);
   const sameViewport=origin&&origin.width===win.innerWidth&&origin.height===win.innerHeight;
   pinnedPosition={index,fixed,top:sameViewport?origin.top:Math.max(0,win.scrollY+bounds.top+offset)};
  }
  if(Math.abs(win.scrollY-pinnedPosition.top)>.55)win.scrollTo({top:pinnedPosition.top,behavior:'instant'});
  wheelRemainder=0;
  if(force||lastTarget!==index){
   slider?.settleAt(index);
   revealChapterImage(backgrounds.children[index].querySelector('img'));
  }
  lastTarget=index;activate(index);
  if(fixed)paintScene(index);
  chapter.toggleAttribute('data-workflow-settled',true);
 }
 function fallback(){
  ready=false;delete chapter.dataset.workflowReady;chapter.dataset.workflowMotion='static';canvas.hidden=true;
  if(backgrounds.parentElement!==rail)rail.prepend(backgrounds);
  for(const scene of backgrounds.children)scene.style.removeProperty('opacity');
  refreshStaticGlass();
  if(caseStage?.heldIndex!=null)pin(caseStage.heldIndex);
  caseStage?.measure();caseStage?.railReady();
 }
 function measure(){
  measureFrame=0;if(dead||navHeld)return;
  // Texture dimensions come from the untransformed layout box.
  const box=win.getComputedStyle(cards[0]);
  const w=parseFloat(box.width),h=parseFloat(box.height),vw=stage.clientWidth,vh=stage.clientHeight;
  const sizeChanged=width!==w||height!==h||viewWidth!==vw||viewHeight!==vh;
  width=w;height=h;viewWidth=vw;viewHeight=vh;
  span=chapter.dataset.workflowMotion==='static'?0:workflowTrackTravel(cards.length,vh);
  const travel=span+'px';
  if(track.style.getPropertyValue('--workflow-travel')!==travel)track.style.setProperty('--workflow-travel',travel);
  if(sizeChanged){
   chapter.style.setProperty('--workflow-card-width',width+'px');
   chapter.style.setProperty('--workflow-card-height',height+'px');
   if(vw&&vh)slider?.resize(vw,vh);
   if(chapter.dataset.workflowMotion==='static')refreshStaticGlass();
  }
  const rect=track.getBoundingClientRect();
  start=win.scrollY+rect.top;trackHeight=rect.height;pinnedPosition=null;
  visibility();
 }
 function visibility(){
  if(navHeld)return;
  const top=start-win.scrollY,wasVisible=inView;
  inView=top+trackHeight>0&&top<win.innerHeight;
  if(inView&&chapter.dataset.workflowMotion==='static'){
   const rowHeight=scenes[0].offsetHeight;
   if(rowHeight)activate(Math.max(0,Math.min(cards.length-1,Math.floor((win.innerHeight/2-top)/rowHeight))));
  }
  if(inView&&!wasVisible)warmScenes(Math.max(active,0));
  if(chapter.dataset.workflowKeyboard!==String(keyboard))chapter.dataset.workflowKeyboard=String(keyboard);
  const hide=!ready||!inView||quiet();
  if(canvas.hidden!==hide)canvas.hidden=hide;
 }
 function readingIndex(){
  const held=caseStage?.heldIndex;
  if(held!=null)return held;
  const origin=caseStage?.originFor(parked);
  return origin&&Math.abs(win.scrollY-origin.top)<1?parked:null;
 }
 function scroll(){
  if(navHeld){if(Math.abs(win.scrollY-heldScroll)>1)win.scrollTo({top:heldScroll,behavior:'instant'});return;}
  if(caseStage?.heldIndex!=null){pin(caseStage.heldIndex);return;}
  visibility();if(html.dataset.chapterJump==='true'||!slider||quiet()||modalOpen()||keyboard||caseStage?.isOpen)return;
  if(readingIndex()!=null)return;
  const value=trackProgress(win.scrollY,start,span,cards.length);
  if(syncedScroll!==null&&Math.abs(win.scrollY-syncedScroll)<2){syncedScroll=null;return;}
  syncedScroll=null;
  if(Math.abs(value-lastTarget)<.00001)return;
  // A fast scroll can overtake prefetch. Finish the actual intervening
  // photographs before the first fold draws their antialiased corners.
  const from=canvas.workflowState?.outputProgress??value;
  const first=Math.floor(Math.min(from,value)),last=Math.ceil(Math.max(from,value));
  const missing=cards.slice(first,last+1).flatMap((c,i)=>c.hasAttribute('data-workflow-photo-ready')?[]:[prepareScene(first+i)]);
  if(missing.length){
   if(!pendingScroll)pendingScroll=Promise.all(missing).then(()=>{pendingScroll=null;if(!dead&&ready)scroll();});
   return;
  }
  lastTarget=value;pointerDown=null;
  if(value!==active)chapter.removeAttribute('data-workflow-settled');
  // While the stage is pinned, reuse the reference engine's idle card settle.
  slider.setProgress(value,span>0&&win.scrollY>=start&&win.scrollY<=start+span);
 }
 function snap(index){
  if(dead||navHeld||html.dataset.chapterJump==='true'||!inView||modalOpen()||keyboard||caseStage?.heldIndex!=null||span<=0)return;
  const top=start-win.scrollY;
  if(top>1||top+trackHeight<viewHeight-1)return;
  const destination=start+span*index/(cards.length-1);
  lastTarget=index;
  if(Math.abs(win.scrollY-destination)>1){
   syncedScroll=destination;
   win.scrollTo({top:destination,behavior:'instant'});
  }
 }
 function frame(items){
  if(dead||navHeld||caseStage?.heldIndex!=null||html.dataset.chapterJump==='true'||!inView||keyboard)return;
  let nearest=-1;items.forEach((item,i)=>{if(!item.hidden&&(nearest<0||Math.abs(item.progress)<Math.abs(items[nearest].progress)))nearest=i;});
  if(nearest>=0)activate(nearest);
 }
 function motion(state){
  canvas.workflowState=state;
  if(caseStage?.heldIndex!=null)return;
  paintScene(state.outputProgress);
  // Settling enables hit testing. The same mesh stays on screen.
  const settled=workflowSettled(state);
  chapter.toggleAttribute('data-workflow-settled',settled);
  chapter.dataset.workflowEntry=state.entry>=1?'complete':'playing';
 }
 let nearStage=win.location.hash.startsWith('#/workflows')||win.location.hash==='#workflows';
 const density=()=>Math.min(win.devicePixelRatio||1,2.5);
 const sizeKey=()=>[width,height,density(),win.getComputedStyle(cards[0].firstElementChild).paddingLeft].join('/');
 async function configure(){
  builtQuiet=quiet();caseStage?.syncMotion();
  if(builtQuiet){++generation;slider?.destroy();slider=null;fallback();measure();return;}
  if(!ready){if(backgrounds.parentElement!==stage)stage.prepend(backgrounds);chapter.dataset.workflowMotion='loading';measure();}
  if(!nearStage||dead)return;
  const token=++generation;
  textureSize=sizeKey();
  try{
   const selected=readingIndex()??Math.round(trackProgress(win.scrollY,start,span,cards.length));
   const [,photos]=await Promise.all([workflowCardFonts(doc),glassSources(),warmScenes(selected)]);
   if(dead||token!==generation)return;
   decodedPhotos=photos;
   const ratio=density(),next=[];
   // Build the landing card and its neighbors first. Upload the entire small
   // deck before exposing the canvas. Touch can paint between distant cards.
   const order=cards.map((_,i)=>i).sort((a,b)=>Math.abs(a-selected)-Math.abs(b-selected));
   for(const i of order){
    if(touch.matches&&Math.abs(i-selected)>1)await new Promise(resolve=>win.setTimeout(resolve,0));
    if(dead||token!==generation)return;
    next[i]=workflowCardTexture(cards[i],ratio);
   }
   slider?.destroy();slider=null;
   const landing=()=>readingIndex()??trackProgress(win.scrollY,start,span,cards.length);
   let preparedAt=selected;
   while(preparedAt!==Math.round(landing())){
    preparedAt=Math.round(landing());await warmScenes(preparedAt);
    if(dead||token!==generation)return;
   }
   lastTarget=landing();
   slider=createSlider(canvas,{projects:next.map((a,i)=>({...a,id:cards[i].dataset.workflowCard,gallery:[]})),nativeTrack:true,initialProgress:lastTarget,
    mountGlass:(gl,program)=>mountWorkflowGlass(gl,program,photos,backgrounds,()=>sceneMix),planeWidth:()=>width,planeHeight:()=>height,skipEntry:true,
    onFrame:frame,onMotion:motion,onSnap:snap,onReady:()=>{
     if(dead||token!==generation)return;
     ready=true;chapter.dataset.workflowMotion='webgl';chapter.dataset.workflowReady='true';measure();
     const reading=readingIndex();
     if(reading!=null)pin(reading,true);
     // Native scrolling may finish while card textures load. Read its current
     // position again so the same idle snap also runs after initialization.
     else{lastTarget=-1;syncedScroll=null;}
     if(navHeld){navHeld=false;visibility();navHeld=true;slider.setNavigationHold(true);}
     scroll();caseStage.railReady();
    },
    onError:()=>{if(dead||token!==generation)return;fallback();slider?.destroy();slider=null;},
   });
   slider.resize(viewWidth,viewHeight);slider.setMouse(-10000,-10000);
  }catch(error){if(!dead&&token===generation){fallback();console.warn('Workflow uses the accessible static view.',error);}}
 }
 // Some WebKit scroll chains stop at the full-viewport sticky stage. Apply
 // the wheel's native pixel distance once, including travel past either end.
 function wheel(event){
  if(event.defaultPrevented||!event.cancelable||event.ctrlKey||navHeld||modalOpen()||
     chapter.dataset.workflowMotion==='static'||caseStage.heldIndex!==null||Math.abs(event.deltaX)>Math.abs(event.deltaY)||!event.deltaY)return;
  event.preventDefault();parked=-1;pointerDown=null;keyMode=keyboard=false;chapter.dataset.workflowInput='pointer';
  const unit=event.deltaMode===1?16:event.deltaMode===2?win.innerHeight:1;
  const distance=wheelRemainder+event.deltaY*unit,pixels=Math.trunc(distance);
  wheelRemainder=distance-pixels;
  if(pixels){win.scrollBy({top:pixels,behavior:'instant'});scroll();}
 }
 const cancelPointer=()=>{pointerDown=null;};
 const canPick=card=>!caseStage.isOpen&&(chapter.dataset.workflowMotion==='static'||
  ready&&card.dataset.workflowCurrent==='true'&&(keyboard||chapter.hasAttribute('data-workflow-settled')));
 function down(event){
  if(caseStage.heldIndex===null)parked=-1;
  keyMode=false;chapter.dataset.workflowInput='pointer';
  if(keyboard){keyboard=false;visibility();}
  const card=event.target.closest?.('[data-workflow-card]');
  pointerDown=card&&canPick(card)?{card,x:event.clientX,y:event.clientY}:null;
 }
 function guardClick(event){
  const link=event.target.closest?.('.workflow-current-link'),card=link?.closest('[data-workflow-card]');
  if(!card||!rail.contains(card))return;
  const moved=event.detail>0&&(!pointerDown||pointerDown.card!==card||
   Math.hypot(event.clientX-pointerDown.x,event.clientY-pointerDown.y)>8);
  pointerDown=null;
  if(!canPick(card)||moved){event.preventDefault();event.stopImmediatePropagation();return;}
  caseStage.recordPick(card);
 }
 const key=event=>{if(caseStage.heldIndex===null)parked=-1;if(event.key==='Tab'){keyMode=true;chapter.dataset.workflowInput='keyboard';}};
 const focus=event=>{
  if(!keyMode||caseStage.isOpen)return;
  const card=event.target.closest('[data-workflow-card]');if(!card)return;
  const i=cards.indexOf(card),held=caseStage.heldIndex;
  // Tab can select the next card while the previous wheel gesture is draining.
  if(held!=null&&held!==i)caseStage.resumeCooldown(i,caseStage.releaseTime,null);
  if(quiet())return;
  keyboard=true;pin(i,true);visibility();
 };
 const blur=()=>win.queueMicrotask(()=>{if(!rail.contains(doc.activeElement)){keyboard=false;visibility();}});
 const lost=event=>{event.preventDefault();ready=false;slider?.destroy();slider=null;fallback();};
 const restored=()=>configure();
 function resize(){
  if(navHeld||dead)return;
  measure();if(caseStage?.heldIndex!=null&&width&&height)pin(caseStage.heldIndex,true);caseStage?.measure();scroll();
  const needsTexture=nearStage&&textureSize!==sizeKey();
  if(builtQuiet!==quiet()||(!builtQuiet&&needsTexture)){
   win.clearTimeout(resizeTimer);resizeTimer=win.setTimeout(configure,150);
  }
 }
 const requestMeasure=()=>{if(!measureFrame&&!dead)measureFrame=win.requestAnimationFrame(resize);};
 caseStage=mountWorkflowCaseStage({chapter,cards,quiet,pin,syncLock,casePhoto,prepareScene});
 const remembered=workflowReadingStop(chapter);readingStops.delete(chapter);
 const resume=remembered?cards.findIndex(c=>c.dataset.workflowCard===remembered.id):-1;
 const navigation=event=>{
  const next=Boolean(event.detail.open);if(next===navHeld)return;
  if(next){
   heldScroll=win.scrollY;navHeld=true;
   win.clearTimeout(resizeTimer);
   heldAnimations=backgrounds.getAnimations({subtree:true});heldAnimations.forEach(a=>a.pause());
   slider?.setNavigationHold(true);
  }else{
   // Restore a lock-induced offset before resuming; chapter jumps happen after
   // the navigation close event, so deliberate destinations remain untouched.
   if(Math.abs(win.scrollY-heldScroll)>1)win.scrollTo({top:heldScroll,behavior:'instant'});
   navHeld=false;heldAnimations.forEach(a=>a.play());heldAnimations=[];
   slider?.setNavigationHold(false);measure();scroll();
  }
  chapter.dataset.workflowNavHeld=String(next);
 };
 doc.addEventListener('noor:navigation-toggle',navigation);
 const io=new win.IntersectionObserver(entries=>{visibility();if(!nearStage&&entries.some(entry=>entry.isIntersecting)){nearStage=true;void configure();}},{rootMargin:'150% 0px',threshold:[0,.2,.8,1]});io.observe(track);
 const sizeObserver=new win.ResizeObserver(requestMeasure);
 for(const node of [root,stage,track,...root.querySelectorAll('#chapter-overview,#chapter-projects,.workflow-intro')])sizeObserver.observe(node);
 const prefs=new win.MutationObserver(()=>{if(builtQuiet!==quiet())configure();});prefs.observe(html,{attributes:true,attributeFilter:['data-reduced-motion']});
 const dialog=doc.querySelector('#detail-dialog'),modal=new win.MutationObserver(visibility);if(dialog)modal.observe(dialog,{attributes:true,attributeFilter:['open']});
 win.addEventListener('scroll',scroll,{passive:true});win.addEventListener('resize',resize,{passive:true});reduced.addEventListener('change',configure);
 doc.addEventListener('keydown',key,true);win.addEventListener('pointerdown',down,true);win.addEventListener('pointercancel',cancelPointer,true);win.addEventListener('click',guardClick,true);rail.addEventListener('focusin',focus);rail.addEventListener('focusout',blur);
 stage.addEventListener('wheel',wheel,{passive:false});
 canvas.addEventListener('webglcontextlost',lost);canvas.addEventListener('webglcontextrestored',restored);configure();
 if(resume>=0){caseStage.resumeCooldown(resume,remembered.until,remembered.origin);pin(resume,true);}
 return()=>{
  const held=caseStage.heldIndex,index=held??(parked>=0?parked:active);
  const pinned=track.getBoundingClientRect().top<=1&&track.getBoundingClientRect().bottom>=stage.clientHeight-1;
  if(win.location.hash.startsWith('#/workflows')&&index>=0&&(held!==null||parked>=0||pinned&&chapter.hasAttribute('data-workflow-settled')))
   readingStops.set(chapter,{href:win.location.hash,id:cards[index].dataset.workflowCard,until:caseStage.releaseTime,origin:caseStage.originFor(index)});
  stage.removeEventListener('wheel',wheel);doc.removeEventListener('noor:navigation-toggle',navigation);caseStage.dispose();dead=true;generation++;win.clearTimeout(resizeTimer);slider?.destroy();win.cancelAnimationFrame(measureFrame);io.disconnect();sizeObserver.disconnect();prefs.disconnect();modal.disconnect();win.removeEventListener('scroll',scroll);win.removeEventListener('resize',resize);reduced.removeEventListener('change',configure);doc.removeEventListener('keydown',key,true);win.removeEventListener('pointerdown',down,true);win.removeEventListener('pointercancel',cancelPointer,true);win.removeEventListener('click',guardClick,true);rail.removeEventListener('focusin',focus);rail.removeEventListener('focusout',blur);canvas.remove();backgrounds.remove();grain.remove();delete chapter.dataset.workflowMotion;delete chapter.dataset.workflowReady;delete chapter.dataset.workflowMultiple;delete chapter.dataset.workflowSettled;track.style.removeProperty('--workflow-travel');};
}
