import {agentAccess,agentSignalMarkup} from './manager-desk.js';
import {AGENT_DIRECTORY_ROLES} from './agent-roles.js';

export function renderAgentEntry(d,{e,url,agentEntryRecords,latestEntryRecord,renderEntrySummary}){
 const access=new Map(agentAccess(d,d.uploadActivity).map(({name,last})=>[name,last]));
 const records=agentEntryRecords(d),entries=['CODEX','CLAUDE-CODE','HERMES','ANTIGRAVITY','GEMINI','DEEPSEEK','GROK','LOVABLE'].map(id=>AGENT_DIRECTORY_ROLES.find(entry=>entry.id===id));
 const card=({id,name,role,scene,image,roleOnly,reserved,side})=>{
  const record=latestEntryRecord(records,id),href=e(url('agents',{agent:id}));
  const last=access.get(name);
  return `<article class="agent-glow-card panel agent-entry-card night-agent-entry reference-agent-card${side?' reference-agent-side':''}" data-linked="${Boolean(last)}" data-agent-entry="${e(id)}" ${roleOnly?'data-role-only="true"':''} ${reserved?'data-agent-reserved="true"':''} ${side?`data-agent-side="${side}"`:''} data-base-record="${e(JSON.stringify(record||null))}">
   <span class="night-agent-image" aria-hidden="true"><img src="${e(image||`assets/motion/${scene}.jpg`)}" alt="" width="640" height="360" loading="lazy" decoding="async"></span>
   ${agentSignalMarkup(last,d.uploadActivity?.state)}
   <div class="night-agent-copy"><h3><a class="reference-agent-primary" href="${href}" aria-label="查看 ${e(name)} · ${e(role)}">${e(name)}</a></h3><span class="night-agent-role">${e(role)}</span><span class="agent-entry-summary">${record?renderEntrySummary(record):''}</span><span class="agent-entry-action" aria-hidden="true">查看工作区</span></div>
  </article>`;
 };
 return `<section class="reference-agent-picker" aria-label="选择智能体">
 <div class="agent-entry-grid night-agent-entries reference-agent-fan" data-reference-agent-fan data-agent-cards>${entries.map(card).join('')}</div>
 
 </section>`;
}
