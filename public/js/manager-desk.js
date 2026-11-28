// Manager desk: what needs handling now, data freshness, and agent access state.
// Pure markup helpers; all actions reuse existing data-action / route handlers.
import {currentReviews,projectState} from './workflow-model.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const link=(path,params={})=>'#/'+path+(Object.keys(params).length?'?'+new URLSearchParams(params):'');
export const readTime=at=>{const d=new Date(at);return Number.isNaN(d.getTime())?'—':new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).format(d);};
export const TARGET_AGENTS=Object.freeze(['Claude Code','Codex','Antigravity','DeepSeek','Grok Bot','Gemini','Hermes','Lovable']);
const norm=s=>String(s||'').toLowerCase().replace(/[\s_-]+/g,'');
export function agentAccess(d,result={}){
 const recent=(result.latestSubmissions||result.items||[]).filter(x=>x.outcome==='saved');
 return TARGET_AGENTS.map(name=>{
  const key=norm(name);
  const events=(d.activities||[]).filter(a=>a.source!=='agent-upload'&&norm(a.actor)===key);
  const uploads=recent.filter(a=>norm(a.agentLabel||a.agent)===key).map(a=>({...a,upload:true}));
  const last=[...events,...uploads].sort((a,b)=>String(b.at).localeCompare(String(a.at)))[0]||null;
  return {name,last};
 });
}
export function nextPendingApproval(d,currentId,{project,q=''}={}){
 const query=q.toLowerCase();
 const list=currentReviews(d,project).filter(a=>{
  if(a.status!=='pending'||a.id===currentId)return false;
  const projectName=d.projects.find(p=>p.id===a.projectId)?.name||'';
  const file=d.files.find(f=>f.id===a.fileId);
  return [projectName,a.kind,a.applicant,file?.name].join(' ').toLowerCase().includes(query);
 });
 return {next:list[0]||null,remaining:list.length};
}
const projectStates = [
 ['待我处理','orange'], ['进行中','amber'], ['已完成','green'], ['已归档','gray']
];
const queueTabs = {reviews:'待我审批',text:'文字交接',projects:'活跃项目'};
const textStates = {registered:'待结果',pending_review:'待审批',confirmed:'已确认',returned:'已退回',superseded:'需重提'};
const agentIds = ['CLAUDE-CODE','CODEX','ANTIGRAVITY','DEEPSEEK','GROK','GEMINI','HERMES','LOVABLE'];
const dash='—';
const timestamp=value=>{const ms=Date.parse(value);return Number.isFinite(ms)?ms:0;};
const two=value=>String(value).padStart(2,'0');
const localDateKey=d=>d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate());
const jump='<span class="cc-jump" aria-hidden="true">↗</span>';
function localTime(at,date=true){
 if(!at)return dash;
 const d=new Date(at);if(!Number.isFinite(d.getTime()))return dash;
 return (date?two(d.getMonth()+1)+'/'+two(d.getDate())+' ':'')+two(d.getHours())+':'+two(d.getMinutes());
}
function action(body,href,attrs=''){
 return href ? `<a href="${esc(href)}" ${attrs}>${body}</a>` : `<button type="button" ${attrs}>${body}</button>`;
}
function dot(tone){return `<i class="cc-dot" data-tone="${tone}" aria-hidden="true"></i>`;}
export function freshnessMarkup(status){
 const time=status.hasLoaded?localTime(status.lastReadAt,false):dash;
 const fault=status.error?(status.hasLoaded?'刷新失败 · 写操作已暂停':'读取失败 · 写操作已暂停'):'';
 return `<div class="cc-source" role="${status.error?'alert':'status'}" data-health="${status.error?'error':status.loading?'reading':'ready'}">
 ${dot(status.error?(status.hasLoaded?'amber':'red'):status.loading||!status.hasLoaded?'gray':'green')}<strong>${esc(status.sourceLabel)}</strong>
 <time datetime="${esc(status.lastReadAt||'')}">最后读取 ${time}</time>${fault?`<span class="cc-warning">${fault}</span>`:''}
 <button type="button" data-action="retry" aria-label="${status.error?'重新加载工作区':'刷新工作区'}" ${status.loading?'disabled':''}>${status.error?'重新加载':'刷新'}</button></div>`;
}

