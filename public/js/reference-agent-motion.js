// The source film opens a vertical card stack into a fan in about 650 ms.
// Keep role identities and all existing record/route hooks on the real cards.
export function agentFanLayout(count,width,height=420){
 const compact=width<640;
 // Four central seats become two readable pairs on a phone; side seats remain
 // in normal flow outside the fan, with their own visible tap targets.
 if(compact&&count===4){
  const cardWidth=Math.min(224,(width-52)/2),step=cardWidth+24;
  const rotation=Math.min(2,Math.atan2(Math.max(0,(width-2*cardWidth-24)/2-2),height*.85)*180/Math.PI);
  return {cardWidth,positions:Array.from({length:count},(_,index)=>({x:(index%2-.5)*step,y:Math.floor(index/2)*(height+30),rotation:index%2?rotation:-rotation,stack:index*8,z:count-index}))};
 }
 const cardWidth=Math.min(compact?224:314,width*(compact?.46:count===4?.225:.31));
 const center=(count-1)/2,maxDistance=Math.max(1,center);
 // Fit any actual role count; no repeated decorative agents are invented.
 const rotation=compact?4.5:11;
 const rotationRoom=Math.sin(rotation*Math.PI/180)*height*.85;
 const step=count>1?Math.max(0,Math.min(cardWidth*(compact?.64:.94),(width-cardWidth-rotationRoom*2-16)/(count-1))):0;
 return {cardWidth,positions:Array.from({length:count},(_,index)=>{
  const offset=index-center,distance=Math.abs(offset)/maxDistance;
  return {x:offset*step,y:distance*(compact?31:58),rotation:offset/maxDistance*rotation,stack:Math.abs(offset)*8,z:count-Math.ceil(Math.abs(offset))};
 })};
}

export function mountReferenceAgentMotion(root){
 const fans=[...root.querySelectorAll('[data-reference-agent-fan]')];
 if(!fans.length)return ()=>{};
 const view=root.ownerDocument?.defaultView||window,document=root.ownerDocument||view.document;
 const preference=view.matchMedia('(prefers-reduced-motion: reduce)');
 let disposed=false;
 const reduced=()=>preference.matches||document.documentElement.dataset.reducedMotion==='true';
 const cleanups=fans.map(fan=>{
  const cards=[...fan.querySelectorAll('[data-agent-entry]')];
  if(!cards.length)return ()=>{};
  let frame=0,entryFrame=0,observer=null;
  const open=()=>{if(disposed)return;view.cancelAnimationFrame(entryFrame);fan.dataset.fanOpen='true';observer?.disconnect();};
  const measure=()=>{
   if(disposed)return;
   const width=fan.clientWidth;
   if(!width)return;
   const {cardWidth}=agentFanLayout(cards.length,width);
   fan.style.setProperty('--fan-card-width',`${cardWidth}px`);
   const {positions}=agentFanLayout(cards.length,width,Math.max(...cards.map(card=>card.offsetHeight)));
   cards.forEach((card,index)=>{
    const position=positions[index];
    for(const [key,value] of Object.entries(position))card.style.setProperty(`--fan-${key}`,`${value}${key==='rotation'?'deg':['x','y','stack'].includes(key)?'px':''}`);
   });
   // Status hydration may add content. Preserve enough vertical space for it.
   const height=Math.max(...cards.map((card,index)=>card.offsetHeight+positions[index].y));
   fan.style.setProperty('--fan-height',`${Math.ceil(height+54)}px`);
  };
  const scheduleMeasure=()=>{view.cancelAnimationFrame(frame);frame=view.requestAnimationFrame(measure);};
  const focus=()=>{open();};
  const onPreference=()=>{if(reduced())open();};
  fan.dataset.fanReady='true';measure();
  if(reduced()||!view.IntersectionObserver)open();
  else{
   observer=new view.IntersectionObserver(entries=>{
    if(entries.some(entry=>entry.isIntersecting))open();
   },{threshold:.22,rootMargin:'0px 0px -5% 0px'});
   // Two frames make the source's compact stack visible before the fan opens,
   // even when a deep link starts directly at the agents chapter.
   entryFrame=view.requestAnimationFrame(()=>{entryFrame=view.requestAnimationFrame(()=>{if(!disposed)observer.observe(fan);});});
  }
  const resize=view.ResizeObserver?new view.ResizeObserver(scheduleMeasure):null;
  resize?.observe(fan);cards.forEach(card=>resize?.observe(card));
  const preferenceObserver=view.MutationObserver?new view.MutationObserver(onPreference):null;
  preferenceObserver?.observe(document.documentElement,{attributes:true,attributeFilter:['data-reduced-motion']});
  preference.addEventListener?.('change',onPreference);
  view.addEventListener('resize',scheduleMeasure,{passive:true});
  fan.addEventListener('focusin',focus);
  return ()=>{
   view.cancelAnimationFrame(frame);view.cancelAnimationFrame(entryFrame);observer?.disconnect();resize?.disconnect();preferenceObserver?.disconnect();
   preference.removeEventListener?.('change',onPreference);view.removeEventListener('resize',scheduleMeasure);fan.removeEventListener('focusin',focus);
   delete fan.dataset.fanReady;delete fan.dataset.fanOpen;
   fan.style.removeProperty('--fan-card-width');fan.style.removeProperty('--fan-height');
   cards.forEach(card=>['x','y','rotation','stack','z'].forEach(key=>card.style.removeProperty(`--fan-${key}`)));
  };
 });
 return ()=>{disposed=true;cleanups.forEach(cleanup=>cleanup());};
}
