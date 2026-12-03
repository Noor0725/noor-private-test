import {projectPhase,roundResults,roundName} from './project-rounds.js';
// Manager desk: what needs handling now, data freshness, and agent access state.
// Pure markup helpers; all actions reuse existing data-action / route handlers.
import {localLetterResultId,textFileForTask} from './local-text-tasks.js';
import {letterUrl} from './project-handoff.js';
import {uploadAgentRole} from './agent-roles.js';
import {currentReviews,projectState} from './workflow-model.js';
import {projectUrl} from './project-route.js';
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
const queueTabs = {reviews:'文字交接',projects:'活跃项目'};
const deskLetter=(params={})=>letterUrl({from:'control',...params});
const textStates = {registered:'待结果',pending_review:'待审批',confirmed:'已确认',returned:'已退回',superseded:'需重提'};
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
 const readAt=status.hasLoaded?'最后读取 '+localTime(status.lastReadAt):'';
 const label=status.error?'重新加载':status.loading?'读取中':'刷新';
 const description=[status.sourceLabel,readAt].filter(Boolean).join(' · ');
 const warning=status.error
  ? `<span class="cc-warning" role="alert" data-tone="${status.hasLoaded?'amber':'red'}">${status.hasLoaded?'刷新失败 · '+readAt:'读取失败'} · 写操作已暂停</span>`
  : '';
 return `<div class="cc-source" data-health="${status.error?'error':status.loading?'reading':'ready'}">
 <button type="button" data-action="retry" aria-label="${esc([label+'工作区',description].filter(Boolean).join(' · '))}" title="${esc(description)}" ${status.loading?'disabled':''}>${label}</button>${warning}</div>`;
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
   const file=textFileForTask(d,task.id);if(!file)continue;
   const result=d.files.find(f=>f.id===localLetterResultId(task.id));
   const decision=result&&d.approvals.findLast(a=>a.fileId===result.id&&a.versionId===result.currentVersionId);
   tasks.push({title:task.title,project:projects.get(task.projectId)?.name,status:decision?(decision.status==='pending'?'pending_review':decision.status):(task.status==='done'?'confirmed':'registered'),
    at:decision?.decidedAt||decision?.createdAt||file.versions?.at(-1)?.at,reviewId:decision?.id,href:deskLetter({projectId:task.projectId,jobId:task.id})});
  }
  return tasks.reverse().sort(byTime);
 }
 const current=new Set(currentReviews(d).map(review=>review.id));
 const scoped=(d.agentWork?.jobs||[]).filter(j=>/^ct_(job|upload)_/.test(j.id)).map(job=>{
  const delivery=job.deliveries?.at(-1),review=delivery&&d.approvals.find(a=>a.id===delivery.approvalId);
  return {title:job.title,project:projects.get(job.projectId)?.name,at:review?.decidedAt||job.updatedAt||job.createdAt,
   status:review?(!current.has(review.id)?'superseded':review.status==='pending'?'pending_review':review.status):'registered',
   reviewId:review?.id,href:deskLetter({projectId:job.projectId,jobId:job.id})};
 });
 const global=[...(status.textQueue||[])].reverse().map(job=>({...job,status:job.status||'pending_review',project:'全局交接',href:deskLetter({jobId:job.id}),at:job.updatedAt||job.createdAt}));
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
  (tab==='reviews'?progress(record.status):`<span class="cc-item-state" data-tone="${record.tone||'gray'}">${esc(record.meta)}</span>`)+'<span class="cc-row-open">打开 '+jump+'</span>',
  record.href,`class="cc-row" ${record.attrs||''}`)).join(''):`<p class="cc-empty">${error||{reviews:'暂无交接',projects:'暂无活跃项目'}[tab]}</p>`;
 return `<div class="cc-queue-list" role="tabpanel" id="cc-panel-${tab}" aria-labelledby="cc-tab-${tab}" tabindex="0" data-cc-panel="${tab}" ${tab==='reviews'?'':'hidden'}>${body}</div>`;
}

