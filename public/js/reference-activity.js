import {projectHandoffLink} from './project-handoff.js';
// Magazine Timeline DOM adapter. Motion and scramble come from the supplied source.
import {fileVersion} from './workflow-model.js';
import {createTimelineCarousel,scrambleTo} from './activity-timeline-engine.js';
const e=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const prose=value=>String(value??'').replace(/([。；，：、])(?:\s*\1)+/g,'$1');
const href=(page,params={})=>'#/'+page+(Object.keys(params).length?'?'+new URLSearchParams(params):'');
const link=(page,label,params={})=>`<a class="night-text-link" href="${e(href(page,params))}">${e(label)}</a>`;
// Only use a record's actual, same-origin bound image; no demo artwork fallback.
export function activityImage(d,item){
 const f=d.files.find(f=>f.id===item.fileId),v=f&&fileVersion(d,f.id,item.versionId);
 const src=v?.previewImage||(f?.type==='image'?v?.url:'');
 return typeof src==='string'&&/^(?:\.\/assets\/|\/assets\/|\/api\/)/.test(src)?src:'';
}
function uploadDestination(event){
 const saved=event.workspace;
 if(!saved)return '';
 if(saved.target==='library'&&saved.materialId)return link('library','打开资料',{selected:saved.materialId,version:saved.materialVersionId});
 if(saved.target==='artifact'&&saved.fileId)return link('artifacts','打开产物版本',{selected:saved.fileId,version:saved.versionId});
 if(saved.target==='handoff'&&saved.jobId){
  const query=new URLSearchParams({jobId:saved.jobId});
  if(saved.projectId)query.set('projectId',saved.projectId);
  return `<a class="night-text-link" href="/connect/?${e(query)}">打开文字交接</a>`;
 }
 return '';
}
export function renderReferenceActivity({d,q,list,parts}){
 const params=Object.fromEntries(q);for(const key of ['selected','version','tab','page','view','agentEvent'])delete params[key];
 const records=[...list].sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));
 const selected=records.find(item=>item.id===q.get('selected'));
 if(!records.length)return `<div class="night-business night-activity reference-activity activity-timeline-empty"><p class="night-empty" role="status">暂无符合条件的活动记录。</p></div>`;
 const labels=records.map((item,index)=>({index:index*9,text:item.at.slice(0,10).replaceAll('-','.') })).filter((label,index,all)=>index===0||label.text!==all[index-1].text);
 const cards=records.map((item,index)=>{
  const image=activityImage(d,item),project=d.projects.find(p=>p.id===item.projectId)?.name||item.actor||'—';
  const target=image?href('artifacts',{selected:item.fileId,...(item.versionId?{version:item.versionId}:{})}):href('activity',{...params,selected:item.id});
  return `<article class="timeline-slide" data-source="${e(item.source)}" data-event-id="${e(item.id)}" data-index="${index}"><div class="timeline-slide__content"><div class="timeline-slide__index"><span>${String(index+1).padStart(2,'0')} / ${e(project)}</span></div><a class="timeline-slide__media ${image?'':'timeline-slide__text'}" href="${e(target)}" aria-label="查看${image?'图片详情':'活动记录'}：${e(item.title)}" draggable="false" style="--aspect:${image?'.8':'1'}">${image?`<figure class="timeline-slide__fill is-loaded"><img src="${e(image)}" alt="${e(item.title)}" draggable="false" decoding="async"></figure>`:`<span class="activity-record-type">${e(item.type||'记录')}</span><strong data-scramble>${e(prose(item.title))}</strong><span>${e(prose(item.result||item.detail))}</span>`}</a><div class="timeline-slide__tag"><time datetime="${e(item.at)}">${e(parts.time(item.at))}</time>${image?`<strong data-scramble>${e(prose(item.title))}</strong><p>${e(prose(item.result||item.detail))}</p>`:''}</div></div></article>`;
 }).join('');
 const detail=selected?`<section class="night-event is-open activity-record-detail" data-event-id="${e(selected.id)}">${link('activity','返回时间轴',params)}<h3>${e(selected.title)}</h3>${parts.rows([['项目',d.projects.find(p=>p.id===selected.projectId)?.name||'—'],['执行者',selected.actor],['结果',selected.result],...(selected.versionId?[['绑定版本',fileVersion(d,selected.fileId,selected.versionId)?.label||'—']]:[])])}<p>${e(prose(selected.detail))}</p><div class="button-row">${d.projects.some(p=>p.id===selected.projectId)?link('projects/'+selected.projectId,'查看项目'):''}${selected.workspace?uploadDestination(selected):projectHandoffLink(d,selected.projectId)}${selected.fileId?link('artifacts','查看绑定版本',{selected:selected.fileId,...(selected.versionId?{version:selected.versionId}:{})}):''}</div>${selected.source==='agent-upload'?'':`<details class="raw-log"><summary>本条记录详情</summary><pre>${e(JSON.stringify(selected,null,2))}</pre></details>`}</section>`:'';
 return `<div class="night-business night-activity reference-activity" data-reference-activity>${q.get('selected')&&!selected?'<p role="status">所选记录不在当前结果中，请调整筛选或重新选择。</p>':''}<div class="activity-timeline" data-activity-timeline data-count="${records.length}" data-labels="${e(JSON.stringify(labels))}" data-identity="${e(records.map(x=>x.id).join('|'))}" tabindex="0" role="region" aria-label="活动时间轴，可左右拖动、滚轮或方向键浏览"><div class="timeline-noise" aria-hidden="true"></div><div class="timeline-stage"><div class="timeline-carousel"><div class="timeline-slides">${cards}</div></div></div><div class="timeline-sticks is-on"><div class="timeline-sticks__host"><canvas class="timeline-sticks__canvas" aria-hidden="true"></canvas><div class="timeline-sticks__labels" aria-hidden="true"><div class="timeline-sticks__track"></div></div></div></div></div>${detail}</div>`;
}
const positions=new Map();
export function mountActivityTimeline(root){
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
 const title=root.querySelector('.reference-activity-title'),heading=host.parentElement.querySelector('.night-list-heading');
 // Size the card region from the actual, unchanged heading fonts, including font loading.
 const fit=()=>{host.style.setProperty('--activity-heading-height',`${title?.offsetHeight||0}px`);host.style.setProperty('--activity-count-height',`${heading?.offsetHeight||0}px`);};
 fit();
 const layout=new ResizeObserver(fit);for(const node of [title,heading])if(node)layout.observe(node);
 fill();
 const quiet=matchMedia('(prefers-reduced-motion: reduce)').matches||document.documentElement.dataset.reducedMotion==='true';
 let engine=createTimelineCarousel(host,{count,labels,quiet,initial:positions.get(identity)||0}),visible=false,entered=false,cancels=[];
 const visibility=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;engine.setEnabled(visible);if(visible&&!entered){entered=true;if(!quiet)cancels=[...host.querySelectorAll('[data-scramble]')].map(el=>scrambleTo(el,el.textContent,.7));host.classList.add('has-entered');}},{threshold:.05});visibility.observe(host);
 const resize=()=>{const old=copies;fill();if(copies!==old){const initial=engine.position();engine.destroy();engine=createTimelineCarousel(host,{count,labels,quiet,initial});engine.setEnabled(visible);}};
 window.addEventListener('resize',resize);
 return()=>{positions.set(identity,engine.position());if(positions.size>10)positions.delete(positions.keys().next().value);visibility.disconnect();layout.disconnect();window.removeEventListener('resize',resize);cancels.forEach(stop=>stop());engine.destroy();};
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
