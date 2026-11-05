import {AGENT_DIRECTORY_ROLES,roleOnlySummary,reservedAgentSummary} from './agent-roles.js';

export function renderAgentEntry(d,{e,url,agentEntryRecords,latestEntryRecord,renderEntrySummary}){
 const records=agentEntryRecords(d),entries=['CODEX','KIMI','HERMES','GENSPARK','GEMINI','DEEPSEEK'].map(id=>AGENT_DIRECTORY_ROLES.find(entry=>entry.id===id));
 const card=({id,name,role,scene,image,roleOnly,reserved,side})=>{
  const record=latestEntryRecord(records,id),href=e(url('agents',{agent:id}));
  return `<article class="panel agent-entry-card night-agent-entry reference-agent-card${side?' reference-agent-side':''}" data-agent-entry="${e(id)}" ${roleOnly?'data-role-only="true"':''} ${reserved?'data-agent-reserved="true"':''} ${side?`data-agent-side="${side}"`:''} data-base-record="${e(JSON.stringify(record||null))}">
   <span class="night-agent-image" aria-hidden="true"><img src="${e(image||`assets/motion/${scene}.jpg`)}" alt="" width="640" height="360" loading="lazy" decoding="async"></span>
   <div class="night-agent-copy"><h3>${id==='GENSPARK'?`<span class="reference-agent-name">${e(name)}</span>`:`<a class="reference-agent-primary" href="${href}" aria-label="查看 ${e(name)} · ${e(role)}">${e(name)}</a>`}</h3><span class="night-agent-role">${e(role)}</span><span class="agent-entry-summary">${reserved?reservedAgentSummary():roleOnly?roleOnlySummary():renderEntrySummary(record)}</span><span class="agent-entry-action" aria-hidden="true">${reserved?'预留详情':roleOnly?'查看角色':'查看任务与产物'}</span></div>
  </article>`;
 };
 return `<section class="reference-agent-picker" aria-label="选择智能体">
 <div class="agent-entry-grid night-agent-entries reference-agent-fan" data-reference-agent-fan>${entries.map(card).join('')}</div>
 <nav class="reference-agent-shortcuts" aria-label="个人文字任务入口"><button type="button" data-noor-connect>打开个人文字任务</button></nav>
 </section>`;
}