const uploadResultNames={error:'保存失败',rejected:'提交被拒绝',unauthorized:'凭据不匹配'};
const failureReports=new Set(['upload_failed','task_failed','source_unavailable','validation_failed','transfer_failed']);
const uploadTargets={handoff:'文字交接',artifact:'项目产物',library:'资料库',status:'失败上报'};
const uploadReadLabels={unauthorized:'需要所有者登录',error:'读取失败',unconfigured:'上传接口未启用',local:'云端记录未读取',loading:'读取中'};
function connectionRecords(name,data,status){
 const slug=name.toLowerCase().replaceAll(' ','-');
 const upload=Boolean(uploadAgentRole(name));
 const cloudUpload=upload&&!status.local;
 const list=status.uploadActivity||{};
 const scoped=status.agentReads?.[slug];
 let state,success,failure;
 if(cloudUpload){
  state=scoped?.state||list.state||(status.local?'local':'loading');
  if(state==='ok'||state==='empty'){
   const matches=row=>norm(row.agent||row.agentLabel)===norm(name);
   const rows=[...(scoped?.items||list.items||[]),...(list.latestSubmissions||[])].filter(matches).sort(byTime);
   success=rows.find(row=>row.outcome==='saved');
   failure=rows.find(row=>Object.hasOwn(uploadResultNames,row.outcome));
  }
 }else{
  state=status.error?'error':status.hasLoaded?'ok':'loading';
  if(state==='ok')success=(data.activities||[]).filter(row=>row.source!=='agent-upload'&&norm(row.actor)===norm(name)&&
   !['审批','任务','项目'].includes(row.type)&&(/^(上传|提交)/.test(row.title)||['上传','提交'].includes(row.type))).sort(byTime)[0];
 }
 const label=uploadReadLabels[state]||(success?'已有提交':failure?'有失败记录':'暂无提交记录');
 return {slug,name,upload,state,success,failure,label,reading:cloudUpload&&scoped?.state==='loading',tone:success?'green':failure?'red':'gray',source:cloudUpload?'云端上传活动':status.sourceLabel||(status.local?'本机工作区':'工作区活动')};
}
function uploadEndpoints(agent){
 if(!agent.upload)return '<dl class="cc-connection-events"><div class="cc-connection-row"><dt>上传接口</dt><dd>未开通</dd></div></dl>';
 const base='https://business.ethansilas.com/api/noor/agent-upload/v1/'+agent.slug+'/';
 return `<details class="cc-endpoints"><summary>上传接口</summary><dl><dt>鉴权</dt><dd>Authorization: Bearer &lt;${esc(agent.name)} Token&gt;</dd>${Object.entries(uploadTargets).map(([key,name])=>`<dt>${name}</dt><dd><code>POST ${base}${key}</code></dd>`).join('')}</dl></details>`;
}
function connectionRow(label,row,meta){
 if(!row)return '';
 return `<div class="cc-connection-row"><dt>${label}</dt><dd>${row.title?`<strong>${esc(row.title)}</strong>`:''}${meta?`<span>${esc(meta)}</span>`:''}<time datetime="${esc(row.at||'')}">${esc(localTime(row.at))}</time></dd></div>`;
}
function agentConnections(data,status){
 const agents=TARGET_AGENTS.map(name=>connectionRecords(name,data,status));
 const matrix=agents.map(a=>`<button type="button" class="cc-agent" data-cc-agent="${a.slug}" data-signal="${a.success?'linked':a.failure?'failed':['ok','empty'].includes(a.state)?'idle':'unknown'}" aria-controls="cc-agent-inspector" aria-expanded="false" aria-label="${esc(a.name+' · '+a.label)}">${dot(a.tone)}<strong>${esc(a.name)}</strong><small>${a.success?esc(localTime(a.success.at)):esc(a.label)}</small></button>`).join('');
 const panels=agents.map(a=>{
  const failed=a.failure;
  const failureLabel=failed&&(failureReports.has(failed.detail)&&failed.outcome==='error'?'失败上报':uploadResultNames[failed.outcome]);
  const failedTarget=failed&&uploadTargets[failed.target];
  return `<template data-cc-template="${a.slug}"><section class="cc-connection" data-cc-agent-panel="${a.slug}" aria-label="${esc(a.name)}接入"><div class="cc-connection-top"><button type="button" data-cc-agent-back="${a.slug}">← 返回列表</button><button type="button" data-action="control-agent-retry" data-agent="${a.slug}"${a.reading?' disabled aria-busy="true"':''}>重新读取</button></div>
   <h3>${esc(a.name)}</h3><p class="cc-connection-state" role="status">${dot(a.tone)}${esc(a.label)}<small>${esc(a.source)}</small></p>${a.state==='unauthorized'?'<a class="cc-owner-login" href="/api/noor/auth/github/start" target="_blank" rel="noopener">所有者登录 ↗</a>':''}<dl class="cc-connection-events">${connectionRow('最近成功提交',a.success,uploadTargets[a.success?.target])}${connectionRow('最近失败',failed,[failureLabel,failedTarget].filter(Boolean).join(' · '))}</dl>${uploadEndpoints(a)}</section></template>`;
 }).join('');
 return `<div class="cc-matrix">${matrix}</div><div id="cc-agent-inspector" hidden></div>${panels}`;
}
function mountConnections(root){
 const matrix=root.querySelector('.cc-matrix'),inspector=root.querySelector('#cc-agent-inspector');
 if(!matrix||!inspector)return;
 const buttons=[...matrix.querySelectorAll('[data-cc-agent]')];
 function show(slug,focus){
  const template=[...root.querySelectorAll('[data-cc-template]')].find(el=>el.dataset.ccTemplate===slug);
  const previous=root.dataset.ccSelectedAgent;
  if(template)root.dataset.ccSelectedAgent=slug;
  else delete root.dataset.ccSelectedAgent;
  matrix.hidden=Boolean(template);inspector.hidden=!template;
  inspector.replaceChildren(...(template?[template.content.cloneNode(true)]:[]));
  for(const btn of buttons)btn.setAttribute('aria-expanded',String(Boolean(template)&&btn.dataset.ccAgent===slug));
  const back=inspector.querySelector('[data-cc-agent-back]');
  if(back)back.onclick=()=>show('',true);
  if(focus)(back||buttons.find(btn=>btn.dataset.ccAgent===previous))?.focus({preventScroll:true});
 }
 for(const btn of buttons)btn.onclick=()=>show(btn.dataset.ccAgent,true);
 inspector.onkeydown=event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();show('',true);}};
 show(root.dataset.ccSelectedAgent,false);
}

