// The card rail uses the browser's native touch scrolling. Its scroll offset
// is the single position used by the ruler, keyboard controls and dossier.
import {MT_PHYSICS as physics,damp} from './activity-timeline-physics.js';
export {MT_PHYSICS,scrambleTo} from './activity-timeline-physics.js';

const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));

export function createTimelineCarousel(root,{count,initialIndex=0,quiet=false,onSelect}){
 const rail=root.querySelector('.timeline-carousel');
 const ruler=root.querySelector('.timeline-sticks');
 const canvas=ruler.querySelector('canvas'),ctx=canvas.getContext('2d');
 const readout=ruler.querySelector('time');
 const lastIndex=count-1;
 const cleanup=[];
 let limit=0,index=clamp(initialIndex,0,lastIndex),selected=-1;
 let width=0,height=0,hover=-1,lastPaint=-1,ink='';
 let drawFrame=0,motionFrame=0,destination=null,drag=null,suppressClick=false;

 function listen(target,type,fn,options){
  target.addEventListener(type,fn,options);
  cleanup.push(()=>target.removeEventListener(type,fn,options));
 }
 function paint(progress){
  if(!ctx||!width||!height)return;
  ctx.clearRect(0,0,width,height);
  const inset=8,span=Math.max(1,width-2*inset),cursor=inset+span*progress;
  const step=physics.stickGap+physics.stickLw;
  const stride=Math.max(1,Math.ceil(lastIndex*step/span));
  const subdivisions=lastIndex?clamp(Math.floor(span*stride/lastIndex/(step*.65)),1,physics.stickImagesPerBeat):1;
  const intervals=lastIndex?Math.ceil(lastIndex*subdivisions/stride):1;
  ctx.strokeStyle=ink;
  function stroke(x,h,alpha,lineWidth=physics.stickLw){
   ctx.globalAlpha=alpha;
   ctx.lineWidth=lineWidth;
   const px=Math.round(x)+.5;
   ctx.beginPath();ctx.moveTo(px,height-1);ctx.lineTo(px,height-1-h);ctx.stroke();
  }
  if(lastIndex){
   for(let i=0;i<=intervals;i++){
    const x=inset+Math.min(1,i*stride/(subdivisions*lastIndex))*span;
    const major=i%subdivisions===0||i===intervals;
    const distance=Math.abs(x-(hover>=0?hover:cursor));
    const fall=Math.max(0,1-distance/(physics.stickNear*step));
    const h=(major?physics.stickMjh:physics.stickMh)+physics.stickBoost*.5*Math.pow(fall,1/physics.stickFall);
    stroke(x,h,major ? .52 : physics.stickAlpha);
   }
  }
  stroke(cursor,height-4,1,1.5);
  ctx.globalAlpha=1;
 }
 function sync(force=false){
  const progress=limit?clamp(rail.scrollLeft/limit,0,1):.5;
  index=lastIndex?Math.round(progress*lastIndex):0;
  if(index!==selected){
   selected=index;
   ruler.setAttribute('aria-valuenow',String(index+1));
   onSelect(index);
  }
  if(force||Math.abs(progress-lastPaint)>0.000001){
   lastPaint=progress;
   readout.style.left=(100*progress)+'%';
   readout.style.transform='translateX('+(-100*progress)+'%)';
   paint(progress);
  }
 }
 function schedule(){
  if(!drawFrame)drawFrame=requestAnimationFrame(()=>{drawFrame=0;sync();});
 }
 function measure(){
  if(!rail.clientWidth)return;
  const nextLimit=Math.max(0,rail.scrollWidth-rail.clientWidth);
  if(nextLimit!==limit){limit=nextLimit;rail.scrollLeft=lastIndex?index*limit/lastIndex:0;}
  width=canvas.clientWidth;height=canvas.clientHeight;
  const ratio=Math.min(2,devicePixelRatio||1);
  canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
  ctx?.setTransform(ratio,0,0,ratio,0,0);
  ink=getComputedStyle(root).color;
  sync(true);
 }
 function stopMotion(){
  cancelAnimationFrame(motionFrame);motionFrame=0;destination=null;
  rail.classList.remove('is-direct');
 }
 function animateTo(offset){
  destination=clamp(offset,0,limit);
  rail.classList.add('is-direct');
  if(motionFrame)return;
  let before=performance.now(),position=rail.scrollLeft;
  function step(now){
   position=quiet?destination:damp(position,destination,physics.lerp,Math.min(.05,(now-before)/1000));
   before=now;
   if(Math.abs(position-destination)<.8){
    rail.scrollLeft=destination;stopMotion();sync();return;
   }
   rail.scrollLeft=position;sync();
   motionFrame=requestAnimationFrame(step);
  }
  motionFrame=requestAnimationFrame(step);
 }
 function select(next){
  if(!lastIndex)return;
  animateTo(clamp(next,0,lastIndex)*limit/lastIndex);
 }
 function wheel(event){
  if(event.ctrlKey||!limit||drag)return;
  // Trackpads scroll the native rail horizontally. A mouse wheel can also
  // advance it. A vertical gesture on a touch device scrolls the page.
  if(event.shiftKey||Math.abs(event.deltaX)>Math.abs(event.deltaY)||matchMedia('(pointer:coarse)').matches)return;
  const unit=event.deltaMode===1?16:event.deltaMode===2?rail.clientWidth:1;
  const base=destination??rail.scrollLeft,delta=event.deltaY*unit;
  const step=limit/lastIndex;
  const target=clamp(base+Math.sign(delta)*Math.max(Math.abs(delta),Math.abs(delta)>=40?step:0),0,limit);
  if(!delta||target===base)return;
  event.preventDefault();animateTo(target);
 }
 function key(event){
  const base=destination!==null&&limit?Math.round(destination/limit*lastIndex):index;
  const target={ArrowLeft:base-1,ArrowRight:base+1,Home:0,End:lastIndex,PageUp:base-5,PageDown:base+5}[event.key];
  if(target===undefined||event.altKey||event.ctrlKey||event.metaKey)return;
  event.preventDefault();select(target);
 }
 function seekRuler(clientX){
  const rect=ruler.getBoundingClientRect();
  const progress=clamp((clientX-rect.left-8)/Math.max(1,rect.width-16),0,1);
  rail.scrollLeft=progress*limit;sync();
 }
 function down(event){
  if(!event.isPrimary||event.button!==0||!limit)return;
  stopMotion();suppressClick=false;
  const scrub=ruler.contains(event.target);
  if(!scrub&&event.pointerType!=='mouse')return;
  drag={id:event.pointerId,startX:event.clientX,startY:event.clientY,offset:rail.scrollLeft,scrub,moved:false};
 }
 function move(event){
  if(!drag||drag.id!==event.pointerId)return;
  const dx=event.clientX-drag.startX,dy=event.clientY-drag.startY;
  if(!drag.moved){
   if(Math.abs(dx)<5&&Math.abs(dy)<5)return;
   if(Math.abs(dy)>Math.abs(dx)){drag=null;return;}
   drag.moved=true;root.setPointerCapture(event.pointerId);
   rail.classList.add('is-direct');root.classList.add('is-grabbing');
  }
  if(event.cancelable)event.preventDefault();
  if(drag.scrub)seekRuler(event.clientX);
  else{rail.scrollLeft=drag.offset-dx*physics.dragGainDesktop;sync();}
 }
 function finish(event){
  if(!drag||drag.id!==event.pointerId)return;
  const {scrub,moved}=drag;drag=null;
  if(root.hasPointerCapture(event.pointerId))root.releasePointerCapture(event.pointerId);
  root.classList.remove('is-grabbing');
  if(event.type==='pointercancel'){rail.classList.remove('is-direct');return;}
  if(scrub){
   rail.classList.add('is-direct');seekRuler(event.clientX);
   ruler.focus({preventScroll:true});
  }
  if(scrub||moved){suppressClick=moved;select(index);}
 }
 function click(event){
  if(suppressClick){suppressClick=false;event.preventDefault();event.stopPropagation();return;}
  const button=event.target.closest('[data-select-node]');
  if(button)select(Number(button.dataset.selectNode));
 }
 function pointerHover(event){
  if(event.pointerType!=='mouse')return;
  hover=event.type==='pointerleave'?-1:event.clientX-ruler.getBoundingClientRect().left;
  paint(lastPaint);
 }
 listen(rail,'scroll',schedule,{passive:true});
 listen(rail,'wheel',wheel,{passive:false});
 listen(root,'pointerdown',down);
 listen(window,'pointermove',move,{passive:false});
 listen(window,'pointerup',finish);listen(window,'pointercancel',finish);
 listen(root,'click',click,true);listen(root,'keydown',key);
 listen(ruler,'pointermove',pointerHover);listen(ruler,'pointerleave',pointerHover);
 const resize=new ResizeObserver(measure);resize.observe(rail);resize.observe(canvas);
 root.classList.add('has-entered');measure();
 return {select,destroy(){
  resize.disconnect();cancelAnimationFrame(drawFrame);stopMotion();
  for(const remove of cleanup)remove();
 }};
}
