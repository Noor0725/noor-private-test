// Scroll geometry only: no video seeking, timers or extra animation engine.
export function openingKineticValues(value,{compact=false}={}){
 const p=Math.max(0,Math.min(1,Number.isFinite(value)?value:0)),arc=Math.sin(p*Math.PI),exit=Math.max(0,Math.min(1,(p-.78)/.22)),exitEase=exit*exit*(3-2*exit);
 return {'--opening-progress':p.toFixed(4),'--opening-scale':(1-p*(compact?.08:.42)).toFixed(4),
  '--opening-inner-zoom':(1+p*(compact?0:.22)).toFixed(4),'--opening-rotate':`${(-arc*2.5).toFixed(3)}deg`,
  '--opening-tilt':`${(arc*4).toFixed(3)}deg`,'--opening-control-x':`${(-15+p*25).toFixed(3)}%`,
  '--opening-archive-x':`${(15-p*25).toFixed(3)}%`,'--opening-fill':p.toFixed(4),'--opening-copy-tone':Math.max(0,Math.min(1,(p-.38)/.2)).toFixed(4),
  '--opening-slice-x':`${(arc*2.1).toFixed(3)}%`,'--opening-slice-opacity':(arc*.45).toFixed(4),
  '--opening-edge':arc.toFixed(4),'--opening-terrain-rotate':`${(-12+p*24).toFixed(3)}deg`,
  '--opening-terrain-scale':(1+p*.18).toFixed(4),'--opening-draw':(1-p).toFixed(4),'--opening-gesture-opacity':(p*.8*(1-exitEase)).toFixed(4),'--opening-type-opacity':(.22+p*.7).toFixed(4)};
}
