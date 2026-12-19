import {motionQuiet} from './interaction-motion.js';
import {createScrollGeometry} from './scroll-geometry.js';
import {auditContext,auditEvents,auditRecord,auditCard,auditDossier,auditControls} from './audit-record.js';
import {escapeHtml as e} from './markup.js';
import {createTimelineCarousel} from './activity-timeline-engine.js';
import {mountIdentifierCopy} from './identifier-copy.js';

function timeLabel(row){return row.stamp.replaceAll('-','.');}

export function renderReferenceActivity({d,q,list=auditEvents(d),total=list.length}){
 const ctx=auditContext(d),filter=q.get('event');
 const records=[...list].sort((a,b)=>Date.parse(a.at)-Date.parse(b.at))
  .map(item=>auditRecord(d,item,ctx))
  .filter(row=>!['pending','upload','returned'].includes(filter)||row[filter]);
 const controls=auditControls(d,q,total);
 if(!records.length)return controls+'<div class="night-business night-activity reference-activity activity-timeline-empty"><p class="night-empty" role="status">暂无符合条件的活动记录。</p></div>';
 const selected=q.get('selected');
 const requested=records.findIndex(row=>row.item.id===selected||row.item.eventIds?.includes(selected));
 const index=requested>=0?requested:records.length-1;
 const row=records[index],scope=new URLSearchParams(q);
 scope.delete('selected');
 return controls+`<div class="night-business night-activity reference-activity" data-reference-activity data-reference-text-motion="off" data-native-cursor>
 <div class="activity-timeline" data-activity-timeline data-initial="${index}" data-requested="${requested}" data-identity="${e(scope)}" tabindex="0" role="region" aria-label="活动时间轴">
 <div class="timeline-stage"><div class="timeline-carousel"><div class="timeline-track"><div class="timeline-slides">${records.map(auditCard).join('')}</div>
 <div class="timeline-sticks is-on" role="slider" tabindex="0" aria-label="活动时间游标" aria-valuemin="1" aria-valuemax="${records.length}" aria-valuenow="${index+1}" aria-valuetext="${e(row.stamp+' '+row.title)}">
 <div class="timeline-sticks__host"><canvas class="timeline-sticks__canvas" aria-hidden="true"></canvas></div><span class="timeline-thumb" aria-hidden="true"></span><time class="audit-readout" datetime="${e(row.item.at)}">${timeLabel(row)}</time></div></div></div></div></div>
 <section class="activity-record-detail audit-dossier" data-event-id="${e(row.item.id)}">${auditDossier(d,row,index)}</section></div>`;
}

const positions=new Map();

function mountFilters(root){
 const form=root.querySelector('[data-audit-controls] form');
 if(!form)return ()=>{};
 const filters=[...form.querySelectorAll('details')];
 function closeExcept(keep){for(const menu of filters)if(menu!==keep)menu.open=false;}
 function outside(event){closeExcept(event.target.closest?.('.audit-picker'));}
 function key(event){
  const menu=event.target.closest('.audit-picker');
  if(!menu)return;
  if(event.key==='Tab'){
   requestAnimationFrame(()=>closeExcept(document.activeElement?.closest('.audit-picker')));
   return;
  }
  if(event.key==='Escape'&&menu.open){
   event.preventDefault();menu.open=false;menu.querySelector('summary').focus({preventScroll:true});return;
  }
  if(event.key!=='ArrowDown'&&event.key!=='ArrowUp')return;
  event.preventDefault();closeExcept(menu);menu.open=true;
  const options=[...menu.querySelectorAll('[data-audit-option]')],active=options.indexOf(document.activeElement);
  const next=active<0?(event.key==='ArrowDown'?0:options.length-1):(active+(event.key==='ArrowDown'?1:-1)+options.length)%options.length;
  options[next]?.focus({preventScroll:true});
 }
 function choose(event){
  const option=event.target.closest('[data-audit-option]');
  if(!option)return;
  const menu=option.closest('details');
  const input=menu.querySelector('input');
  const changed=input.value!==option.dataset.auditOption;
  input.value=option.dataset.auditOption;
  menu.open=false;menu.querySelector('summary').focus({preventScroll:true});
  if(changed){form.dataset.restoreFilter=input.name;form.requestSubmit();}
 }
 document.addEventListener('pointerdown',outside);
 form.addEventListener('keydown',key);form.addEventListener('click',choose);
 return ()=>{
  document.removeEventListener('pointerdown',outside);
  form.removeEventListener('keydown',key);form.removeEventListener('click',choose);
 };
}

