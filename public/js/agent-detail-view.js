import {agentDetailIdentity} from './agent-detail-data.js';
import {TARGET_AGENTS} from './manager-desk.js';
import {projectHandoffLink} from './project-handoff.js';
import {agentJobState} from './agent-work.js';

const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
})[c]);
const route = (page, params) => '#/' + page + '?' + new URLSearchParams(params);
const websites = {GROK:'https://grok.com/',LOVABLE:'https://lovable.dev/',GEMINI:'https://gemini.google.com/',DEEPSEEK:'https://chat.deepseek.com/'};
const targets = {handoff:'文字交接', artifact:'项目产物', library:'资料库', status:'状态上报'};
const outcomes = {saved:'已保存', duplicate:'重复提交', error:'失败', rejected:'已拒绝', unauthorized:'鉴权失败'};
const tones = {saved:'green', duplicate:'amber', error:'red', rejected:'red', unauthorized:'red'};
const stateLabels = {loading:'读取中', unauthorized:'需要所有者登录', error:'读取失败', local:'云端未读取'};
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
function connection(identity, result) {
  if (!identity.upload) {
    const localHermes = identity.id === 'HERMES' && result.reports?.some(report => report.source === 'local-hermes');
    return {label:localHermes ? '本机已接入' : '未接入', channel:'未开通', tone:localHermes ? 'green' : 'dim'};
  }
  if (result.channel) {
    const configured = result.channel.configured, saved = Boolean(result.latestSuccess || result.stats?.uploads > 0);
    return {label:configured ? '已接入' : saved ? '已有历史提交' : '未接入',channel:configured ? '已启用' : '尚未配置',
      tone:configured || saved ? 'green' : 'dim'};
  }
  if (result.state === 'unconfigured') return {label:'未接入', channel:'尚未配置', tone:'dim'};
  return {label:stateLabels[result.state] || '状态未知', channel:stateLabels[result.state] || '待校验', tone:'dim'};
}
function controls(id) {
  const seats = TARGET_AGENTS.map(name => agentDetailIdentity(name)).filter(Boolean);
  return `<nav class="ad-nav" aria-label="智能体导航"><a class="ad-back" href="#/agents"><span aria-hidden="true">←</span> 返回智能体</a>
    <div class="ad-seats" aria-label="切换智能体">${seats.map(s => `<a href="${route('agents',{agent:s.id})}" data-agent-switch="${escape(s.id)}"${id === s.id ? ' aria-current="page"' : ''}>${escape(s.name)}</a>`).join('')}</div></nav>`;
}
function identityCard(identity, result, access, local, busy) {
  const stats = result.stats;
  const latest = result.latestSuccess?.at;
  const shared = result.scope === 'workspace';
  const breakdown = shared
    ? `<div><dt>文字交接</dt><dd>${number(stats?.handoffs)}</dd></div>`
    : `<div><dt>成功 / 失败</dt><dd><b class="${stats?.success ? 'ad-success' : ''}">${number(stats?.success)}</b><em>/</em><b class="${stats?.failed ? 'ad-failure' : ''}">${number(stats?.failed)}</b></dd></div>`;
  const source = local ? '本机工作区' : identity.upload ? '云端上传活动' : identity.id === 'HERMES' ? '共享工作区 · 来源状态' : '共享工作区';
  return `<section class="ad-card ad-identity" aria-labelledby="detail-page-title">
    <div class="ad-person"><h2 id="detail-page-title" tabindex="-1">${escape(identity.name)}</h2><p class="ad-role">${escape(identity.role)}</p>${status(access.label, access.tone)}</div>
    <div class="ad-read"><span>${source}</span><button type="button" data-action="agent-detail-refresh" data-agent="${escape(identity.id)}"${busy ? ' disabled aria-busy="true"' : ''}><span aria-hidden="true">↻</span> 刷新</button></div>
    <dl class="ad-metrics"><div><dt>${shared ? '共享提交' : '累计上传'}</dt><dd>${number(stats?.uploads)}</dd></div>
    ${breakdown}
    <div><dt>最近上传时间</dt><dd class="ad-date">${timestamp(latest)}</dd></div></dl></section>`;
}
function recordDestination(row) {
  const refs = row.workspace;
  if (row.outcome === 'saved' && refs?.target === row.target) {
    if (row.target === 'handoff' && refs.jobId) {
      const q = new URLSearchParams();
      if (refs.projectId) q.set('projectId', refs.projectId);
      q.set('jobId', refs.jobId);
      return '/connect/?' + q;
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
function recentRecords(identity, result, data, jobs, options, access) {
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
      tone:item.status === 'returned' ? 'red' : item.status === 'confirmed' ? 'green' : 'amber',href:'/connect/?' + new URLSearchParams({jobId:item.id})});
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
  if ((identity.upload || identity.id === 'HERMES') && (result.state === 'unauthorized' || result.reportState === 'unauthorized')) message = '登录后查看' + (identity.upload ? '上传记录' : '来源状态');
  else if (result.state === 'error' || result.reportState === 'error' || options.error) message = '记录读取失败';
  else if (result.state === 'loading' || options.hasLoaded === false) message = '正在读取记录';
  else if (!rows.length) message = options.scope === 'local' ? '本机暂无交付记录' : access.channel === '已启用' ? '已接入，暂无提交' : '上传通道尚未开通';
  const login = result.state === 'unauthorized' || result.reportState === 'unauthorized' ? '<a class="ad-link" href="/api/noor/auth/github/start" target="_blank" rel="noopener">所有者登录 ↗</a>' : '';
  return `<section class="ad-card ad-records"><header><h3>最近上传与交付</h3></header>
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
function projectTasks(data, jobs, identity, query, options, result) {
  const projectMap = new Map((data.projects || []).map(project => [project.id,project]));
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
    const actions = taskButtons(job,data,options);
    return `<details class="ad-job" data-agent-job="${escape(job.id)}"${query.get('selected') === job.id ? ' open' : ''}>
      <summary><span><strong>${escape(job.title)}</strong><small>${escape(project.name)}</small></span><i aria-hidden="true"></i></summary>
      <div class="ad-job-links">${link('#/projects/'+encodeURIComponent(project.id),'所属项目')}${projectHandoffLink(data,project.id,/^ct_(?:job|upload)_/.test(job.id)?{jobId:job.id}:{})}${job.taskUrl && /^https:\/\//.test(job.taskUrl) ? `<a href="${escape(job.taskUrl)}" target="_blank" rel="noopener">原任务 ↗</a>` : ''}${actions}</div>
      ${versions || materials ? `<ul class="ad-versions">${versions}${materials}</ul>` : ''}</details>`;
  }).join('');
  const hermesTasks = identity.id === 'HERMES' && options.scope === 'local' ? (result.reports || []).map(report => {
    const task = data.tasks?.find(row => row.id === report.taskId);
    const project = task && projectMap.get(task.projectId);
    if (report.source !== 'local-hermes' || !project || (query.get('project') && query.get('project') !== project.id)) return '';
    return `<div class="ad-local-task" data-agent-job="${escape(task.id)}">${localTaskLink(task, task.title)}<div>${link('#/projects/'+encodeURIComponent(project.id),project.name)}<span>${escape(reportStates[report.status])}</span></div></div>`;
  }).join('') : '';
  const register = ['CODEX','HERMES'].includes(identity.id) && options.scope === 'personal' && options.canWrite === true && !options.error && !options.loading && data.projects?.some(p=>p.lifecycle==='active')
    ? '<button type="button" class="ad-link" data-action="agent-register">登记任务</button>' : '';
  const handoff = identity.id === 'HERMES' ? options.scope === 'local' ? '<button type="button" class="ad-link" data-noor-connect>文字交接 ↗</button>' : link('/connect/','文字交接 ↗') : '';
  return `<section class="ad-card ad-projects"><header><h3>关联项目任务</h3><div class="ad-tools">${register}${handoff}</div></header>${(items + hermesTasks) || empty(options.error ? '项目记录读取失败' : options.hasLoaded === false ? '正在读取项目任务' : '暂无关联项目任务')}</section>`;
}
function channelCard(identity, result, access) {
  const api = '/api/noor/agent-upload/v1/' + identity.slug + '/';
  const latest = (result.reports || []).slice().sort((a,b) => (Date.parse(b.receivedAt)||0)-(Date.parse(a.receivedAt)||0))[0];
  const endpoints = identity.upload ? `<div class="ad-channel-path"><dt>上传路径</dt><dd><code>POST ${escape(api)}handoff</code><details class="ad-endpoints"><summary>全部接口</summary><ul>${Object.entries(targets).map(([suffix,label]) => `<li>${label}<code>POST ${escape(api + suffix)}</code></li>`).join('')}</ul><p>独立 Bearer Token</p></details></dd></div>` : '';
  const sourceLabels = {ok:'已读取',empty:'暂无上报',unconfigured:'未启用',unauthorized:'需要登录',error:'读取失败'};
  const source = identity.id === 'HERMES' ? `<div><dt>${result.state === 'local' ? '本机执行来源' : '状态上报来源'}</dt><dd>${escape(sourceLabels[result.reportState] || '读取中')}</dd></div>` : '';
  const external = websites[identity.id] ? `<a class="ad-link" href="${websites[identity.id]}" target="_blank" rel="noopener noreferrer">打开官网 ↗</a>` : '';
  const checked = result.channel?.verifiedAt ? timestamp(result.channel.verifiedAt) : '—';
  return `<section class="ad-card ad-channel"><header><h3>接入通道</h3>${status(identity.upload ? access.channel : '上传未开通',access.channel === '已启用' ? 'green' : 'dim')}</header><dl>${endpoints}
    <div><dt>最近校验</dt><dd>${checked}</dd></div>${source}
    ${latest ? `<div><dt>${latest.source === 'local-hermes' ? '本机执行' : '来源上报'}</dt><dd>${escape(reportStates[latest.status] || '已记录')} · ${timestamp(latest.receivedAt)}</dd></div>` : ''}</dl>${external}</section>`;

}
export function agentDetailMarkup(data, query, options = {}) {
  const identity = agentDetailIdentity(query.get('agent') || data.agentWork?.jobs?.find(job => job.id === query.get('selected'))?.agent);
  if (!identity) return '';
  const result = options.activity || {state:identity.upload ? 'loading' : 'unsupported'};
  const access = connection(identity,result);
  const jobs = (data.agentWork?.jobs || []).filter(job => agentDetailIdentity(job.agent)?.id === identity.id && job.provenance !== 'synthetic' && (!query.get('project') || job.projectId === query.get('project')))
    .sort((a,b) => (Date.parse(b.updatedAt)||0) - (Date.parse(a.updatedAt)||0));
  const busy = result.state === 'loading' || options.loading === true;
  return `<article class="ad-page" data-agent-detail="${escape(identity.id)}" data-read-state="${escape(result.state)}">${controls(identity.id)}
    ${identityCard(identity,result,access,options.scope==='local',busy)}
    <div class="ad-columns">${recentRecords(identity,result,data,jobs,options,access)}<div class="ad-aside">${projectTasks(data,jobs,identity,query,options,result)}${channelCard(identity,result,access)}</div></div></article>`;
}
