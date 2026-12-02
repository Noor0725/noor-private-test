// The original settings bow is a symmetric quadratic Bézier, expressed in
// viewport coordinates so a long reader has the same edge as a short overlay.
const clamp=value=>Math.max(0,Math.min(1,value));

export function curtainClip(progress){
 const p=clamp(progress),edge=(1.06*p-.03)*100,bow=7.5*Math.sin(Math.PI*p);
 const points=['0 0','100% 0'];
 for(let i=16;i>=0;i--){
  const x=i/16;
  points.push((x*100)+'% '+(edge+4*x*(1-x)*bow).toFixed(3)+'%');
 }
 return 'polygon('+points.join(',')+')';
}

// Original reference-settings and reference-page-transition mask timings.
export function curtainDuration(opening){return opening?340:240;}

export function curtainProgress(elapsed,opening,from=opening?0:1){
 const t=clamp(elapsed);
 return opening?from+(1-from)*(1-(1-t)**3):from*(1-t*t);
}

export function createCurtainMotion(win){
 let frame=0,sequence=0;
 function cancel(){sequence++;win.cancelAnimationFrame(frame);frame=0;}
 function run({opening,from=opening?0:1,paint,finish,immediate=false,startedAt=win.performance.now()}){
  cancel();
  const token=sequence;
  const duration=immediate?0:curtainDuration(opening)*Math.abs((opening?1:0)-from);
  function tick(){
   if(sequence!==token)return;
   const t=duration?clamp((win.performance.now()-startedAt)/duration):1;
   paint(curtainProgress(t,opening,from),t);
   if(sequence!==token)return;
   if(t===1){frame=0;finish?.();}
   else frame=win.requestAnimationFrame(tick);
  }
  tick();
 }
 return {run,cancel};
}
