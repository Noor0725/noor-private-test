import {agentDetailIdentity} from './agent-detail-data.js';
import {GALLERY_SEATS, agentPortrait} from './agent-roles.js';
import {agentParticipation} from './agent-participation.js';
import {agentName, roundName, projectPhase, phaseLabel} from './project-rounds.js';
import {projectHref} from './project-route.js';
import {projectHandoffLink,letterUrl} from './project-handoff.js';
import {agentJobState} from './agent-work.js';

const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
})[c]);
const route = (page, params) => '#/' + page + '?' + new URLSearchParams(params);
const websites = {GROK:'https://grok.com/',LOVABLE:'https://lovable.dev/',GEMINI:'https://gemini.google.com/',DEEPSEEK:'https://chat.deepseek.com/'};
const targets = {handoff:'文字交接', artifact:'项目产物', library:'资料库', status:'状态上报'};
const outcomes = {saved:'已保存', duplicate:'重复提交', error:'失败', rejected:'已拒绝', unauthorized:'鉴权失败'};
const tones = {saved:'green', duplicate:'amber', error:'red', rejected:'red', unauthorized:'red'};
const reportStates = {queued:'待处理',running:'处理中',blocked:'受阻',completed:'已完成',failed:'失败',cancelled:'已取消',interrupted:'已中断'};
const dateFormat = new Intl.DateTimeFormat('sv-SE', {year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
const number = value => Number.isSafeInteger(value) && value >= 0 ? String(value) : '—';

function timestamp(value) {
  const date = new Date(value);
  if (!value || !Number.isFinite(date.getTime())) return '<span class="ad-na">—</span>';
  const [day, clock] = dateFormat.format(date).split(' ');
  return `<time datetime="${escape(date.toISOString())}"><span>${day}</span> <span>${clock}</span></time>`;
}
function status(label, tone = 'dim') {
  return `<span class="ad-state" data-tone="${tone}"><i aria-hidden="true"></i>${escape(label)}</span>`;
}
function link(href, label) {
  return `<a class="ad-link" href="${escape(href)}">${escape(label)}</a>`;
}
function empty(message) {
  return `<p class="ad-empty" role="status">${escape(message)}</p>`;
}
function controls(identity) {
  return `<nav class="ad-nav" aria-label="智能体导航"><a class="ad-back" href="#/agents"><span aria-hidden="true">←</span> 返回上一页</a>
    <div class="ad-seats" aria-label="切换智能体">${GALLERY_SEATS.map(seat => `<a href="${route('agents',{agent:seat.id})}" data-agent-switch="${seat.id}"${identity.id===seat.id?' aria-current="page"':''}>${escape(seat.name)}</a>`).join('')}</div></nav>`;
}
function identityCard(seat, participation, busy, loaded) {
  const active=!seat.standby;
  const metric=(name,value)=>`<div><dt>${name}</dt><dd>${number(loaded?value:undefined)}</dd></div>`;
  const website=websites[seat.id]?`<a class="ad-link" href="${websites[seat.id]}" target="_blank" rel="noopener noreferrer">打开官网 ↗</a>`:'';
  const refresh=active?`<button type="button" data-action="agent-detail-refresh" data-agent="${seat.id}"${busy?' disabled aria-busy="true"':''}>刷新记录</button>`:'';
  const metrics=active?`<dl class="ad-metrics">${metric('参与项目',participation.projects)}${metric(seat.id==='GROK'?'已派单轮次':'参与轮次',participation.rounds.length)}
    <div><dt>最近参与</dt><dd class="ad-date">${timestamp(loaded&&participation.latest)}</dd></div></dl>`:'';
  return `<section class="ad-card ad-identity" aria-labelledby="detail-page-title">
    <div class="ad-person">${status(active?'实时在线':'通道预留 · 待接入',active?'live':'reserved')}
    <h2 id="detail-page-title" tabindex="-1">${escape(seat.name)}</h2><p class="ad-role">${escape(seat.role)}</p>
    ${metrics}${website||refresh?`<div class="ad-read">${refresh}${website}</div>`:''}</div>
    <div class="ad-portrait"><img src="${escape(agentPortrait(seat))}" alt="" width="640" height="420" decoding="async"></div></section>`;
}
function progressBoard(seat, participation, data, query, options) {
  let body;
  if(seat.standby){
    body='<p class="ad-reserved-note">接入 GitHub Webhook 或 CLI 回写后，这里会同步项目名称、工作轮次与最新进度。</p>';
  }else{
    const filter=query.get('project');
    const records=new Map((data.projectRounds||[]).map(record=>[record.projectId,record]));
    const projects=(data.projects||[]).filter(project=>participation.projectIds.has(project.id)&&(!filter||filter===project.id));
    const rows=projects.map(project=>{
      const record=records.get(project.id);
      const current=record?.finalRound||record?.rounds.length;
      const last=participation.rounds.filter(row=>row.project.id===project.id).reduce((n,row)=>Math.max(n,row.number),0);
      const phase=projectPhase(data,project);
      return `<li class="ad-progress-row" data-progress-project="${escape(project.id)}"><div><strong>${escape(project.name)}</strong>
        <span class="ad-round">${current?roundName(current):'尚未分轮'}${last&&last!==current?' · 上次参与 '+roundName(last):''}</span></div>
        <span class="ad-phase" data-phase="${phase}">${escape(phaseLabel[phase])}</span>
        ${link(projectHref(project.id,current),'进入项目审阅台')}</li>`;
    });
    body=rows.length?`<ul class="ad-progress-list">${rows.join('')}</ul>`:empty(options.error?'项目进度暂时无法读取':options.hasLoaded===false?'正在读取项目进度…':'暂无关联项目');
  }
  return `<section class="ad-card ad-progress" aria-labelledby="agent-progress-title"><header><h3 id="agent-progress-title">实时进度与工作流</h3></header>${body}</section>`;
}
function recordDestination(row) {
  const refs = row.workspace;
  if (row.outcome === 'saved' && refs?.target === row.target) {
    if (row.target === 'handoff' && refs.jobId) {
      return letterUrl({projectId:refs.projectId,jobId:refs.jobId});
    }
    if (row.target === 'artifact' && refs.fileId && refs.versionId) return route('artifacts', {selected:refs.fileId,version:refs.versionId});
    if (row.target === 'library' && refs.materialId && refs.materialVersionId) return route('library', {selected:refs.materialId,version:refs.materialVersionId});
  }
  return row.id ? route('activity', {selected:row.id,agentEvent:'1'}) : '';
}
function auditRows(result, identity) {
  const byId = new Map();
  for (const row of [result.latestSuccess, result.latestFailure, ...(result.items || [])]) {
    if (!row?.id || agentDetailIdentity(row.agent || row.agentLabel)?.id !== identity.id) continue;
    byId.set(row.id, {key:row.id,target:targets[row.target] || '上传',outcome:outcomes[row.outcome] || '提交记录',
      tone:tones[row.outcome],title:row.title || outcomes[row.outcome] || '提交记录',at:row.at,href:recordDestination(row),
      version:row.outcome === 'saved' ? row.workspace?.versionId || row.workspace?.materialVersionId : null, jobId:row.outcome === 'saved' ? row.workspace?.jobId : null});
  }
  return [...byId.values()];
}
function deliveries(data, jobs) {
  const rows = [];
  for (const job of jobs) for (const item of job.deliveries || []) {
    const file = data.files?.find(entry => entry.id === item.fileId);
    const version = file?.versions.find(entry => entry.id === item.versionId);
    if (!version) continue;
    const review = data.approvals?.find(entry => entry.id === item.approvalId);
    const label = {pending:'待审批',confirmed:'已确认',returned:'已退回',superseded:'历史版本'}[review?.status] || '已保存';
    rows.push({key:'delivery-' + version.id,target:'项目产物',outcome:label,tone:({returned:'red',pending:'amber'})[review?.status] || 'green',
      title:file.name,at:item.at || version.at,href:route('artifacts',{selected:file.id,version:version.id}),version:version.id,jobId:job.id});
  }
  return rows;
}
function localTaskLink(task, label) {
  return `<button type="button" class="ad-link" data-text-task="${escape(task.id)}" data-project="${escape(task.projectId)}">${escape(label)}</button>`;
}
function recentRecords(identity, result, data, jobs, options, active) {
  const rows = auditRows(result, identity);
  const known = new Set(rows.map(row => row.version).filter(Boolean));
  for (const row of deliveries(data, jobs)) if (!known.has(row.version)) {known.add(row.version);rows.push(row);}
  for (const material of data.workspace?.materials || []) {
    if (!material.id.startsWith('upl_') || agentDetailIdentity(material.source)?.id !== identity.id) continue;
    // Upload ownership belongs to the original material version, not later edits made by a reader.
    const original = material.versions?.[0];
    if (!original || known.has(original.id) || jobs.some(job => job.deliveries?.some(d => d.materialVersionId === original.id))) continue;
    known.add(original.id);
    rows.push({key:material.id,target:'资料库',title:material.name,outcome:'已入库',tone:'green',at:original.at,
      href:route('library',{selected:material.id,version:original.id})});
  }
  if (options.scope === 'local') for (const event of data.activities || []) {
    if (agentDetailIdentity(event.actor)?.id !== identity.id || !event.id || !['上传','提交'].includes(event.type) && !/^(上传|提交)(?!审核|审批)/.test(event.title || '')) continue;
    if (['审批','项目','任务'].includes(event.type) || (event.versionId && known.has(event.versionId)) || rows.some(row => row.key === event.id)) continue;
    const tone = /失败|拒绝/.test(event.result || '') ? 'red' : 'dim';
    rows.push({key:event.id,target:event.type,title:event.title,outcome:event.result || '已记录',tone,at:event.at,
      href:route('activity',{selected:event.id})});
  }
  for (const item of data.textQueue || []) {
    if (item.provenance !== 'upload' || agentDetailIdentity(item.agent)?.id !== identity.id || !item.id || rows.some(row => row.jobId === item.id)) continue;
    rows.push({key:item.id,target:'文字交接',title:item.title,at:item.updatedAt || item.at,outcome:({pending_review:'待审批',confirmed:'已确认',returned:'已退回'})[item.status] || '已登记',
      tone:item.status === 'returned' ? 'red' : item.status === 'confirmed' ? 'green' : 'amber',href:letterUrl({jobId:item.id})});
  }
  const reports = result.reports || [];
  for (const report of reports) {
    if (report.source !== 'local-hermes') continue;
    const task = data.tasks?.find(item => item.id === report.taskId);
    if (!task) continue;
    rows.push({key:report.id || task.id,target:'文字交接',title:task.title,control:localTaskLink(task,task.title),
      outcome:reportStates[report.status] || '已记录',tone:report.status==='completed'?'green':['failed','interrupted'].includes(report.status)?'red':'amber',at:report.receivedAt});
  }
  rows.sort((a,b) => (Date.parse(b.at)||0) - (Date.parse(a.at)||0));
  const rowMarkup = row => `<li class="ad-record" data-agent-record="${escape(row.key)}"><div class="ad-record-meta"><span class="ad-type">${escape(row.target)}</span>${status(row.outcome,row.tone)}</div>
    <div class="ad-record-title">${row.control || (row.href ? link(row.href,row.title) : escape(row.title))}</div>${timestamp(row.at)}</li>`;
  const list = items => `<ul class="ad-record-list">${items.map(rowMarkup).join('')}</ul>`;
  let message = '';
  const needsLogin=active&&(result.state==='unauthorized'||result.reportState==='unauthorized');
  if (needsLogin) message='登录后查看交付记录';
  else if (active&&(result.state==='error'||result.reportState==='error'||options.error)) message='交付记录读取失败';
  if (!message&&!rows.length) return '';
  const login=needsLogin?'<a class="ad-link" href="/api/noor/auth/github/start" target="_blank" rel="noopener">所有者登录 ↗</a>':'';
  return `<section class="ad-card ad-records"><header><h3>最近交付</h3></header>
  ${message ? `<div class="ad-feedback">${empty(message)}${login}</div>` : ''}${rows.length ? list(rows.slice(0,8)) : ''}
  ${rows.length > 8 ? `<details class="ad-more"><summary>更早记录 <b>${rows.length-8}</b></summary>${list(rows.slice(8))}</details>` : ''}</section>`;
}
function taskButtons(job, data, options) {
  if (options.scope !== 'personal' || options.canWrite === false || options.error || options.loading || !['manual','self_report'].includes(job.provenance)) return '';
  const active = data.projects.find(project => project.id === job.projectId)?.lifecycle === 'active';
  if (!active) return '';
  const state = agentJobState(data,job), actions = [['agent-link','原任务链接']];
  if (job.provenance === 'manual' && !['review','approved'].includes(state.key)) {
    actions.push(['agent-update','更新记录'], ['agent-attach','关联资料'], ['agent-upload','上传资料']);
    if (['blocked','returned','outdated'].includes(state.key)) actions.push(['agent-retry','登记重试']);
    if (state.key !== 'blocked') actions.push(['agent-deliver','提交审核']);
  }
  return actions.map(([action,label]) => `<button data-job="${escape(job.id)}" type="button" data-action="${action}">${label}</button>`).join('');
}
function projectTasks(data, jobs, identity, query, options, result, participation) {
  const projectMap = new Map((data.projects || []).map(project => [project.id,project]));
  const roundsByJob=new Map(participation.rounds.flatMap(round=>round.assignments.map(({jobId})=>[jobId,round])));
  const items = jobs.map(job => {
    const project = projectMap.get(job.projectId);
    if (!project) return '';
    const versions = (job.deliveries || []).slice().reverse().map(item => {
      const file = data.files?.find(entry => entry.id === item.fileId);
      const version = file?.versions.find(entry => entry.id === item.versionId);
      const review = data.approvals?.find(entry => entry.id === item.approvalId);
      return version ? `<li>${link(route('artifacts',{selected:file.id,version:version.id}),file.name + ' · ' + version.label)}${review ? link(route('approvals',{selected:review.id,status:review.status==='pending'?'pending':'done'}),({pending:'待审批',confirmed:'已确认',returned:'已退回',superseded:'历史审批'})[review.status] || '审批') : ''}</li>` : '';
    }).join('');
    const materials = (job.inputs || []).map(input => {
      const material = data.workspace?.materials?.find(entry => entry.id === input.materialId);
      const version = material?.versions.find(entry => entry.id === input.versionId);
      return version ? `<li>${link(route('library',{selected:material.id,version:version.id}),material.name + ' · ' + version.label)}</li>` : '';
    }).join('');
    const actions = taskButtons(job,data,options),round=roundsByJob.get(job.id);
    const title=round?project.name+' · '+roundName(round.number):job.title;
    const handoff=round?{jobId:'round:'+round.number}:/^ct_(?:job|upload)_/.test(job.id)?{jobId:job.id}:{};
    return `<details class="ad-job" data-agent-job="${escape(job.id)}"${query.get('selected') === job.id ? ' open' : ''}>
      <summary><span><strong>${escape(title)}</strong>${round?'':`<small>${escape(project.name)}</small>`}</span><i aria-hidden="true"></i></summary>
      <div class="ad-job-links">${link('#/projects/'+encodeURIComponent(project.id),'所属项目')}${projectHandoffLink(data,project.id,handoff)}${job.taskUrl && /^https:\/\//.test(job.taskUrl) ? `<a href="${escape(job.taskUrl)}" target="_blank" rel="noopener">原任务 ↗</a>` : ''}${actions}</div>
      ${versions || materials ? `<ul class="ad-versions">${versions}${materials}</ul>` : ''}</details>`;
  }).join('');
  const hermesTasks = identity.id === 'HERMES' && options.scope === 'local' ? (result.reports || []).map(report => {
    const task = data.tasks?.find(row => row.id === report.taskId);
    const project = task && projectMap.get(task.projectId);
    if (report.source !== 'local-hermes' || !project || (query.get('project') && query.get('project') !== project.id)) return '';
    return `<div class="ad-local-task" data-agent-job="${escape(task.id)}">${localTaskLink(task, task.title)}<div>${link('#/projects/'+encodeURIComponent(project.id),project.name)}<span>${escape(reportStates[report.status])}</span></div></div>`;
  }).join('') : '';
  const dispatched=identity.id==='GROK'?participation.rounds.filter(({project})=>!query.get('project')||query.get('project')===project.id)
    .map(({project,number,assignments})=>`<details class="ad-job">
     <summary><span><strong>${escape(project.name+' · '+roundName(number))}</strong><small>${escape(assignments.map(entry=>agentName(entry.agent)).join(' · '))}</small></span><i aria-hidden="true"></i></summary>
     <div class="ad-job-links">${link('#/projects/'+encodeURIComponent(project.id)+'?round='+number,'查看轮次')}${projectHandoffLink(data,project.id,{jobId:'round:'+number})}</div>
    </details>`).join(''):'';
  const entries=dispatched+items+hermesTasks;
  return entries?`<section class="ad-card ad-projects"><header><h3>${identity.id==='GROK'?'派单记录':'项目任务'}</h3></header>${entries}</section>`:'';
}
export function agentDetailMarkup(data, query, options = {}) {
  const identity = agentDetailIdentity(query.get('agent') || data.agentWork?.jobs?.find(job => job.id === query.get('selected'))?.agent);
  if (!identity) return '';
  const result = options.activity || {state:identity.upload ? 'loading' : 'unsupported'};
  const seat=GALLERY_SEATS.find(role=>role.id===identity.id);
  const active=!seat.standby;
  const participation=agentParticipation(data,identity.id);
  const jobs = (data.agentWork?.jobs || []).filter(job => agentDetailIdentity(job.agent)?.id === identity.id && job.provenance !== 'synthetic' && (!query.get('project') || job.projectId === query.get('project')))
    .sort((a,b) => (Date.parse(b.updatedAt)||0) - (Date.parse(a.updatedAt)||0));
  const busy = result.state === 'loading' || options.loading === true;
  const showHistory=active||options.scope==='local'&&identity.id==='HERMES';
  const records=showHistory?recentRecords(identity,result,data,jobs,options,active):'';
  const tasks=showHistory?projectTasks(data,jobs,identity,query,options,result,participation):'';
  return `<article class="ad-page" data-agent-detail="${escape(identity.id)}" data-read-state="${escape(result.state)}">${controls(identity)}
    ${identityCard(seat,participation,busy,options.hasLoaded!==false)}
    ${progressBoard(seat,participation,data,query,options)}
    ${records||tasks?`<div class="ad-columns${records&&tasks?'':' ad-columns-single'}">${records}${tasks?`<div class="ad-aside">${tasks}</div>`:''}</div>`:''}</article>`;
}
