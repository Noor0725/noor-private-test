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

export function curtainDuration(opening){return opening?450:375;}

export function curtainProgress(elapsed,opening,from=opening?0:1){
 const t=clamp(elapsed);
 const travel=t*t*(3-2*t);
 return from+((opening?1:0)-from)*travel;
}
