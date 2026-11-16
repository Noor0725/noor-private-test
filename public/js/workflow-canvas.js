import {mountWorkflowCaseStage} from './workflow-case-stage.js';
import {createSlider} from './workflow-case-engine.js';
import {workflowCardTexture} from './workflow-card-texture.js';

import {WORKFLOW_BG_POOL,focalStyle} from './workflow-backgrounds.js';
export function trackProgress(scroll,top,span,count){return Math.max(0,Math.min(count-1,(scroll-top)/Math.max(span,1)*(count-1)));}
export function mountWorkflowCanvas(root,_clock,{onProject=()=>{}}={}){
 const chapter=root.querySelector('#chapter-workflows'),rail=chapter?.querySelector('.workflow-rail');
 const cards=[...(rail?.querySelectorAll('[data-workflow-card]')||[])];
 const track=chapter?.querySelector('.workflow-cases-space'),stage=track?.querySelector('.workflow-cases-stage');
 if(!stage||!cards.length)return()=>{};
 const doc=root.ownerDocument,win=doc.defaultView,html=doc.documentElement;
 const reduced=win.matchMedia('(prefers-reduced-motion: reduce)');
 const canvas=doc.createElement('canvas');canvas.className='workflow-case-canvas';canvas.setAttribute('aria-hidden','true');canvas.hidden=true;
 const backgrounds=doc.createElement('div');backgrounds.className='workflow-scene-background';backgrounds.setAttribute('aria-hidden','true');
 cards.forEach((card,i)=>{
  const scene=doc.createElement('div'),img=doc.createElement('img');scene.dataset.scene=String(i);
  if(i===0)scene.className='is-active';
  img.src=card.dataset.workflowBgSrc||WORKFLOW_BG_POOL[i%WORKFLOW_BG_POOL.length].src;
  img.alt='';img.decoding='async';img.loading=i===0?'eager':'lazy';
  img.style.cssText=card.dataset.workflowBgFocal||focalStyle(WORKFLOW_BG_POOL[i%WORKFLOW_BG_POOL.length].focalPoint);
  scene.append(img);backgrounds.append(scene);
 });
 const grain=doc.createElement('div');grain.className='workflow-stage-grain';grain.setAttribute('aria-hidden','true');
 const hover=doc.createElement('div');hover.className='workflow-card-hover';stage.prepend(backgrounds);stage.append(canvas,grain,hover);
 let caseStage=null,navHeld=false,heldScroll=0,heldAnimations=[];
 let dead=false,slider=null,assets=[],links=new Map(),generation=0,entryStarted=false,hasEntered=false,ready=false;
 let start=0,span=1,width=440,height=540,inView=false,active=-1,pointerDown=null,keyboard=false,keyMode=false,resizeTimer=0,measureFrame=0,syncScroll=null,lastTarget=-1;
 const quiet=()=>reduced.matches||html.dataset.reducedMotion==='true';
 const modalOpen=()=>Boolean(doc.querySelector('#detail-dialog[open]'));
 function activate(index){
  if(index===active||index<0)return;active=index;
  const card=cards[index];canvas.dataset.activeProject=card.dataset.workflowCard;
  backgrounds.querySelectorAll('[data-scene]').forEach((scene,i)=>scene.classList.toggle('is-active',i===index));
  cards.forEach((c,i)=>{c.dataset.workflowCurrent=String(i===index);});
  if(!modalOpen())onProject(card.dataset.workflowCard);
 }
 function fallback(){chapter.dataset.workflowMotion='static';canvas.hidden=true;cards.forEach(c=>{c.inert=false;});}
 function measure(){
  measureFrame=0;if(dead||navHeld)return;
  const scale=Math.min(1,(win.innerWidth-64)/440,(win.innerHeight-140)/540);
  width=440*Math.max(.35,scale);height=540*Math.max(.35,scale);
  chapter.style.setProperty('--workflow-card-width',`${width}px`);chapter.style.setProperty('--workflow-card-height',`${height}px`);chapter.style.setProperty('--workflow-card-scale',String(width/440));
  const rect=track.getBoundingClientRect();start=win.scrollY+rect.top;span=Math.max(1,rect.height-win.innerHeight);
  slider?.resize(win.innerWidth,win.innerHeight);visibility();
 }
 function visibility(){
  if(navHeld)return;
  if(caseStage?.isOpen){canvas.hidden=quiet();return;}
  const rect=track.getBoundingClientRect();inView=rect.bottom>0&&rect.top<win.innerHeight;
  chapter.dataset.workflowKeyboard=String(keyboard);
  canvas.hidden=!ready||!inView||quiet()||keyboard||modalOpen();
  if(slider&&ready&&inView&&!entryStarted&&rect.top<=win.innerHeight*.18){
   entryStarted=true;hasEntered=true;chapter.dataset.workflowEntry='playing';slider.playEntry();
  }
 }
 function scroll(){
  if(navHeld){if(Math.abs(win.scrollY-heldScroll)>1)win.scrollTo({top:heldScroll,behavior:'instant'});return;}
  visibility();if(html.dataset.chapterJump==='true'||!slider||quiet()||modalOpen()||keyboard||caseStage?.isOpen)return;
  const value=trackProgress(win.scrollY,start,span,cards.length);
  if(syncScroll!==null&&Math.abs(win.scrollY-syncScroll)<2){syncScroll=null;lastTarget=value;return;}
  syncScroll=null;
  if(Math.abs(value-lastTarget)<.00001)return;lastTarget=value;
  // Only the target changes. The reference engine owns outputY/lerp/velocity.
  slider.setProgress(value,win.scrollY>=start&&win.scrollY<=start+span);
 }
 function snap(index){
  if(dead||navHeld||html.dataset.chapterJump==='true'||!inView||modalOpen()||keyboard)return;
  const rect=track.getBoundingClientRect();
  if(rect.top>1||rect.bottom<win.innerHeight-1)return;
  // The stage stays still while the native scroll offset catches up to its
  // snapped target. No smooth-scroll loop and no wheel/touch interception.
  const target=start+span*index/Math.max(cards.length-1,1);
  if(Math.abs(win.scrollY-target)>1){syncScroll=target;lastTarget=index;win.scrollTo({top:target,behavior:'instant'});}
 }
 function frame(items){
  if(dead||navHeld||html.dataset.chapterJump==='true'||!inView||keyboard)return;
  let nearest=-1;items.forEach((item,i)=>{if(!item.hidden&&(nearest<0||Math.abs(item.progress)<Math.abs(items[nearest].progress)))nearest=i;});
  if(nearest>=0)activate(nearest);
 }
 function motion(state){
  canvas.workflowState=state;caseStage?.motion(state);
  chapter.dataset.workflowEntry=state.entry>=1?'complete':'playing';
 }
 async function configure(){
  await caseStage?.close({immediate:true});
  const token=++generation;slider?.destroy();slider=null;ready=false;entryStarted=false;
  assets.forEach(a=>{URL.revokeObjectURL(a.image);URL.revokeObjectURL(a.pickImage);URL.revokeObjectURL(a.liftImage);});assets=[];links.clear();
  chapter.dataset.workflowMotion=quiet()?'static':'loading';canvas.hidden=true;measure();
  if(quiet()||dead){fallback();return;}
  try{
   await doc.fonts.ready;
   const next=await Promise.all(cards.map((card,i)=>workflowCardTexture(card,i,cards.length,i*8+1)));
   if(dead||token!==generation){next.forEach(a=>{URL.revokeObjectURL(a.image);URL.revokeObjectURL(a.pickImage);URL.revokeObjectURL(a.liftImage);});return;}
   assets=next;next.forEach(a=>a.links.forEach(({id,link})=>links.set(id,link)));
   lastTarget=trackProgress(win.scrollY,start,span,cards.length);
   slider=createSlider(canvas,{projects:next.map((a,i)=>({...a,id:cards[i].dataset.workflowCard,gallery:[]})),pickImages:next.map(a=>a.pickImage),nativeTrack:true,openRect:()=>caseStage.rect(),onOpenChange:phase=>caseStage.enginePhase(phase),initialProgress:lastTarget,planeWidth:()=>width,planeHeight:()=>height,skipEntry:hasEntered,
    onFrame:frame,onMotion:motion,onSnap:snap,onReady:()=>{if(dead||token!==generation)return;ready=true;chapter.dataset.workflowMotion='webgl';chapter.dataset.workflowReady='true';measure();slider.setProgress(lastTarget,true);if(navHeld){navHeld=false;visibility();navHeld=true;slider.setNavigationHold(true);}scroll();},
    onError:()=>{if(dead||token!==generation)return;fallback();slider?.destroy();slider=null;},
   });
   slider.resize(win.innerWidth,win.innerHeight);slider.setMouse(-10000,-10000);
  }catch(error){fallback();console.warn('Workflow uses the accessible static view.',error);}
 }
 function pointerMove(event){
  if(event.pointerType==='touch'||caseStage?.isOpen)return;
  const s=canvas.workflowState,r=canvas.getBoundingClientRect(),x=event.clientX-r.left,y=event.clientY-r.top;
  chapter.dataset.cardHover=String(!!s&&Math.abs(s.outputProgress-Math.round(s.outputProgress))<.00001&&Math.abs(x-r.width/2)<width/2&&Math.abs(y-r.height/2)<height/2);
 }
 function pointerUp(event){
  if(!pointerDown||Math.hypot(event.clientX-pointerDown.x,event.clientY-pointerDown.y)>8){pointerDown=null;return;}
  pointerDown=null;const r=canvas.getBoundingClientRect(),id=slider?.hitTest(event.clientX-r.left,event.clientY-r.top),link=links.get(id);if(link){link.focus({preventScroll:true});link.click();visibility();}
 }
 const down=event=>{pointerDown={x:event.clientX,y:event.clientY};};
 const leave=()=>{chapter.dataset.cardHover='false';slider?.setMouse(-10000,-10000);};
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
 const resize=()=>{if(navHeld)return;if(caseStage?.isOpen){caseStage.measure();measure();return;}win.clearTimeout(resizeTimer);resizeTimer=win.setTimeout(configure,180);};
 const requestMeasure=()=>{if(!measureFrame&&!dead)measureFrame=win.requestAnimationFrame(()=>{measure();scroll();});};
 caseStage=mountWorkflowCaseStage({chapter,stage,canvas,cards,getSlider:()=>slider,quiet,onReturn:index=>{keyboard=false;keyMode=false;onProject(cards[index].dataset.workflowCard);visibility();}});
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
 const io=new win.IntersectionObserver(visibility,{rootMargin:'200px',threshold:[0,.2,.8,1]});io.observe(track);
 const sizeObserver=new win.ResizeObserver(requestMeasure);sizeObserver.observe(root);
 const prefs=new win.MutationObserver(configure);prefs.observe(html,{attributes:true,attributeFilter:['data-reduced-motion']});
 const dialog=doc.querySelector('#detail-dialog'),modal=new win.MutationObserver(visibility);if(dialog)modal.observe(dialog,{attributes:true,attributeFilter:['open']});
 win.addEventListener('scroll',scroll,{passive:true});win.addEventListener('resize',resize,{passive:true});reduced.addEventListener('change',configure);
 doc.addEventListener('keydown',key,true);doc.addEventListener('pointerdown',pointer,true);rail.addEventListener('focusin',focus);rail.addEventListener('focusout',blur);
 canvas.addEventListener('pointermove',pointerMove,{passive:true});canvas.addEventListener('pointerdown',down,{passive:true});canvas.addEventListener('pointerup',pointerUp);canvas.addEventListener('pointerleave',leave);
 canvas.addEventListener('webglcontextlost',lost);canvas.addEventListener('webglcontextrestored',restored);configure();
 return()=>{doc.removeEventListener('noor:navigation-toggle',navigation);caseStage.dispose();dead=true;generation++;win.clearTimeout(resizeTimer);slider?.destroy();win.cancelAnimationFrame(measureFrame);io.disconnect();sizeObserver.disconnect();prefs.disconnect();modal.disconnect();win.removeEventListener('scroll',scroll);win.removeEventListener('resize',resize);reduced.removeEventListener('change',configure);doc.removeEventListener('keydown',key,true);doc.removeEventListener('pointerdown',pointer,true);rail.removeEventListener('focusin',focus);rail.removeEventListener('focusout',blur);canvas.remove();backgrounds.remove();grain.remove();hover.remove();assets.forEach(a=>{URL.revokeObjectURL(a.image);URL.revokeObjectURL(a.pickImage);URL.revokeObjectURL(a.liftImage);});delete chapter.dataset.workflowMotion;delete chapter.dataset.workflowReady;};
}
