// The source film opens a vertical card stack into a fan in about 650 ms.
// Keep role identities and all existing record/route hooks on the real cards.
export function agentFanLayout(count,width,height=420){
 const compact=width<640;
 if(compact&&count>=4){
  const cardWidth=Math.min(224,(width-44)/2),step=cardWidth+24;
  return {cardWidth,positions:Array.from({length:count},(_,index)=>({x:(index%2-.5)*step,y:Math.floor(index/2)*(height+28),rotation:0,stack:index*4,z:count-index}))};
 }
 const cardWidth=Math.min(280,width*.25),center=(count-1)/2,maxDistance=Math.max(1,center);
 const rotation=Math.min(24,Math.asin(Math.min(1,Math.max(0,(width-cardWidth-16)/(height*2))))*180/Math.PI),rotationRoom=Math.sin(rotation*Math.PI/180)*height;
 const step=count>1?Math.max(0,Math.min(cardWidth*.48,(width-cardWidth-rotationRoom*2-16)/(count-1))):0;
 return {cardWidth,positions:Array.from({length:count},(_,index)=>{
  const offset=count===6?[0,-2.5,-1.5,.9,1.7,2.5][index]:index-center,distance=Math.abs(offset)/maxDistance;
  return {x:offset*step,y:distance*distance*74,rotation:offset/maxDistance*rotation,stack:Math.abs(offset)*4,z:count-Math.ceil(Math.abs(offset))};
 })};
}

export function agentFanOutwardPose(position,width,cardWidth,height){
 const side=Math.sign(position.x)||1;
 const pose=amount=>({x:position.x+side*12*amount,rotation:position.rotation+side*8*amount});
 const fits=({x,rotation})=>{const angle=Math.abs(rotation)*Math.PI/180;return Math.abs(x)+cardWidth*.5*Math.cos(angle)+height*Math.sin(angle)<=width*.5-8;};
 let lo=0,hi=1;
 for(let i=0;i<20;i++){const mid=(lo+hi)/2;if(fits(pose(mid)))lo=mid;else hi=mid;}
 return pose(lo);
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
    const outward=agentFanOutwardPose(position,width,cardWidth,card.offsetHeight);
    card.style.setProperty('--fan-outward-x',`${outward.x}px`);
    card.style.setProperty('--fan-outward-rotation',`${outward.rotation}deg`);
    // Retain the original link hit area while the photograph moves outward.
    // Otherwise a click at its former exposed edge can enter a neighbouring card.
    const angle=outward.rotation*Math.PI/180,delta=outward.x-position.x;
    card.style.setProperty('--fan-hit-x',`${-delta*Math.cos(angle)+36*Math.sin(angle)}px`);
    card.style.setProperty('--fan-hit-y',`${delta*Math.sin(angle)+36*Math.cos(angle)}px`);
    card.style.setProperty('--fan-hit-rotation',`${position.rotation-outward.rotation}deg`);
   });
   // Status hydration may add content. Preserve enough vertical space for it.
   const height=Math.max(...cards.map((card,index)=>card.offsetHeight+positions[index].y));
   fan.style.setProperty('--fan-height',`${Math.ceil(height+54)}px`);
  };
  const scheduleMeasure=()=>{view.cancelAnimationFrame(frame);frame=view.requestAnimationFrame(measure);};
  // Keep selection until the pointer leaves the whole deck. Clearing it on
  // card-leave would make a lifted card oscillate under a stationary pointer.
  const activate=target=>{
   const card=target?.closest?.('[data-agent-entry]');
   if(!cards.includes(card))return;
   cards.forEach(item=>{if(item===card)item.dataset.fanActive='true';else delete item.dataset.fanActive;});
  };
  const pointer=event=>{if(event.pointerType!=='touch')activate(event.target);};
  const leave=()=>{
   cards.forEach(card=>{delete card.dataset.fanActive;});
   activate(document.activeElement);
  };
  const focus=event=>{open();activate(event.target);};
  const blur=event=>{if(!fan.contains?.(event.relatedTarget))leave();};
  const onPreference=()=>{if(reduced())open();};
  fan.dataset.fanReady='true';measure();
  if(fan.clientWidth<640||reduced()||!view.IntersectionObserver)open();
  else{
   observer=new view.IntersectionObserver(entries=>{
    if(entries.some(entry=>entry.isIntersecting))open();
   },{threshold:1,rootMargin:'0px 0px -5% 0px'});
   // Two frames make the source's compact stack visible before the fan opens,
   // even when a deep link starts directly at the agents chapter.
   entryFrame=view.requestAnimationFrame(()=>{entryFrame=view.requestAnimationFrame(()=>{if(!disposed)observer.observe(cards[0]);});});
  }
  const resize=view.ResizeObserver?new view.ResizeObserver(scheduleMeasure):null;
  resize?.observe(fan);cards.forEach(card=>resize?.observe(card));
  const preferenceObserver=view.MutationObserver?new view.MutationObserver(onPreference):null;
  preferenceObserver?.observe(document.documentElement,{attributes:true,attributeFilter:['data-reduced-motion']});
  preference.addEventListener?.('change',onPreference);
  view.addEventListener('resize',scheduleMeasure,{passive:true});
  fan.addEventListener('focusin',focus);
  fan.addEventListener('focusout',blur);
  fan.addEventListener('pointerover',pointer);
  fan.addEventListener('pointerleave',leave);
  return ()=>{
   view.cancelAnimationFrame(frame);view.cancelAnimationFrame(entryFrame);observer?.disconnect();resize?.disconnect();preferenceObserver?.disconnect();
   preference.removeEventListener?.('change',onPreference);view.removeEventListener('resize',scheduleMeasure);fan.removeEventListener('focusin',focus);
   fan.removeEventListener('focusout',blur);fan.removeEventListener('pointerover',pointer);fan.removeEventListener('pointerleave',leave);
   delete fan.dataset.fanReady;delete fan.dataset.fanOpen;
   fan.style.removeProperty('--fan-card-width');fan.style.removeProperty('--fan-height');
   cards.forEach(card=>{delete card.dataset.fanActive;['x','y','rotation','stack','z','outward-x','outward-rotation','hit-x','hit-y','hit-rotation'].forEach(key=>card.style.removeProperty(`--fan-${key}`));});
  };
 });
 return ()=>{disposed=true;cleanups.forEach(cleanup=>cleanup());};
}
