// The original settings bow is a symmetric quadratic Bézier, expressed in
// viewport coordinates so a long reader has the same edge as a short overlay.
const clamp=value=>Math.max(0,Math.min(1,value));

export function curtainClip(progress){
 const p=clamp(progress),edge=p*100,bow=7.5*Math.sin(Math.PI*p);
 const points=['0 0','100% 0'];
 for(let i=16;i>=0;i--){
  const x=i/16;
  points.push((x*100)+'% '+(edge+4*x*(1-x)*bow).toFixed(3)+'%');
 }
 return 'polygon('+points.join(',')+')';
}

// Enter and return share one duration and retain their original easing.
export function curtainDuration(){return 360;}

export function curtainProgress(elapsed,opening,from=opening?0:1){
 const t=clamp(elapsed);
 return opening?from+(1-from)*(1-(1-t)**3):from*(1-t*t);
}

// The full-page snapshots can animate their clip directly on the browser's
// timeline. Sample the shared curve ahead of time so positioning the edge
// does not invalidate the root's styles on each display refresh.
const clipFrames=new Map(), highRefreshRate=120;
function curtainKeyframes(opening,from,duration){
 const full=from===(opening?0:1);
 if(full&&clipFrames.has(opening))return clipFrames.get(opening);
 const steps=Math.max(1,Math.ceil(duration*highRefreshRate/1000)*2);
 const frames=Array.from({length:steps+1},(_,i)=>{
   const offset=i/steps;
   return {offset,clipPath:curtainClip(curtainProgress(offset,opening,from))};
 });
 if(full)clipFrames.set(opening,frames);
 return frames;
}

export function animateCurtainClip(target,{opening,from=opening?0:1,pseudoElement}){
 const doc=target.ownerDocument,win=doc.defaultView;
 const duration=curtainDuration()*Math.abs((opening?1:0)-from);
 if(!win.Animation||!win.KeyframeEffect||!duration)return null;
 let animation;
 try{
  const effect=new win.KeyframeEffect(target,curtainKeyframes(opening,from,duration),{duration,fill:'both',pseudoElement});
  if(pseudoElement&&effect.pseudoElement!==pseudoElement)return null;
  animation=new win.Animation(effect,doc.timeline);
  if('frameRate' in animation)animation.frameRate=highRefreshRate;
  // Let the browser start after pending style and layer creation. Assigning
  // startTime here would spend the first frames while the surface is unpainted.
  animation.play();
  return animation;
 }catch{
  animation?.cancel();
  return null;
 }
}

export function createCurtainMotion(win){
 let frame=0,sequence=0,animation=null;
 function cancel(){sequence++;win.cancelAnimationFrame(frame);frame=0;animation?.cancel();animation=null;}
 function run({opening,from=opening?0:1,paint,finish,immediate=false,target}){
  cancel();
  const token=sequence;
  const duration=immediate?0:curtainDuration()*Math.abs((opening?1:0)-from);
  if(target&&duration)animation=animateCurtainClip(target,{opening,from});
  const startedAt=win.performance.now();
  function tick(){
   if(sequence!==token)return;
   const elapsed=animation?animation.currentTime??0:win.performance.now()-startedAt;
   const t=duration?clamp(elapsed/duration):1;
   paint(curtainProgress(t,opening,from),t,Boolean(animation));
   if(sequence!==token)return;
   if(t===1){frame=0;animation?.cancel();animation=null;finish?.();}
   else frame=win.requestAnimationFrame(tick);
  }
  tick();
 }
 return {run,cancel};
}