function deskCount(value,loaded,complete=true){
 if(!loaded)return dash;
 if(complete)return value;
 return value?'≥'+value:dash;
}

export function managerDeskSummary(d,status){
 const loaded=Boolean(status.hasLoaded);
 const projects=loaded?d.projects:[],projectMap=new Map(projects.map(p=>[p.id,p]));
 const knownText=status.local||Array.isArray(status.textQueue);
 const texts=loaded?textRecords(d,status,projectMap):[];
 const textReviews=new Set(texts.map(t=>t.reviewId).filter(Boolean));
 const roundLetters=[];
 for(const record of loaded?d.projectRounds||[]:[]){
  for(const entry of record.rounds)for(const item of roundResults(d,entry))if(item.review)textReviews.add(item.review.id);
  const project=projectMap.get(record.projectId),number=record.rounds.length;
  if(projectPhase(d,project)==='review')roundLetters.push({title:roundName(number),project:project.name,at:record.rounds.at(-1).requestedAt,status:'pending_review',href:deskLetter({projectId:project.id,jobId:'round:'+number})});
 }

 const reviews=loaded?currentReviews(d).filter(a=>!textReviews.has(a.id)).map(a=>({
  title:d.files.find(f=>f.id===a.fileId)?.name||a.kind,project:projectMap.get(a.projectId)?.name,
  at:a.decidedAt||a.createdAt,status:a.status==='pending'?'pending_review':a.status,
  href:deskLetter({projectId:a.projectId,approvalId:a.id})
 })):[];
 const letters=[...texts,...reviews,...roundLetters].sort(byTime);
 const pending=letters.filter(row=>row.status==='pending_review');
 const distributions=projectStates.map(([label,tone])=>({label,tone,count:0}));
 const projectRows=projects.map(project=>{
  const label=projectState(d,project),group=distributions.find(item=>item.label===label);
  group.count++;
  return {project,group};
 });
 return {projectRows,distributions,texts,letters,pending,knownText,
  c:{pending:deskCount(pending.length,loaded,knownText),inProgress:deskCount(distributions[1].count,loaded)}};
}

