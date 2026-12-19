// The source film opens a vertical card stack into a fan in about 650 ms.
// Keep role identities and all existing record/route hooks on the real cards.
export function agentFanLayout(count,width,height=420){
 if(count>=8){
  const columns=width<640?2:4,gap=24,cardWidth=Math.min(244,(width-gap*(columns-1)-32)/columns),step=cardWidth+gap;
  return {cardWidth,positions:Array.from({length:count},(_,index)=>({x:(index%columns-(columns-1)/2)*step,y:Math.floor(index/columns)*(height+28),rotation:0,stack:index*4,z:count-index}))};
 }
 const compact=width<640;
 if(compact&&count>=3){
  const cardWidth=Math.min(224,(width-44)/2),step=cardWidth+24;
  return {cardWidth,positions:Array.from({length:count},(_,index)=>{
   const row=Math.floor(index/2),columns=Math.min(2,count-row*2);
   return {x:(index%2-(columns-1)/2)*step,y:row*(height+28),rotation:0,stack:index*4,z:count-index};
  })};
 }
 const cardWidth=Math.min(244,(width-100)/count),center=(count-1)/2,maxDistance=Math.max(1,center);
 const rotation=Math.min(8,Math.asin(Math.min(1,35/Math.max(1,height*.85)))*180/Math.PI);
 const step=count>1?(width-cardWidth-70)/(count-1):0;
 return {cardWidth,positions:Array.from({length:count},(_,index)=>{
  const offset=index-center,distance=Math.abs(offset)/maxDistance;
  return {x:offset*step,y:distance*distance*40,rotation:offset/maxDistance*rotation,stack:index*4,z:count-Math.ceil(Math.abs(offset))};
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

export function mountReferenceAgentMotion(root,{initiallyOpen=false}={}){
 const fans=[...root.querySelectorAll('[data-reference-agent-fan]')];
 if(!fans.length)return ()=>{};
 const view=root.ownerDocument?.defaultView||window,document=root.ownerDocument||view.document;
 const preference=view.matchMedia('(prefers-reduced-motion: reduce)');
 let disposed=false;
 const reduced=()=>preference.matches||document.documentElement.dataset.reducedMotion==='true';
 const cleanups=fans.map(fan=>{
  const cards=[...fan.querySelectorAll('[data-agent-entry]')];
  if(!cards.length)return ()=>{};
  // The fixed grid already has one full-card link per seat. Moving its children
  // during the library's first layout can briefly collapse the next chapter in WebKit.
  if(cards.length===8){
   fan.dataset.fanReady='true';fan.dataset.fanOpen='true';
   return ()=>{delete fan.dataset.fanReady;delete fan.dataset.fanOpen;};
  }
  // The stationary outer card owns input. Only its visual child lifts/turns.
  // This keeps a pointer at the bottom edge on the same target throughout.
  const surfaces=cards.map(card=>{
   const visual=document.createElement('div');visual.className='agent-card-visual';
   while(card.firstChild)visual.append(card.firstChild);card.append(visual);
   const primary=visual.querySelector('.reference-agent-primary');let hit=null;
   const original=primary?{tabindex:primary.getAttribute('tabindex'),hidden:primary.getAttribute('aria-hidden')}:null;
   if(primary){hit=primary.cloneNode(true);hit.className='reference-agent-hit';hit.removeAttribute('id');hit.textContent='';hit.setAttribute('aria-label',primary.getAttribute('aria-label')||primary.textContent.trim());card.append(hit);primary.tabIndex=-1;primary.setAttribute('aria-hidden','true');}
   return{visual,hit,primary,original};
  });
  let frame=0,entryFrame=0,observer=null,hovered=null;
  const open=()=>{if(disposed||fan.dataset.fanOpen==='true')return;view.cancelAnimationFrame(entryFrame);fan.dataset.fanOpen='true';observer?.disconnect();};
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
  const cardAt=target=>{
   const card=target?.closest?.('[data-agent-entry]');
   return cards.includes(card)?card:null;
  };
  const hover=card=>{
   if(hovered===card)return;
   if(hovered)delete hovered.dataset.fanActive;
   hovered=card;
   if(card)card.dataset.fanActive='true';
  };
  // Restoring focus or revealing a card under the cursor does not lift it.
  const pointer=event=>{if(event.pointerType!=='touch')hover(cardAt(event.target));};
  const leave=()=>hover(null);
  const pointerOut=event=>{if(event.pointerType!=='touch'&&hovered!==cardAt(event.relatedTarget))leave();};
  const availability=()=>{
   if(root.hidden||root.inert)leave();
   else if(view.location?.hash.split('?')[0]==='#/agents')open();
  };
  const onPreference=()=>{if(reduced())open();};
  fan.dataset.fanReady='true';measure();
  if(initiallyOpen||fan.clientWidth<640||reduced()||!view.IntersectionObserver)open();
  else{
   observer=new view.IntersectionObserver(entries=>{
    if(entries.some(entry=>entry.isIntersecting))open();
   },{threshold:.65,rootMargin:'0px 0px -5% 0px'});
   // Two frames make the source's compact stack visible before the fan opens,
   // even when a deep link starts directly at the agents chapter.
   entryFrame=view.requestAnimationFrame(()=>{entryFrame=view.requestAnimationFrame(()=>{if(!disposed)observer.observe(cards[0]);});});
  }
  const resize=view.ResizeObserver?new view.ResizeObserver(scheduleMeasure):null;
  resize?.observe(fan);cards.forEach(card=>resize?.observe(card));
  const preferenceObserver=view.MutationObserver?new view.MutationObserver(onPreference):null;
  preferenceObserver?.observe(document.documentElement,{attributes:true,attributeFilter:['data-reduced-motion']});
  const availabilityObserver=view.MutationObserver?new view.MutationObserver(availability):null;
  availabilityObserver?.observe(root,{attributes:true,attributeFilter:['hidden','inert']});
  preference.addEventListener?.('change',onPreference);
  view.addEventListener('resize',scheduleMeasure,{passive:true});
  fan.addEventListener('focusin',open);
  fan.addEventListener('pointermove',pointer);
  fan.addEventListener('pointerout',pointerOut);
  fan.addEventListener('pointerleave',leave);
  return ()=>{
   view.cancelAnimationFrame(frame);view.cancelAnimationFrame(entryFrame);observer?.disconnect();resize?.disconnect();
   preferenceObserver?.disconnect();availabilityObserver?.disconnect();
   preference.removeEventListener?.('change',onPreference);view.removeEventListener('resize',scheduleMeasure);fan.removeEventListener('focusin',open);
   fan.removeEventListener('pointermove',pointer);fan.removeEventListener('pointerout',pointerOut);fan.removeEventListener('pointerleave',leave);
   delete fan.dataset.fanReady;delete fan.dataset.fanOpen;
   fan.style.removeProperty('--fan-card-width');fan.style.removeProperty('--fan-height');
   surfaces.forEach(({visual,hit,primary,original})=>{hit?.remove();visual.replaceWith(...visual.childNodes);if(primary){for(const [name,value]of [['tabindex',original.tabindex],['aria-hidden',original.hidden]])if(value===null)primary.removeAttribute(name);else primary.setAttribute(name,value);}});
   cards.forEach(card=>{delete card.dataset.fanActive;['x','y','rotation','stack','z','outward-x','outward-rotation','hit-x','hit-y','hit-rotation'].forEach(key=>card.style.removeProperty(`--fan-${key}`));});
  };
 });
 return ()=>{disposed=true;cleanups.forEach(cleanup=>cleanup());};
}
