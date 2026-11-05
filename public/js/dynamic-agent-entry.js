import {AGENT_DIRECTORY_ROLES,roleOnlySummary,reservedAgentSummary} from './agent-roles.js';

export function renderAgentEntry(d,{e,url,agentEntryRecords,latestEntryRecord,renderEntrySummary}){
 const records=agentEntryRecords(d),entries=AGENT_DIRECTORY_ROLES;
 const card=({id,name,role,scene,image,roleOnly,reserved,side})=>{
  const record=latestEntryRecord(records,id),href=e(url('agents',{agent:id}));
  return `<article class="panel agent-entry-card night-agent-entry reference-agent-card${side?' reference-agent-side':''}" data-agent-entry="${e(id)}" ${roleOnly?'data-role-only="true"':''} ${reserved?'data-agent-reserved="true"':''} ${side?`data-agent-side="${side}"`:''} data-base-record="${e(JSON.stringify(record||null))}">
   <span class="night-agent-number" aria-hidden="true">${String(entries.findIndex(entry=>entry.id===id)+1).padStart(2,'0')}</span>
   <span class="night-agent-image" aria-hidden="true"><img src="${e(image||`assets/motion/${scene}.jpg`)}" alt="" width="640" height="360" loading="lazy" decoding="async"></span>
   <div class="night-agent-copy"><h3><a class="reference-agent-primary" href="${href}" aria-label="查看 ${e(name)} · ${e(role)}">${e(name)}</a></h3><span class="night-agent-role">${e(role)}</span><span class="agent-entry-summary">${reserved?reservedAgentSummary():roleOnly?roleOnlySummary():renderEntrySummary(record)}</span><span class="agent-entry-action" aria-hidden="true">${reserved?'预留详情':roleOnly?'查看角色':'查看任务与产物'}</span></div>
  </article>`;
 };
 return `<section class="reference-agent-picker" aria-label="选择智能体">
 <div class="agent-entry-grid night-agent-entries reference-agent-fan" data-reference-agent-fan>${entries.filter(entry=>!entry.side).map(card).join('')}</div>
 ${entries.filter(entry=>entry.side).map(card).join('')}
 <nav class="reference-agent-shortcuts" aria-label="个人文字任务入口"><button type="button" data-noor-connect>打开个人文字任务</button></nav>
 </section>
 <p class="subtle night-agent-source-note"><a href="${e(url('agents',{agent:'GROK BOT'}))}">GROK BOT · 历史记录</a></p><p class="subtle night-agent-source-note" data-entry-status role="status">正在读取 HERMES / CODEX 来源状态；先显示已读取的记录。</p><p class="subtle night-agent-source-note">HERMES / CODEX 的最近记录不代表实时在线；点开查看任务、进展与产物。</p>`;
}
