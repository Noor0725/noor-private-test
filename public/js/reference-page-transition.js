import {curtainClip,curtainDuration,curtainProgress} from './curved-curtain.js';

// Both compositor snapshots cover the viewport at their own reading positions.
// Only the upper surface is clipped. The destination is already laid out when
// the edge starts moving, including when the user returns to a scrolled list.
function curtainFrames(opening){
 return Array.from({length:25},(_,i)=>{
  const offset=i/24;
  return {offset,clipPath:curtainClip(curtainProgress(offset,opening))};
 });
}

export function mountReferencePageTransition(host){
 const doc=host.ownerDocument,win=doc.defaultView,html=doc.documentElement;
 const media=win.matchMedia('(prefers-reduced-motion: reduce)');
 const quiet=()=>doc.hidden||media.matches||html.dataset.reducedMotion==='true';
 const layer=doc.createElement('div'),sheet=doc.createElement('div');
 layer.className='reference-page-transition';layer.hidden=true;layer.dataset.pageTransition='idle';
 layer.setAttribute('aria-hidden','true');sheet.className='reference-page-transition-sheet';
 layer.append(sheet);host.append(layer);
 const frames={enter:curtainFrames(true),return:curtainFrames(false)};
 // Install the keyframes before asking the browser to capture the old page.
 // This also works on WebKit versions without WAAPI pseudo-element targeting.
 const style=doc.createElement('style');
 style.textContent=Object.entries(frames).map(([name,steps])=>
  '@keyframes noor-curtain-'+name+'{'+steps.map(({offset,clipPath})=>offset*100+'%{clip-path:'+clipPath+'}').join('')+'}'
 ).join('\n');
 doc.head.append(style);
 let job=null;
 function cancel(){
  if(!job)return;
  const old=job;job=null;
  old.transition?.skipTransition();old.animation?.cancel();
  layer.hidden=true;layer.dataset.pageTransition='idle';sheet.style.removeProperty('background');
  delete html.dataset.pageTransition;delete html.dataset.curtainDirection;
  html.style.removeProperty('--curtain-duration');
 }
 const reduce=()=>{if(job&&quiet()){job.transition?.skipTransition();job.animation?.finish();}};
 media.addEventListener?.('change',reduce);
 doc.addEventListener('visibilitychange',reduce);
 const observer=new win.MutationObserver(reduce);
 observer.observe(html,{attributes:true,attributeFilter:['data-reduced-motion']});
 async function run({direction,commit,background,onError}){
  cancel();
  const token={};job=token;
  const opening=direction!=='return';
  const update=async()=>{
   if(job!==token||token.committed)return false;
   token.committed=true;return commit();
  };
  try{
   if(quiet()){await update();return;}
   const name=opening?'enter':'return',duration=curtainDuration(opening);
   html.dataset.pageTransition='true';html.dataset.curtainDirection=name;
   html.style.setProperty('--curtain-duration',duration+'ms');
   layer.dataset.pageTransition=opening?'cover':'uncover';
   if(doc.startViewTransition){
    token.transition=doc.startViewTransition(update);
    token.transition.ready.catch(()=>{});
    await token.transition.finished;
   }else{
    // Browsers without viewport snapshots keep the source on screen until a
    // photographic curtain covers it. Restore the destination before uncovering.
    if(background)sheet.style.background=background;
    layer.hidden=false;
    const play=async(key,time)=>{
     token.animation=sheet.animate(frames[key],{duration:quiet()?0:time,fill:'both'});
     await token.animation.finished;
    };
    await play('enter',duration*.5);
    if(job!==token)return;
    await update();
    if(job!==token)return;
    layer.dataset.pageTransition='uncover';await play('return',duration*.5);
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
  layer.remove();style.remove();
 }};
}