export function activityWeek(events, options={}){
 const now=options.now?new Date(options.now):new Date();
 const days=Array.from({length:7},(_,index)=>{
  const date=new Date(now.getFullYear(),now.getMonth(),now.getDate()-6+index);
  return {key:localDateKey(date),count:0,partial:false};
 });
 const byDate=new Map(days.map(day=>[day.key,day]));
 for(const event of events){
  const date=new Date(event.at);if(!Number.isFinite(date.getTime())||date>now)continue;
  const day=byDate.get(localDateKey(date));if(day)day.count++;
 }
 const rows=options.uploadActivity?.items||[];
 // The endpoint returns at most 50 newest audit rows. Events earlier than
 // that page may exist. Keep the lower bound only for overlapping days.
 if(rows.length>=50){
  const oldest=Math.min(...rows.map(row=>Date.parse(row.at)).filter(Number.isFinite));
  if(Number.isFinite(oldest)){
   const cutoff=localDateKey(new Date(oldest));
   for(const day of days)day.partial=day.key<=cutoff;
  }
 }
 return days;
}
function textRecords(d,status,projects){
 if(status.local){
  const tasks=[];
  for(const task of d.tasks||[]){
   const file=d.files.find(f=>f.id==='text-'+task.id);if(!file)continue;
   const decision=d.approvals.find(a=>a.fileId===file.id&&a.versionId===file.currentVersionId);
   tasks.push({title:task.title,project:projects.get(task.projectId)?.name,status:decision?(decision.status==='pending'?'pending_review':decision.status):(task.status==='done'?'confirmed':'registered'),
    at:file.versions?.at(-1)?.at,attrs:`data-text-task="${esc(task.id)}" data-project="${esc(task.projectId)}"`});
  }
  return tasks.reverse().sort(byTime);
 }
 const current=new Set(currentReviews(d).map(review=>review.id));
 const scoped=(d.agentWork?.jobs||[]).filter(j=>/^ct_(job|upload)_/.test(j.id)).map(job=>{
  const delivery=job.deliveries?.at(-1),review=delivery&&d.approvals.find(a=>a.id===delivery.approvalId);
  return {title:job.title,project:projects.get(job.projectId)?.name,at:review?.decidedAt||job.updatedAt||job.createdAt,
   status:review?(!current.has(review.id)?'superseded':review.status==='pending'?'pending_review':review.status):'registered',
   href:'/connect/?'+new URLSearchParams({projectId:job.projectId,jobId:job.id})};
 });
 const global=[...(status.textQueue||[])].reverse().map(job=>({...job,status:job.status||'pending_review',project:'全局交接',global:true,at:job.updatedAt||job.createdAt}));
 return [...global,...scoped.reverse()].sort(byTime);
}
function byTime(a,b){return timestamp(b.at)-timestamp(a.at);}
function toneFor(event){
 if(['error','rejected','unauthorized'].includes(event.outcome)||/退回|失败|拒绝/.test(event.result||''))return 'red';
 if(event.outcome==='saved'||/已确认|完成|成功/.test(event.result||''))return 'green';
 if(/待处|待审/.test(event.result||''))return 'orange';
 return event.type==='资料'||event.type==='文件'?'amber':'gray';
}
function caption(number,en,title,aside=''){
 return `<header class="cc-panel-head"><div class="cc-caption"><small class="cc-index">${number} / ${en}</small><h2>${title}</h2></div>${aside}</header>`;
}
function kpi(id,label,value,href,attrs,foot,orange=false){
 return `<article class="cc-kpi cc-kpi--${id}" data-alert="${orange}">${action(`<span class="cc-kpi-label">${label}</span>${jump}`,href,`class="cc-kpi-link" ${attrs}`)}
 <strong class="cc-number">${esc(value)}</strong><div class="cc-kpi-foot">${foot}</div></article>`;
}
function progress(status){
 const completed={registered:1,pending_review:2,returned:3,superseded:2,confirmed:4}[status]||0;
 const labels=['登记指令','提交结果','审批','完成'];
 return `<span class="cc-steps" data-status="${esc(status)}" aria-label="${esc(textStates[status]||status)}" title="${esc(textStates[status]||status)}">${labels.map((label,i)=>`<i data-done="${i<completed}" title="${label}"></i>`).join('')}</span>`;
}
function queuePanel(tab,items,error){
 const body=items.length?items.slice(0,4).map(record=>action(
  `<span class="cc-row-title">${esc(record.title)}</span><small class="cc-project">${esc(record.project||'')}</small>`+
  (tab==='text'?progress(record.status):`<span class="cc-item-state" data-tone="${record.tone||'gray'}">${esc(record.meta)}</span>`)+'<span class="cc-row-open">打开 '+jump+'</span>',
  record.href,`class="cc-row" ${record.attrs||''}`)).join(''):`<p class="cc-empty">${error||{reviews:'队列清空',text:'暂无文字交接',projects:'暂无活跃项目'}[tab]}</p>`;
 return `<div class="cc-queue-list" role="tabpanel" id="cc-panel-${tab}" aria-labelledby="cc-tab-${tab}" tabindex="0" data-cc-panel="${tab}" ${tab==='reviews'?'':'hidden'}>${body}</div>`;
}

