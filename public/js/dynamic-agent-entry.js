import {CURRENT_AGENT_ROLES,roleOnlySummary} from './agent-roles.js';

export function renderAgentEntry(d,{e,url,agentEntryRecords,latestEntryRecord,renderEntrySummary}){
 const records=agentEntryRecords(d),entries=CURRENT_AGENT_ROLES;
 return `<section class="reference-agent-picker" aria-label="选择智能体">
 <div class="agent-entry-grid night-agent-entries reference-agent-fan" data-reference-agent-fan>${entries.map(({id,name,role,scene,roleOnly},index)=>{
  const record=latestEntryRecord(records,id),href=e(url('agents',{agent:id}));
  return `<article class="panel agent-entry-card night-agent-entry reference-agent-card" data-agent-entry="${e(id)}" ${roleOnly?'data-role-only="true"':''} data-base-record="${e(JSON.stringify(record||null))}">
   <span class="night-agent-number" aria-hidden="true">${String(index+1).padStart(2,'0')}</span>
   <span class="night-agent-image" aria-hidden="true"><img src="assets/motion/${scene}.jpg" alt="" width="640" height="360" loading="lazy" decoding="async"></span>
   <div class="night-agent-copy"><h3><a class="reference-agent-primary" href="${href}" aria-label="查看 ${e(name)} · ${e(role)}">${name}</a></h3><span class="night-agent-role">${role}</span><span class="agent-entry-summary">${roleOnly?roleOnlySummary():renderEntrySummary(record)}</span><a class="agent-entry-action" href="${href}">${roleOnly?'查看角色':'查看任务与产物'} <span aria-hidden="true">→</span></a></div>
  </article>`;
 }).join('')}</div>
 <nav class="reference-agent-shortcuts" aria-label="智能体快捷入口">${entries.map(({id,name})=>`<a href="${e(url('agents',{agent:id}))}">${e(name)} <span aria-hidden="true">↗</span></a>`).join('')}</nav>
 </section>
 <p class="subtle night-agent-source-note"><a href="${e(url('agents',{agent:'GROK BOT'}))}">GROK BOT · 历史记录</a></p><p class="subtle night-agent-source-note" data-entry-status role="status">正在读取 HERMES / CODEX 来源状态；先显示已读取的记录。</p><p class="subtle night-agent-source-note">HERMES / CODEX 的最近记录不代表实时在线；点开查看任务、进展与产物。</p>`;
}