export function mountActivityTimeline(root,data,{restoreReading=false,auditReturn}={}){
 const disposeFilters=mountFilters(root),host=root.querySelector('[data-activity-timeline]');
 if(!host||!data)return disposeFilters;
 const slides=[...host.querySelectorAll('.timeline-slide')],panel=host.parentElement.querySelector('.audit-dossier');
 const disposeCopy=panel?mountIdentifierCopy(panel):()=>{};
 const ruler=host.querySelector('.timeline-sticks'),readout=ruler.querySelector('time');
 const context=auditContext(data),events=new Map(auditEvents(data,context).map(item=>[item.id,item]));
 const rows=slides.map(slide=>auditRecord(data,events.get(slide.dataset.eventId),context));
 const identity=host.dataset.identity,saved=positions.get(identity);
 const remembered=slides.findIndex(n=>n.dataset.eventId===saved?.id);
 const useSaved=remembered>=0&&(restoreReading||Number(host.dataset.requested)<0);
 const requested=Number(host.dataset.requested);
 const returned=Boolean(auditReturn&&slides[requested]?.dataset.eventId===auditReturn.eventId);
 const initialIndex=returned?requested+auditReturn.offset:useSaved?remembered+saved.offset:Number(host.dataset.initial);
 let current=-1;
 function mark(index,on){
  if(index<0)return;
  slides[index].classList.toggle('is-selected',on);
  slides[index].querySelector('button').setAttribute('aria-pressed',String(on));
 }
 function select(index){
  if(index===current)return;
  mark(current,false);current=index;mark(index,true);
  const row=rows[index];
  panel.dataset.eventId=row.item.id;panel.innerHTML=auditDossier(data,row,index);
  readout.dateTime=row.item.at;readout.textContent=timeLabel(row);
  ruler.setAttribute('aria-valuetext',row.stamp+' '+row.title);
 }
 const quiet=motionQuiet();
 select(Math.max(0,Math.min(rows.length-1,Math.round(initialIndex))));
 const engine=createTimelineCarousel(host,{count:rows.length,initialIndex,quiet,onSelect:select});
 // Preserve the reading position across tablet rotation as the preceding
 // chapters change height. Browser chrome height changes leave it alone.
 let layoutWidth=window.innerWidth,screenPosition=null,resizeFrame=0;
 const geometry=createScrollGeometry([root,host]);
 function rememberReadingPosition(){
  if(window.innerWidth!==layoutWidth)return;
  geometry.measure(window.scrollY);
  const rect=geometry.rect(host,window.scrollY);
  screenPosition=rect.bottom>0&&rect.top<innerHeight?rect.top/innerHeight:null;
 }
 function resize(){
  if(window.innerWidth===layoutWidth)return;
  layoutWidth=window.innerWidth;
  if(screenPosition===null||location.hash.split('?')[0]!=='#/activity')return;
  const desired=screenPosition*innerHeight;
  cancelAnimationFrame(resizeFrame);
  resizeFrame=requestAnimationFrame(()=>{
   window.scrollBy({top:host.getBoundingClientRect().top-desired,behavior:'instant'});
   rememberReadingPosition();
  });
 }
 rememberReadingPosition();
 window.addEventListener('scroll',rememberReadingPosition,{passive:true});
 window.addEventListener('resize',resize);
 return ()=>{
  const position=engine.cardPosition(),nearest=Math.round(position);
  positions.set(identity,{id:rows[nearest].item.id,offset:position-nearest});
  if(positions.size>10)positions.delete(positions.keys().next().value);
  geometry.dispose();cancelAnimationFrame(resizeFrame);window.removeEventListener('scroll',rememberReadingPosition);
  window.removeEventListener('resize',resize);engine.destroy();disposeFilters();disposeCopy();
 };
}

// Keep a deep link aligned while preceding chapters finish layout. The first
// user gesture releases the anchor and restores ordinary document scrolling.
export function anchorChapterEntry(root,target,desiredTop=0){
 const entry=location.hash;
 let active=Boolean(target),observer;
 const events=['wheel','touchstart','pointerdown','keydown'];
 const align=()=>{if(!active)return;if(location.hash!==entry){dispose();return;}
  // A held chapter reports its sticky edge even while the next chapter covers it.
  // Recover its normal-flow origin and keep saved offsets within the chapter.
  const held=target.dataset?.chapterCoverSource&&target.nextElementSibling;
  const top=held?held.getBoundingClientRect().top-target.offsetHeight-Number(target.dataset.chapterCoverGap||0):target.getBoundingClientRect().top;
  const goal=held?Math.max(Math.min(0,window.innerHeight-target.offsetHeight),Math.min(0,desiredTop)):desiredTop;
  const offset=top-goal;
  if(Math.abs(offset)>=1)window.scrollTo({top:window.scrollY+offset,behavior:'instant'});};
 const changed=()=>{if(location.hash!==entry)dispose();};
 const dispose=()=>{active=false;observer?.disconnect();for(const type of events)window.removeEventListener(type,dispose,true);window.removeEventListener('hashchange',changed);window.removeEventListener('popstate',changed);};
 if(active){observer=new ResizeObserver(align);observer.observe(root);observer.observe(target);for(const type of events)window.addEventListener(type,dispose,{capture:true,passive:true});window.addEventListener('hashchange',changed);window.addEventListener('popstate',changed);document.fonts?.ready.then(align);align();}
 return {active:()=>active,dispose};
}