export function managerDeskMarkup(d,status){
 const loaded=Boolean(status.hasLoaded),writable=loaded&&!status.error&&!status.loading&&status.canWrite!==false;
 const projects=loaded?d.projects:[],projectMap=new Map(projects.map(p=>[p.id,p]));
 const knownText=status.local||Array.isArray(status.textQueue);
 const texts=loaded?textRecords(d,status,projectMap):[];
 const reviews=loaded?currentReviews(d).filter(a=>a.status==='pending').map(a=>({
  title:d.files.find(f=>f.id===a.fileId)?.name||a.kind,project:projectMap.get(a.projectId)?.name,at:a.createdAt,meta:'待审批',tone:'orange',href:link('approvals',{status:'pending',selected:a.id})
 })):[];
 const pending=[...reviews,...texts.filter(t=>t.global&&t.status==='pending_review').map(t=>({...t,meta:'待审批',tone:'orange'}))].sort(byTime);
 const count=n=>loaded?n:dash;
 const fullCount=n=>!loaded?dash:knownText?n:n?'≥'+n:dash;
 const events=loaded?[...(d.activities||[])].sort(byTime):[];
 const lastEvent=new Map();
 for(const event of events)if(event.projectId&&!lastEvent.has(event.projectId))lastEvent.set(event.projectId,event.at);
 const distributions=projectStates.map(([label,tone])=>({label,tone,count:0}));
 const active=[];
 for(const p of projects){
  const label=projectState(d,p),group=distributions.find(item=>item.label===label);group.count++;
  if(label==='进行中'||label==='待我处理')active.push({title:p.name,project:p.stage,at:lastEvent.get(p.id),meta:label,tone:group.tone,href:link('projects/'+encodeURIComponent(p.id))});
 }
 active.sort(byTime);
 const inProgress=distributions[1].count,ratio=projects.length?Math.round(100*inProgress/projects.length):0;
 const week=activityWeek(events,status),weekCount=week.reduce((total,day)=>total+day.count,0),maxDay=Math.max(1,...week.map(day=>day.count));
 const spark=`<div class="cc-spark" aria-label="近七日活动">${week.map(day=>{
  const tip=day.key+' · '+(loaded?(day.partial?'至少 ':'')+day.count+' 条':'未读取');
  return `<i role="img" tabindex="0" aria-label="${esc(tip)}" data-zero="${day.count===0}" title="${esc(tip)}" data-tooltip="${esc(tip)}" style="--level:${Math.round(100*day.count/maxDay)}%"></i>`;
 }).join('')}</div>`;
 const textAction=status.local?'data-noor-connect':'';
 const textHref=status.local?null:'/connect/';
 const first=pending[0];
 const start=action(`开始审批 <b class="cc-badge">${fullCount(pending.length)}</b>`,writable?first?.href:null,
  `class="cc-start" data-cc-start ${!writable||!first?'disabled':''}`);
 const sourceUnknown=!loaded?'未读取':!knownText?'文字队列未读取':'';
 const agentData=status.uploadActivity||{},signals=agentAccess({activities:events},agentData);
 const knownAgents=loaded&&(status.local||['ok','empty','local'].includes(agentData.state));
 const matrix=signals.map(({name,last},i)=>{
  const signal=last?'linked':knownAgents?'idle':'unknown';
  const label=last?'已有提交':knownAgents?'未接入':agentData.state==='unauthorized'?'登录后查看':'未读取';
  return action(`${dot(last?'green':'gray')}<strong>${esc(name)}</strong><small>${last?esc(localTime(last.at)):label}</small>`,
   link('agents',{agent:agentIds[i]}),`class="cc-agent" data-signal="${signal}" aria-label="${esc(name+' · '+label+(last?' · '+localTime(last.at):''))}"`);
 }).join('');
 const weekValue=loaded?(week.some(day=>day.partial)?'≥':'')+weekCount:dash;
 const timeline=events.slice(0,8).map(event=>`<li>${action(`${dot(toneFor(event))}<span>${esc(event.title)}</span><time datetime="${esc(event.at||'')}">${localTime(event.at)}</time>`,link('activity',{selected:event.id}))}</li>`).join('');
 const tabs=Object.entries(queueTabs).map(([tab,label],i)=>`<button type="button" role="tab" id="cc-tab-${tab}" aria-controls="cc-panel-${tab}" aria-selected="${!i}" tabindex="${i?-1:0}" data-cc-tab="${tab}">${label}</button>`).join('');
 return `<header class="cc-top"><div class="cc-brand"><span class="cc-wordmark">NOOR <span aria-hidden="true">·</span></span><h1 id="control-desk-title" tabindex="-1">中控台</h1></div>${freshnessMarkup(status)}
 <nav class="cc-actions" aria-label="工作区操作"><button type="button" class="cc-primary" data-action="new-project" ${writable?'':'disabled'}><span aria-hidden="true">＋</span> 新建项目</button>${start}${action('返回首页',link('overview'),'class="cc-home"')}</nav></header>
 <div class="cc-kpis">
 ${kpi('reviews','待我审批',fullCount(pending.length),link('approvals',{status:'pending'}),'',pending.length?action('去处理 '+jump,first.href):sourceUnknown||'队列清空',pending.length>0)}
 ${kpi('text','文字交接',fullCount(texts.length),textHref,textAction,`<span class="cc-text-stat">待结果 <b>${fullCount(texts.filter(t=>t.status==='registered').length)}</b></span> · <span class="cc-text-stat">待审批 <b>${fullCount(texts.filter(t=>t.status==='pending_review').length)}</b></span>`)}
 ${kpi('projects','进行中项目',count(inProgress),link('projects',{status:'进行中'}),'',`<span class="cc-meter" aria-hidden="true"><i style="width:${ratio}%"></i></span><span>${count(inProgress)} / ${count(projects.length)}</span>`)}
 ${kpi('activity','近期活动（7 日）',weekValue,link('activity'),'',spark)}
 </div><div class="cc-main"><div class="cc-left">
 <section class="cc-panel cc-distribution">${caption('01','PROJECTS','项目状态分布',`<span class="cc-meta">总项目 <b>${count(projects.length)}</b></span>`)}
 <div class="cc-segments" aria-hidden="true">${distributions.filter(g=>g.count).map(g=>`<i data-tone="${g.tone}" style="flex:${g.count}"></i>`).join('')}</div>
 <div class="cc-legend">${distributions.map(g=>action(`${dot(g.tone)}<span>${g.label}</span><b>${count(g.count)}</b>`,link('projects',{status:g.label}))).join('')}</div></section>
 <section class="cc-panel cc-queue">${caption('02','QUEUE','待处理与交接队列')}<div class="cc-tabs" role="tablist" aria-label="队列分类">${tabs}</div>
 ${queuePanel('reviews',pending,sourceUnknown)}${queuePanel('text',texts,sourceUnknown)}${queuePanel('projects',active,!loaded?'未读取':'')}</section></div>
 <div class="cc-right"><section class="cc-panel cc-agents">${caption('03','AGENTS','智能体接入')}<div class="cc-matrix">${matrix}</div></section>
 <section class="cc-panel cc-feed">${caption('04','ACTIVITY','实时活动')}
 ${timeline?`<ol class="cc-timeline">${timeline}</ol>`:`<p class="cc-empty">${loaded?'暂无活动':'未读取'}</p>`}<footer class="cc-feed-foot">${action('查看全部 '+jump,link('activity'),'class="cc-meta"')}</footer></section></div></div>`;
}

