import {auditContext,auditRecord,auditCard,auditDossier,auditControls} from './audit-record.js';
// Magazine Timeline DOM adapter. Motion and scramble come from the supplied source.
import {createTimelineCarousel} from './activity-timeline-engine.js';
const e=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function renderReferenceActivity({d,q,list}){
 const ctx=auditContext(d), filter=q.get('event');
 const records=[...list].sort((a,b)=>Date.parse(a.at)-Date.parse(b.at)).map(item=>auditRecord(d,item,ctx))
  .filter(row=>!['pending','upload','returned'].includes(filter)||row[filter]);
 const controls=auditControls(d,q,ctx);
 if(!records.length)return controls+'<div class="night-business night-activity reference-activity activity-timeline-empty"><p class="night-empty" role="status">暂无符合条件的活动记录。</p></div>';
 const labels=records.map((row,index)=>({index:index*9,text:row.stamp.slice(0,10).replaceAll('-','.') })).filter((label,index,all)=>index===0||label.text!==all[index-1].text);
 const requested=records.findIndex(row=>row.item.id===q.get('selected'));
 const index=requested>=0?requested:records.length-1;
 return controls+`<div class="night-business night-activity reference-activity" data-reference-activity>
 <div class="activity-timeline" data-activity-timeline data-initial="${index}" data-requested="${requested}" data-count="${records.length}" data-labels="${e(JSON.stringify(labels))}" data-identity="${e(new URLSearchParams([...q].filter(([key])=>key!=='selected')))}" tabindex="0" role="region" aria-label="活动时间轴，可左右拖动、滚轮或方向键浏览">
 <div class="timeline-stage"><div class="timeline-carousel"><div class="timeline-slides">${records.map(auditCard).join('')}</div></div></div><div class="timeline-sticks is-on"><div class="timeline-sticks__host"><canvas class="timeline-sticks__canvas" aria-hidden="true"></canvas><div class="timeline-sticks__labels" aria-hidden="true"><div class="timeline-sticks__track"></div></div></div></div><time class="audit-readout">${records[index].stamp.slice(0,10).replaceAll('-','.')}</time></div>
 <section class="activity-record-detail audit-dossier" data-event-id="${e(records[index].item.id)}">${auditDossier(d,records[index],index)}</section></div>`;
}
const positions=new Map();
export function mountActivityTimeline(root,data){
 const host=root.querySelector('[data-activity-timeline]');if(!host)return()=>{};
 const track=host.querySelector('.timeline-slides'),count=Number(host.dataset.count),labels=JSON.parse(host.dataset.labels),identity=host.dataset.identity;
 const originals=[...track.children];
 // Repeat whole sets to fill even a one-record timeline at any wrap position.
 let copies=1;
 function fill(){
  const width=originals.reduce((sum,node)=>sum+node.getBoundingClientRect().width+(parseFloat(getComputedStyle(node).marginRight)||0),0);
  const needed=Math.max(2,Math.ceil(host.clientWidth/Math.max(1,width))+2);
  while(copies<needed){for(const node of originals){const copy=node.cloneNode(true);copy.setAttribute('aria-hidden','true');copy.querySelectorAll('a,button').forEach(a=>a.tabIndex=-1);track.append(copy);}copies++;}
  const labelWidth=count*9*11,labelTrack=host.querySelector('.timeline-sticks__track');
  labelTrack.innerHTML=Array.from({length:Math.max(2,Math.ceil(host.clientWidth/labelWidth)+2)},(_,copy)=>`<div class="timeline-sticks__copy" style="left:${copy*labelWidth}px;width:${labelWidth}px">${labels.map(l=>`<span class="timeline-sticks__lbl" style="left:${l.index*11}px">${e(l.text)}</span>`).join('')}</div>`).join('');
 }
 const panel=host.parentElement.querySelector('.audit-dossier'), readout=host.querySelector('.audit-readout');
 const context=data && auditContext(data), events=new Map(data?.activities.map(item=>[item.id,item]));
 const rows=originals.map(node=>context && auditRecord(data,events.get(node.dataset.eventId),context));
 let current=-1;
 function select(index){
  if(current===index)return;
  current=index;
  for(const node of track.children){
   const selected=Number(node.dataset.index)===index;
   node.classList.toggle('is-selected',selected);
   node.querySelector('button').setAttribute('aria-pressed',String(selected));
  }
  if(!rows[index])return;
  panel.dataset.eventId=rows[index].item.id;
  panel.innerHTML=auditDossier(data,rows[index],index);
  readout.textContent=rows[index].stamp.slice(0,10).replaceAll('-','.');
 }
 fill();
 const quiet=matchMedia('(prefers-reduced-motion: reduce)').matches||document.documentElement.dataset.reducedMotion==='true';
 const remembered=originals.findIndex(node=>node.dataset.eventId===positions.get(identity));
 const initial=Number(host.dataset.requested)>=0?Number(host.dataset.requested):remembered>=0?remembered:Number(host.dataset.initial);
 const options={count,labels,quiet,onSelect:select};
 let engine=createTimelineCarousel(host,{...options,initialIndex:initial}),visible=false;
 select(initial);
 const click=event=>{const button=event.target.closest('[data-select-node]');if(button)engine.select(Number(button.dataset.selectNode));};
 host.addEventListener('click',click);
 const visibility=new IntersectionObserver(entries=>{visible=entries.at(-1).isIntersecting;engine.setEnabled(visible);if(visible)host.classList.add('has-entered');},{threshold:.05});visibility.observe(host);
 const resize=()=>{const old=copies;fill();if(copies!==old){engine.destroy();const initialIndex=current;current=-1;engine=createTimelineCarousel(host,{...options,initialIndex});select(initialIndex);engine.setEnabled(visible);}};
 window.addEventListener('resize',resize);
 return()=>{positions.set(identity,originals[current]?.dataset.eventId);if(positions.size>10)positions.delete(positions.keys().next().value);visibility.disconnect();host.removeEventListener('click',click);window.removeEventListener('resize',resize);engine.destroy();};
}

// Keep a deep link aligned while preceding chapters finish layout. The first
// user gesture releases the anchor and restores ordinary document scrolling.
export function anchorChapterEntry(root,target){
 const entry=location.hash;
 let active=Boolean(target),observer;
 const events=['wheel','touchstart','pointerdown','keydown'];
 const align=()=>{if(!active)return;if(location.hash!==entry){dispose();return;}const offset=target.getBoundingClientRect().top;if(Math.abs(offset)>=1)window.scrollTo({top:window.scrollY+offset,behavior:'instant'});};
 const dispose=()=>{active=false;observer?.disconnect();for(const type of events)window.removeEventListener(type,dispose,true);window.removeEventListener('hashchange',dispose);window.removeEventListener('popstate',dispose);};
 if(active){observer=new ResizeObserver(align);observer.observe(root);observer.observe(target);for(const type of events)window.addEventListener(type,dispose,{capture:true,passive:true});window.addEventListener('hashchange',dispose);window.addEventListener('popstate',dispose);document.fonts?.ready.then(align);align();}
 return {active:()=>active,dispose};
}
