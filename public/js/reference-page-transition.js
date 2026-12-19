import {animateCurtainClip,createCurtainMotion,curtainClip} from './curved-curtain.js';

export function mountReferencePageTransition(host){
 const doc=host.ownerDocument,win=doc.defaultView,html=doc.documentElement;
 const media=win.matchMedia('(prefers-reduced-motion: reduce)');
 const quiet=()=>doc.hidden||media.matches||html.dataset.reducedMotion==='true';
 const layer=doc.createElement('div'),sheet=doc.createElement('div');
 layer.className='reference-page-transition';layer.hidden=true;layer.dataset.pageTransition='idle';
 layer.setAttribute('aria-hidden','true');sheet.className='reference-page-transition-sheet';
 layer.append(sheet);host.append(layer);
 const motion=createCurtainMotion(win);
 let job=null;
 function cancel(){
  if(!job)return;
  const old=job;job=null;
  motion.cancel();old.settle?.();old.animation?.cancel();old.transition?.skipTransition();
  layer.hidden=true;layer.dataset.pageTransition='idle';sheet.style.removeProperty('background');
  delete html.dataset.pageTransition;delete html.dataset.curtainDirection;
  html.style.removeProperty('--curtain-clip');
 }
 const reduce=()=>{if(job&&quiet()){job.transition?.skipTransition();job.animation?.cancel();job.settle?.();}};
 media.addEventListener?.('change',reduce);
 doc.addEventListener('visibilitychange',reduce);
 const observer=new win.MutationObserver(reduce);
 observer.observe(html,{attributes:true,attributeFilter:['data-reduced-motion']});
 async function run({direction,commit,background,fileFade=false,libraryFade=false,onError}){
  cancel();
  const token={};job=token;
  const opening=direction!=='return';
  const update=async()=>{
   if(job!==token||token.committed)return false;
   token.committed=true;return commit();
  };
  try{
   if(quiet()){await update();return;}
   if(fileFade||libraryFade){
    html.dataset.pageTransition='file-fade';
    if(!libraryFade&&doc.startViewTransition){
     token.transition=doc.startViewTransition(update);
     await token.transition.ready.catch(()=>{});
     await token.transition.finished;
    }else{
     // Swap the library only while fully covered. No old text under the new view.
     layer.hidden=false;
     const fade=async(opacity)=>{
      token.animation?.cancel();
      token.animation=layer.animate({opacity},{duration:120,easing:'ease-in-out',fill:'both'});
      await token.animation.finished.catch(()=>{});
     };
     await fade([0,1]);
     await update();
     if(job===token&&!quiet())await fade([1,0]);
    }
    return;
   }
   const name=opening?'enter':'return';
   html.dataset.pageTransition='true';html.dataset.curtainDirection=name;
   layer.dataset.pageTransition=opening?'cover':'uncover';
   const snapshot=Boolean(doc.startViewTransition);
   const paint=progress=>{
    const clip=curtainClip(progress);
    if(snapshot)html.style.setProperty('--curtain-clip',clip);
    else sheet.style.clipPath=clip;
   };
   paint(opening?0:1);
   const play=()=>new Promise(resolve=>{
    const finish=()=>{paint(opening?1:0);resolve();};
    token.settle=()=>{motion.cancel();finish();};
    motion.run({target:snapshot?undefined:sheet,opening,paint(progress,t,nativeClip){if(!nativeClip)paint(progress);},immediate:quiet(),finish});
   });
   if(snapshot){
    const transition=doc.startViewTransition(update);
    token.transition=transition;
    try{await transition.ready;}catch{await transition.finished;return;}
    if(job!==token)return;
    // Start with the first visible edge after both snapshots are ready.
    // Counting setup time would make the easing skip part of its travel.
    if(!quiet()){
     const pseudoElement=opening?'::view-transition-new(root)':'::view-transition-old(root)';
     token.animation=animateCurtainClip(html,{opening,pseudoElement});
    }
    if(token.animation)await token.animation.finished.catch(()=>{});
    else if(job===token&&!quiet())await play();
    transition.skipTransition();
    await transition.finished;
   }else{
    // A photographic surface covers the live source on entry and lifts off
    // the restored destination on return. Each direction has one motion.
    if(background)sheet.style.background=background;
    layer.hidden=false;
    if(!opening)await update();
    if(job!==token)return;
    await play();
    if(opening&&job===token)await update();
   }
  }catch(error){
   if(job===token){
    if(!token.committed)await update();
    else onError?.(error);
   }
  }finally{if(job===token)cancel();}
 }
 const block=event=>{if(job&&event.cancelable)event.preventDefault();};
 const keys=event=>{if(['ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' '].includes(event.key)&&!event.metaKey&&!event.ctrlKey&&!event.altKey)block(event);};
 win.addEventListener('wheel',block,{passive:false,capture:true});win.addEventListener('touchmove',block,{passive:false,capture:true});
 doc.addEventListener('keydown',keys,true);
 return {run,cancel,get busy(){return Boolean(job);},dispose(){
  cancel();observer.disconnect();media.removeEventListener?.('change',reduce);doc.removeEventListener('visibilitychange',reduce);
  win.removeEventListener('wheel',block,true);win.removeEventListener('touchmove',block,true);doc.removeEventListener('keydown',keys,true);
  layer.remove();
 }};
}