export function managerDeskMarkup(d,status){
 const loaded=Boolean(status.hasLoaded),writable=loaded&&!status.error&&!status.loading&&status.canWrite!==false;
 const {projectRows,distributions,texts,letters,pending,knownText,c}=managerDeskSummary(d,status);
 const queue=[...pending,...letters.filter(row=>row.status!=='pending_review')];
 const count=n=>deskCount(n,loaded);
 const fullCount=n=>deskCount(n,loaded,knownText);
 const events=loaded?[...(d.activities||[])].sort(byTime):[];
 const lastEvent=new Map();
 for(const event of events)if(event.projectId&&!lastEvent.has(event.projectId))lastEvent.set(event.projectId,event.at);
 const active=[];
 for(const {project,group:{label,tone}} of projectRows){
  if(label==='进行中'||label==='待我处理')active.push({title:project.name,project:project.stage,at:lastEvent.get(project.id),meta:label,tone,href:projectUrl(project.id)});
 }
 active.sort(byTime);
 const totalProjects=projectRows.length,inProgress=distributions[1].count;
 const ratio=totalProjects?Math.round(100*inProgress/totalProjects):0;
 const week=activityWeek(events,status),weekCount=week.reduce((total,day)=>total+day.count,0),maxDay=Math.max(1,...week.map(day=>day.count));
 const spark=`<div class="cc-spark" aria-label="近七日活动">${week.map(day=>{
  const tip=day.key+' · '+(loaded?(day.partial?'至少 ':'')+day.count+' 条':'未读取');
  return `<i role="img" tabindex="0" aria-label="${esc(tip)}" data-zero="${day.count===0}" title="${esc(tip)}" data-tooltip="${esc(tip)}" style="--level:${Math.round(100*day.count/maxDay)}%"></i>`;
 }).join('')}</div>`;
 const start=action(`开始审批 <b class="cc-badge">${c.pending}</b>`,writable&&pending.length?deskLetter({filter:'pending_review',queue:1}):null,
  `class="cc-start" data-cc-start ${!writable||!pending.length?'disabled':''}`);
 const sourceUnknown=!loaded?'未读取':!knownText?'文字队列未读取':'';
 const weekValue=loaded?(week.some(day=>day.partial)?'≥':'')+weekCount:dash;
 const timeline=events.slice(0,8).map(event=>`<li>${action(`${dot(toneFor(event))}<span>${esc(event.title)}</span><time datetime="${esc(event.at||'')}">${localTime(event.at)}</time>`,link('activity',{selected:event.id}))}</li>`).join('');
 const tabs=Object.entries(queueTabs).map(([tab,label],i)=>`<button type="button" role="tab" id="cc-tab-${tab}" aria-controls="cc-panel-${tab}" aria-selected="${!i}" tabindex="${i?-1:0}" data-cc-tab="${tab}">${label}</button>`).join('');
 return `<header class="cc-top">${freshnessMarkup(status)}
 <nav class="cc-actions" aria-label="工作区操作"><button type="button" class="cc-primary" data-action="new-project" ${writable?'':'disabled'}><span aria-hidden="true">＋</span> 新建项目</button>${start}<button type="button" class="cc-close" data-action="close-control" aria-label="收起中控台" title="收起中控台"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15"/></svg></button></nav></header>
 <div class="cc-kpis">
 ${kpi('reviews','待我审批',c.pending,deskLetter({filter:'pending_review'}),'',`${action('文字交接 '+jump,deskLetter())}<span class="cc-text-stat">${sourceUnknown||'待结果 <b>'+fullCount(texts.filter(t=>t.status==='registered').length)+'</b>'}</span>`,pending.length>0)}
 ${kpi('projects','进行中项目',c.inProgress,link('projects',{status:'进行中'}),'',`<span class="cc-meter" aria-hidden="true"><i style="width:${ratio}%"></i></span><span>${c.inProgress} / ${count(totalProjects)}</span>`)}
 ${kpi('activity','近期活动（7 日）',weekValue,link('activity'),'',spark)}
 </div><div class="cc-main"><div class="cc-left">
 <section class="cc-panel cc-distribution">${caption('01','PROJECTS','项目状态分布',`<span class="cc-meta">总项目 <b>${count(totalProjects)}</b></span>`)}
 <div class="cc-segments" aria-hidden="true">${distributions.filter(g=>g.count).map(g=>`<i data-tone="${g.tone}" style="flex:${g.count}"></i>`).join('')}</div>
 <div class="cc-legend">${distributions.map(g=>action(`${dot(g.tone)}<span>${g.label}</span><b>${count(g.count)}</b>`,link('projects',{status:g.label}))).join('')}</div></section>
 <section class="cc-panel cc-queue">${caption('02','QUEUE','待处理与交接队列')}<div class="cc-tabs" role="tablist" aria-label="队列分类">${tabs}</div>
 ${queuePanel('reviews',queue,sourceUnknown)}${queuePanel('projects',active,!loaded?'未读取':'')}</section></div>
 <div class="cc-right"><section class="cc-panel cc-agents">${caption('03','AGENTS','智能体接入')}${agentConnections(d,status)}</section>
 <section class="cc-panel cc-feed">${caption('04','ACTIVITY','实时活动')}
 ${timeline?`<ol class="cc-timeline">${timeline}</ol>`:`<p class="cc-empty">${loaded?'暂无活动':'未读取'}</p>`}<footer class="cc-feed-foot">${action('查看全部 '+jump,link('activity'),'class="cc-meta"')}</footer></section></div></div>`;
}

export function mountManagerDesk(root){
 mountConnections(root);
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