export function mountManagerDesk(root){
 const tabs=[...root.querySelectorAll('[data-cc-tab]')],panels=root.querySelectorAll('[data-cc-panel]');
 if(!tabs.length)return;
 function select(key){
  root.dataset.ccActiveTab=key;
  for(const tab of tabs){
   const active=tab.dataset.ccTab===key;
   tab.setAttribute('aria-selected',String(active));tab.tabIndex=active?0:-1;
  }
  for(const panel of panels)panel.hidden=panel.dataset.ccPanel!==key;
 }
 const initial=tabs.find(tab=>tab.dataset.ccTab===root.dataset.ccActiveTab)||tabs[0];
 select(initial.dataset.ccTab);
 tabs.forEach((tab,index)=>{
  tab.onclick=()=>select(tab.dataset.ccTab);
  tab.onkeydown=event=>{
   const dest={ArrowRight:(index+1)%tabs.length,ArrowLeft:(index+tabs.length-1)%tabs.length,Home:0,End:tabs.length-1}[event.key];
   if(dest===undefined)return;
   event.preventDefault();select(tabs[dest].dataset.ccTab);tabs[dest].focus();
  };
 });
}

export function agentSignalMarkup(last,state='loading'){
 const known=['ok','empty','local'].includes(state);
 const label=last?'已有提交':known?'未接入':state==='unauthorized'?'登录后查看':state==='loading'?'读取中':'未读取';
 const latest=last?`<a href="${esc(link('activity',{selected:last.id}))}" aria-label="查看提交：${esc(last.title||'上传记录')}"><span>${esc(last.title||'上传记录')}</span><time>${esc(readTime(last.at))}</time></a>`:'';
 return `<div class="agent-signal"><span class="agent-link-state">${label}</span>${latest}</div>`;
}
