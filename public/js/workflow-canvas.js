import {stageChapterImage,revealChapterImage} from './chapter-assets.js';
import {mountWorkflowCaseStage} from './workflow-case-stage.js';
import {createSlider} from './workflow-case-engine.js';
import {workflowCardTexture} from './workflow-card-texture.js';

import {WORKFLOW_BG_POOL,focalStyle} from './workflow-backgrounds.js';
// The original six-card stage used 380vh of travel for five changes.
const referenceCardTravel = .76;
export function workflowTrackTravel(count,stageHeight){
 return Math.max(0,count-1)*stageHeight*referenceCardTravel;
}
export function trackProgress(scroll,top,span,count){
 if(count<2||span<=0)return 0;
 return Math.max(0,Math.min(count-1,(scroll-top)/span*(count-1)));
}
function workflowSettled(state){
 const nearest=Math.round(state.targetProgress);
 return state.entry>=1&&!state.locked&&state.openPhase==='idle'&&
  Math.abs(state.targetProgress-nearest)<.00001&&Math.abs(state.outputProgress-nearest)<.00001;
}
export function mountWorkflowCanvas(root,clock){
 const chapter=root.querySelector('#chapter-workflows'),rail=chapter?.querySelector('.workflow-rail');
 const cards=[...(rail?.querySelectorAll('[data-workflow-card]')||[])];
 const track=chapter?.querySelector('.workflow-cases-space'),stage=track?.querySelector('.workflow-cases-stage');
 if(!stage||!cards.length)return()=>{};
 const doc=root.ownerDocument,win=doc.defaultView,html=doc.documentElement;
 const reduced=win.matchMedia('(prefers-reduced-motion: reduce)');
 const compactReading=win.matchMedia('(max-width:559px) and (max-height:475px), (max-height:279px)');
 chapter.toggleAttribute('data-workflow-multiple',cards.length>1);
 const canvas=doc.createElement('canvas');canvas.className='workflow-case-canvas';canvas.setAttribute('aria-hidden','true');canvas.hidden=true;
 const backgrounds=doc.createElement('div');backgrounds.className='workflow-scene-background';backgrounds.setAttribute('aria-hidden','true');
 cards.forEach((card,i)=>{
  const scene=doc.createElement('div'),img=doc.createElement('img');scene.dataset.scene=String(i);
  if(i===0)scene.className='is-active';
  const fallback=card.dataset.workflowBgFallback;
  if(fallback)img.addEventListener('error',()=>{img.src=fallback;},{once:true});
  stageChapterImage(img,card.dataset.workflowBgSrc||WORKFLOW_BG_POOL[i%WORKFLOW_BG_POOL.length].src);
  img.alt='';img.decoding='async';img.loading=i===0?'eager':'lazy';
  img.style.cssText=card.dataset.workflowBgFocal||focalStyle(WORKFLOW_BG_POOL[i%WORKFLOW_BG_POOL.length].focalPoint);
  scene.append(img);backgrounds.append(scene);
 });
 const grain=doc.createElement('div');grain.className='workflow-stage-grain';grain.setAttribute('aria-hidden','true');
 stage.prepend(backgrounds);stage.append(canvas,grain);
 let caseStage=null,navHeld=false,heldScroll=0,heldAnimations=[];
 let dead=false,slider=null,assets=[],generation=0,entryStarted=false,hasEntered=false,ready=false;
 let start=0,trackHeight=0,span=0,width=0,height=0,viewWidth=0,viewHeight=0,textureSize='',builtQuiet=false,inView=false,active=-1,pointerDown=null,keyboard=false,keyMode=false,resizeTimer=0,measureFrame=0,lastTarget=-1,syncedScroll=null;
 const quiet=()=>reduced.matches||compactReading.matches||html.dataset.reducedMotion==='true';
 const modalOpen=()=>Boolean(doc.querySelector('#detail-dialog[open]'));
 function activate(index){
  if(index===active||index<0)return;active=index;
  const card=cards[index];canvas.dataset.activeProject=card.dataset.workflowCard;
  backgrounds.querySelectorAll('[data-scene]').forEach((scene,i)=>{scene.classList.toggle('is-active',i===index);if(i===index&&inView)revealChapterImage(scene.querySelector('img'));});
  cards.forEach((c,i)=>{c.dataset.workflowCurrent=String(i===index);});
 }
 function fallback(){chapter.dataset.workflowMotion='static';canvas.hidden=true;cards.forEach(c=>{c.inert=false;});}
 function measure(){
  measureFrame=0;if(dead||navHeld)return;
  // Compositor scale on the returning rail is visual only. Measuring its
  // transformed rectangle here would rebuild all GPU textures mid-dissolve.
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
  }
  const rect=track.getBoundingClientRect();
  start=win.scrollY+rect.top;trackHeight=rect.height;
  visibility();
 }
 function visibility(){
  if(navHeld)return;
  if(caseStage?.isOpen)return;
  const top=start-win.scrollY,wasVisible=inView;
  inView=top+trackHeight>0&&top<win.innerHeight;
  if(inView&&!wasVisible)revealChapterImage(backgrounds.querySelector('.is-active img'));
  if(chapter.dataset.workflowKeyboard!==String(keyboard))chapter.dataset.workflowKeyboard=String(keyboard);
  const hide=!ready||!inView||quiet()||keyboard||modalOpen();
  if(canvas.hidden!==hide)canvas.hidden=hide;
  if(slider&&ready&&inView&&!entryStarted&&top<=win.innerHeight*.8){
   entryStarted=true;hasEntered=true;chapter.dataset.workflowEntry='playing';slider.playEntry();
  }
 }
 function scroll(){
  if(navHeld){if(Math.abs(win.scrollY-heldScroll)>1)win.scrollTo({top:heldScroll,behavior:'instant'});return;}
  visibility();if(html.dataset.chapterJump==='true'||!slider||quiet()||modalOpen()||keyboard||caseStage?.isOpen)return;
  const value=trackProgress(win.scrollY,start,span,cards.length);
  if(syncedScroll!==null&&Math.abs(win.scrollY-syncedScroll)<2){syncedScroll=null;return;}
  syncedScroll=null;
  if(Math.abs(value-lastTarget)<.00001)return;
  lastTarget=value;
  // While the stage is pinned, reuse the reference engine's idle card settle.
  slider.setProgress(value,span>0&&win.scrollY>=start&&win.scrollY<=start+span);
 }
 function snap(index){
  if(dead||navHeld||html.dataset.chapterJump==='true'||!inView||modalOpen()||keyboard||caseStage?.isOpen||span<=0)return;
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
  if(dead||navHeld||html.dataset.chapterJump==='true'||!inView||keyboard)return;
  let nearest=-1;items.forEach((item,i)=>{if(!item.hidden&&(nearest<0||Math.abs(item.progress)<Math.abs(items[nearest].progress)))nearest=i;});
  if(nearest>=0)activate(nearest);
 }
 function motion(state){
  canvas.workflowState=state;caseStage?.motion(state);
  // At an exact stop the live DOM supplies glass, hover and keyboard feedback.
  // Between stops the original textured meshes own every frame of the fold.
  const settled=workflowSettled(state);
  chapter.toggleAttribute('data-workflow-settled',settled);
  chapter.dataset.workflowEntry=state.entry>=1?'complete':'playing';
 }
 let nearStage=false;
 async function configure(){
  if(!nearStage){builtQuiet=quiet();chapter.dataset.workflowMotion=builtQuiet?'static':'loading';measure();return;}
  if(caseStage?.isOpen){caseStage.measure();return;}
  const token=++generation;slider?.destroy();slider=null;ready=false;entryStarted=hasEntered;
  assets.forEach(a=>URL.revokeObjectURL(a.image));assets=[];
  builtQuiet=quiet();chapter.dataset.workflowMotion=builtQuiet?'static':'loading';canvas.hidden=true;measure();textureSize=width+'x'+height;
  if(quiet()||dead){fallback();return;}
  try{
   await doc.fonts.ready;
   const next=await Promise.all(cards.map(card=>workflowCardTexture(card)));
   if(dead||token!==generation){next.forEach(a=>URL.revokeObjectURL(a.image));return;}
   assets=next;
   lastTarget=trackProgress(win.scrollY,start,span,cards.length);
   slider=createSlider(canvas,{projects:next.map((a,i)=>({...a,id:cards[i].dataset.workflowCard,gallery:[]})),nativeTrack:true,openRect:()=>caseStage.rect(),onOpenChange:phase=>caseStage.enginePhase(phase),initialProgress:lastTarget,planeWidth:()=>width,planeHeight:()=>height,skipEntry:hasEntered,
    onFrame:frame,onMotion:motion,onSnap:snap,onReady:()=>{if(dead||token!==generation)return;ready=true;chapter.dataset.workflowMotion='webgl';chapter.dataset.workflowReady='true';measure();slider.setProgress(lastTarget,false);if(navHeld){navHeld=false;visibility();navHeld=true;slider.setNavigationHold(true);}scroll();},
    onError:()=>{if(dead||token!==generation)return;fallback();slider?.destroy();slider=null;},
   });
   slider.resize(viewWidth,viewHeight);slider.setMouse(-10000,-10000);
  }catch(error){fallback();console.warn('Workflow uses the accessible static view.',error);}
 }
 function pickCard(event){
  if(!pointerDown||Math.hypot(event.clientX-pointerDown.x,event.clientY-pointerDown.y)>8){pointerDown=null;return;}
  pointerDown=null;
  const r=canvas.getBoundingClientRect();
  const index=slider?.hitTest((event.clientX-r.left)*canvas.clientWidth/r.width,(event.clientY-r.top)*canvas.clientHeight/r.height);
  const link=cards[index]?.querySelector('.workflow-current-link');
  if(link){link.focus({preventScroll:true});link.click();visibility();}
 }
 const down=event=>{pointerDown={x:event.clientX,y:event.clientY};};
 const cancelPointer=()=>{pointerDown=null;};
 const leave=()=>slider?.setMouse(-10000,-10000);
 const key=event=>{if(event.key==='Tab')keyMode=true;};
 const focus=event=>{
  if(!keyMode||quiet())return;const card=event.target.closest('[data-workflow-card]');if(!card)return;
  keyboard=true;const index=cards.indexOf(card);activate(index);slider?.setProgress(index,false);
  const target=start+span*index/Math.max(cards.length-1,1);win.scrollTo({top:target,behavior:'instant'});visibility();
 };
 const pointer=()=>{keyMode=false;if(keyboard){keyboard=false;visibility();}};
 const blur=()=>win.queueMicrotask(()=>{if(!rail.contains(doc.activeElement)){keyboard=false;visibility();}});
 const lost=event=>{caseStage?.close({immediate:true});event.preventDefault();ready=false;slider?.destroy();slider=null;fallback();};
 const restored=()=>configure();
 function resize(){
  if(navHeld||dead)return;
  caseStage?.measure();measure();scroll();
  if(caseStage?.isOpen)return;
  const needsTexture=textureSize!==width+'x'+height;
  if(builtQuiet!==quiet()||(!builtQuiet&&needsTexture)){
   win.clearTimeout(resizeTimer);resizeTimer=win.setTimeout(configure,150);
  }
 }
 const requestMeasure=()=>{if(!measureFrame&&!dead)measureFrame=win.requestAnimationFrame(resize);};
 caseStage=mountWorkflowCaseStage({
  chapter,stage,canvas,cards,getSlider:()=>slider,quiet,syncLock:()=>clock?.syncLock?.(),
  onReturn(index){
   keyboard=false;keyMode=false;
   // closeItem synchronously centred this stop. Make its live surface available
   // even if Escape interrupted Enter before the next GPU frame was drawn.
   chapter.toggleAttribute('data-workflow-settled',ready&&Boolean(slider));
   requestMeasure();visibility();
  },
 });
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
 const io=new win.IntersectionObserver(entries=>{visibility();if(!nearStage&&entries.some(entry=>entry.isIntersecting)){nearStage=true;void configure();}},{rootMargin:'200px',threshold:[0,.2,.8,1]});io.observe(track);
 const sizeObserver=new win.ResizeObserver(requestMeasure);sizeObserver.observe(root);sizeObserver.observe(stage);
 const prefs=new win.MutationObserver(configure);prefs.observe(html,{attributes:true,attributeFilter:['data-reduced-motion']});
 const dialog=doc.querySelector('#detail-dialog'),modal=new win.MutationObserver(visibility);if(dialog)modal.observe(dialog,{attributes:true,attributeFilter:['open']});
 win.addEventListener('scroll',scroll,{passive:true});win.addEventListener('resize',resize,{passive:true});reduced.addEventListener('change',configure);
 doc.addEventListener('keydown',key,true);doc.addEventListener('pointerdown',pointer,true);rail.addEventListener('focusin',focus);rail.addEventListener('focusout',blur);
 canvas.addEventListener('pointerdown',down,{passive:true});canvas.addEventListener('pointercancel',cancelPointer);canvas.addEventListener('click',pickCard);canvas.addEventListener('pointerleave',leave);
 canvas.addEventListener('webglcontextlost',lost);canvas.addEventListener('webglcontextrestored',restored);configure();
 return()=>{doc.removeEventListener('noor:navigation-toggle',navigation);caseStage.dispose();dead=true;generation++;win.clearTimeout(resizeTimer);slider?.destroy();win.cancelAnimationFrame(measureFrame);io.disconnect();sizeObserver.disconnect();prefs.disconnect();modal.disconnect();win.removeEventListener('scroll',scroll);win.removeEventListener('resize',resize);reduced.removeEventListener('change',configure);doc.removeEventListener('keydown',key,true);doc.removeEventListener('pointerdown',pointer,true);rail.removeEventListener('focusin',focus);rail.removeEventListener('focusout',blur);canvas.remove();backgrounds.remove();grain.remove();assets.forEach(a=>URL.revokeObjectURL(a.image));delete chapter.dataset.workflowMotion;delete chapter.dataset.workflowReady;delete chapter.dataset.workflowMultiple;delete chapter.dataset.workflowSettled;track.style.removeProperty('--workflow-travel');};
}
