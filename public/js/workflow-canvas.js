import {createSlider,SLIDER} from './workflow-case-engine.js';
import {workflowCardTexture} from './workflow-card-texture.js';

// The finite column stays in document flow. The fixed canvas is a drawing
// surface; wheel/touch remain native and no chapter is pinned.
export function mountWorkflowCanvas(root,_clock,{onProject=()=>{}}={}){
 const chapter=root.querySelector('#chapter-workflows'),rail=chapter?.querySelector('.workflow-rail');
 const cards=[...(rail?.querySelectorAll('[data-workflow-card]')||[])];
 if(!chapter||!cards.length)return()=>{};
 const doc=root.ownerDocument,win=doc.defaultView,html=doc.documentElement;
 const reduced=win.matchMedia('(prefers-reduced-motion: reduce)');
 const canvas=doc.createElement('canvas');canvas.className='workflow-case-canvas';canvas.setAttribute('aria-hidden','true');
 let dead=false,slider=null,assets=[],links=new Map(),generation=0,entryStarted=false,hasEntered=false,ready=false;
 let measureFrame=0,start=0,viewHeight=0,top=0,inView=false,selected='',pointerDown=null,keyboard=false,keyMode=false,resizeTimer=0;
 const quiet=()=>reduced.matches||html.dataset.reducedMotion==='true';
 function fallback(){chapter.dataset.workflowMotion='static';canvas.hidden=true;}
 function visibility(){
  const r=chapter.getBoundingClientRect();inView=r.bottom>0&&r.top<win.innerHeight;
  chapter.dataset.workflowKeyboard=String(keyboard);
  canvas.hidden=!ready||!inView||quiet()||keyboard||Boolean(doc.querySelector('#detail-dialog[open]'));
  canvas.style.clipPath=`inset(${Math.max(0,r.top-top)}px 0 ${Math.max(0,top+viewHeight-r.bottom)}px 0)`;
  if(slider&&inView&&!entryStarted){const first=cards[0].getBoundingClientRect();if(first.top+first.height/2<win.innerHeight*.55){entryStarted=true;hasEntered=true;chapter.dataset.workflowEntry='playing';slider.playEntry();}}
 }
 function measure(){
  measureFrame=0;if(dead)return;
  // Keep the published panel at its native responsive width and font sizes.
  cards.forEach(card=>card.style.height='');
  const contentHeight=Math.max(...cards.map(card=>card.querySelector('.workflow-journey-card-surface').getBoundingClientRect().height));
  cards.forEach(card=>card.style.height=`${contentHeight}px`);
  const size=cards[0].getBoundingClientRect().height;
  viewHeight=size/SLIDER.planeHeightRatio;
  const gap=viewHeight*SLIDER.spacingRatio;top=(win.innerHeight-viewHeight)/2;
  chapter.style.setProperty('--workflow-gap',`${gap}px`);
  canvas.style.top=`${top}px`;canvas.style.width=`${win.innerWidth}px`;canvas.style.height=`${viewHeight}px`;
  const first=cards[0].getBoundingClientRect();start=win.scrollY+first.top+size/2-win.innerHeight/2;
  slider?.resize(win.innerWidth,viewHeight);visibility();
 }
 const resize=()=>{requestMeasure();win.clearTimeout(resizeTimer);resizeTimer=win.setTimeout(configure,180);};
 const requestMeasure=()=>{if(!measureFrame&&!dead)measureFrame=win.requestAnimationFrame(measure);};
 function frame(items){
  if(dead||!inView||keyboard)return;
  let nearest=-1;items.forEach((item,i)=>{if(!item.hidden&&(nearest<0||Math.abs(item.progress)<Math.abs(items[nearest].progress)))nearest=i;});
  if(nearest<0)return;
  const card=cards[nearest],id=card.dataset.workflowCard;canvas.dataset.activeProject=id;
  if(id!==selected){selected=id;cards.forEach(c=>c.dataset.workflowCurrent=String(c===card));if(!doc.querySelector('#detail-dialog[open]'))onProject(id);}
 }
 async function configure(){
  const token=++generation;slider?.destroy();slider=null;ready=false;entryStarted=false;
  assets.forEach(a=>{URL.revokeObjectURL(a.image);URL.revokeObjectURL(a.pickImage);});assets=[];links.clear();fallback();measure();
  if(quiet()||dead)return;
  try{
   await doc.fonts.ready;
   const next=await Promise.all(cards.map((card,i)=>workflowCardTexture(card,i,cards.length,i*8+1)));
   if(dead||token!==generation){next.forEach(a=>{URL.revokeObjectURL(a.image);URL.revokeObjectURL(a.pickImage);});return;}
   assets=next;next.forEach(a=>a.links.forEach(({id,link})=>links.set(id,link)));
   if(!canvas.isConnected)doc.body.append(canvas);
   slider=createSlider(canvas,{projects:next.map((a,i)=>({...a,id:cards[i].dataset.workflowCard,gallery:[]})),pickImages:next.map(a=>a.pickImage),nativePage:()=>win.scrollY-start,planeWidth:()=>cards[0].getBoundingClientRect().width,skipEntry:hasEntered||cards[0].getBoundingClientRect().bottom<0,
    onFrame:frame,onReady:()=>{if(dead||token!==generation)return;ready=true;chapter.dataset.workflowMotion='webgl';chapter.dataset.workflowReady='true';measure();},
    onError:()=>{fallback();slider?.destroy();slider=null;},
   });
   slider.resize(win.innerWidth,viewHeight);slider.setMouse(-10000,-10000);
  }catch(error){fallback();console.warn('Workflow uses the accessible static view.',error);}
 }
 function pointerMove(event){if(event.pointerType!=='touch')slider?.setMouse(event.clientX,event.clientY-top);}
 function pointerUp(event){
  if(!pointerDown||Math.hypot(event.clientX-pointerDown.x,event.clientY-pointerDown.y)>8){pointerDown=null;return;}
  pointerDown=null;const id=slider?.hitTest(event.clientX,event.clientY-top),link=links.get(id);if(link){link.click();visibility();}
 }
 const down=event=>{pointerDown={x:event.clientX,y:event.clientY};};
 const leave=()=>slider?.setMouse(-10000,-10000);
 const focus=()=>{keyboard=keyMode&&rail.contains(doc.activeElement);visibility();};
 const key=event=>{if(event.key==='Tab'){keyMode=true;win.queueMicrotask(focus);}};
 const pointer=()=>{keyMode=false;keyboard=false;visibility();};
 const blur=()=>win.queueMicrotask(focus);
 const lost=event=>{event.preventDefault();ready=false;slider?.destroy();slider=null;fallback();};
 const restored=()=>configure();
 const io=new win.IntersectionObserver(visibility,{rootMargin:'100px'});io.observe(chapter);
 const sizeObserver=new win.ResizeObserver(requestMeasure);sizeObserver.observe(root);
 const prefs=new win.MutationObserver(configure);prefs.observe(html,{attributes:true,attributeFilter:['data-reduced-motion']});
 const dialog=doc.querySelector('#detail-dialog'),modal=new win.MutationObserver(visibility);if(dialog)modal.observe(dialog,{attributes:true,attributeFilter:['open']});
 win.addEventListener('scroll',visibility,{passive:true});win.addEventListener('resize',resize,{passive:true});reduced.addEventListener('change',configure);
 doc.addEventListener('keydown',key,true);doc.addEventListener('pointerdown',pointer,true);rail.addEventListener('focusin',focus);rail.addEventListener('focusout',blur);
 canvas.addEventListener('pointermove',pointerMove,{passive:true});canvas.addEventListener('pointerdown',down,{passive:true});canvas.addEventListener('pointerup',pointerUp);canvas.addEventListener('pointerleave',leave);
 canvas.addEventListener('webglcontextlost',lost);canvas.addEventListener('webglcontextrestored',restored);configure();
 return()=>{dead=true;generation++;win.clearTimeout(resizeTimer);slider?.destroy();win.cancelAnimationFrame(measureFrame);io.disconnect();sizeObserver.disconnect();prefs.disconnect();modal.disconnect();win.removeEventListener('scroll',visibility);win.removeEventListener('resize',resize);reduced.removeEventListener('change',configure);doc.removeEventListener('keydown',key,true);doc.removeEventListener('pointerdown',pointer,true);rail.removeEventListener('focusin',focus);rail.removeEventListener('focusout',blur);canvas.remove();assets.forEach(a=>{URL.revokeObjectURL(a.image);URL.revokeObjectURL(a.pickImage);});delete chapter.dataset.workflowMotion;delete chapter.dataset.workflowReady;};
}
