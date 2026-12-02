// The browser owns scrolling. Art moves gently; real card body spacing opens
// below the reading band, once per render. Headings and controls never transform.
const clamp=(value,min=0,max=1)=>Math.min(max,Math.max(min,value));
const bodySelector='.agent-entry-card,.stream-priority';
const surfaceSelector='[data-stream-surface],.agent-entry-card,.project-list-item,.review-detail,.library-detail,.stream-layout-artifacts .file-detail,.activity-split>.page-panel';
const smooth=value=>value*value*(3-2*value);
export function mountStreamMotion(root,onChapter){
 const chapters=[...root.querySelectorAll('.dynamic-chapter')],surfaces=new Set(),visible=new Set(),cards=new Map();
 const reduced=matchMedia('(prefers-reduced-motion: reduce)'),coarse=matchMedia('(pointer: coarse)');
 let frame=0,disposed=false;
 const noMotion=()=>reduced.matches||document.documentElement.dataset.reducedMotion==='true';
 const held=element=>element.contains(document.activeElement)||(!coarse.matches&&element.matches(':hover'));
 const setOpen=(element,state,value)=>{
  const next=Math.round(value*1000)/1000;
  if(state.open===next)return;
  state.open=next;element.style.setProperty('--card-open',String(next));
 };
 const settle=(element,state)=>{setOpen(element,state,1);state.settled=true;element.dataset.streamCardState='settled';};
 // No element transform is measured or applied. Body growth is downward,
 // leaving each card's title and status at its normal document position.
 const layoutTop=element=>{
  const parent=element.offsetParent;
  return parent?parent.getBoundingClientRect().top+parent.clientTop+element.offsetTop-parent.scrollTop:element.offsetTop-window.scrollY;
 };
 const freeze=event=>{
  const element=event.target.closest?.('.stream-body-card'),state=cards.get(element);
  if(!state)return;
  // Keep the exact current geometry under the pointer/focus, including when
  // someone reaches a card before it enters the normal reading band.
  state.pinned=true;element.dataset.streamCardState='held';
 };
 const observer=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>{
  for(const entry of entries){if(entry.isIntersecting)visible.add(entry.target);else visible.delete(entry.target);}schedule();
 },{rootMargin:'160px 0px'});
 const register=()=>{
  for(const element of [...surfaces])if(!element.isConnected){observer?.unobserve(element);surfaces.delete(element);visible.delete(element);cards.delete(element);}
  for(const element of root.querySelectorAll(surfaceSelector))if(!surfaces.has(element)){
   surfaces.add(element);element.classList.add('stream-surface');
   const layer=document.createElement('span');layer.className='stream-surface-layer';layer.setAttribute('aria-hidden','true');element.append(layer);
   observer?.observe(element);if(!observer)visible.add(element);
  }
  for(const element of root.querySelectorAll(bodySelector))if(!cards.has(element)){
   const state={pinned:held(element),settled:false,open:null};cards.set(element,state);element.classList.add('stream-body-card');
   if(state.pinned)settle(element,state);
  }
  schedule();
 };
 function update(){
  frame=0;if(disposed||document.hidden)return;
  const height=window.innerHeight||800,quiet=noMotion();let active=chapters[0];
  // Read geometry before writing card spacing. It avoids order-dependent
  // measurements across the long continuous document.
  const chapterRects=chapters.map(section=>({section,rect:section.getBoundingClientRect()}));
  const cardTops=[...cards].map(([element,state])=>({element,state,top:layoutTop(element)}));
  for(const {section,rect} of chapterRects){
   if(rect.top<=Math.min(180,height*.27))active=section;
   if(rect.bottom<0||rect.top>height)continue;
   const progress=clamp((height-rect.top)/(height+Math.min(rect.height,height)));
   const art=section.querySelector('.stream-chapter-art');
   if(art){
    art.style.setProperty('--art-shift',quiet?'0px':`${((progress-.5)*(coarse.matches?10:32)).toFixed(2)}px`);
    art.style.setProperty('--art-scale',quiet?'1':(1+Math.max(0,.6-progress)*(coarse.matches ? .02 : .045)).toFixed(4));
   }
   section.style.setProperty('--chapter-progress',quiet?'.5':progress.toFixed(3));
  }
  if(active)onChapter(active.dataset.chapter);
  for(const {element,state,top} of cardTops){
   if(!element.isConnected)continue;
   if(quiet){settle(element,state);continue;}
   if(state.pinned||state.settled)continue;
   if(held(element)){state.pinned=true;continue;}
   // Settle well before the card is being read. Once expanded, never collapse
   // on reverse scroll: reading and return navigation retain their geometry.
   if(top<=height*.82){settle(element,state);continue;}
   const progress=clamp((height*1.1-top)/(height*.28));
   setOpen(element,state,smooth(progress));
   element.dataset.streamCardState=progress>0?'opening':'ready';
  }
  for(const element of visible){
   if(!element.isConnected)continue;
   const rect=element.getBoundingClientRect();
   const progress=quiet ? .5 : clamp((height-rect.top)/(height+Math.min(rect.height,height)));
   element.style.setProperty('--surface-position',`${(progress*100).toFixed(1)}%`);
   element.style.setProperty('--surface-reveal',quiet?'100%':`${(clamp(progress*2)*100).toFixed(1)}%`);
  }
 }
 function schedule(){if(!frame&&!disposed&&!document.hidden)frame=requestAnimationFrame(update);}
 // Source-state hydration updates the existing summary in place. Observe new
 // cards without rewriting any user content, forms, links or data attributes.
 const mutation=new MutationObserver(records=>{
  if(records.some(record=>record.type==='childList'&&[...record.addedNodes,...record.removedNodes].some(node=>node.nodeType===1&&!node.classList?.contains('stream-surface-layer'))))register();
 });
 mutation.observe(root,{childList:true,subtree:true});
 const preference=new MutationObserver(schedule);preference.observe(document.documentElement,{attributes:true,attributeFilter:['data-reduced-motion']});
 const resize=typeof ResizeObserver==='undefined'?null:new ResizeObserver(schedule);resize?.observe(root);
 root.addEventListener('pointerover',freeze,true);root.addEventListener('pointerdown',freeze,true);root.addEventListener('focusin',freeze,true);
 window.addEventListener('scroll',schedule,{passive:true});window.addEventListener('resize',schedule,{passive:true});document.addEventListener('visibilitychange',schedule);
 reduced.addEventListener('change',schedule);coarse.addEventListener('change',schedule);register();
 return()=>{
  disposed=true;cancelAnimationFrame(frame);observer?.disconnect();mutation.disconnect();preference.disconnect();resize?.disconnect();
  root.removeEventListener('pointerover',freeze,true);root.removeEventListener('pointerdown',freeze,true);root.removeEventListener('focusin',freeze,true);
  window.removeEventListener('scroll',schedule);window.removeEventListener('resize',schedule);document.removeEventListener('visibilitychange',schedule);
  reduced.removeEventListener('change',schedule);coarse.removeEventListener('change',schedule);
 };
}
