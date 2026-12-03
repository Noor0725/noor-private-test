import {ACTIVE_AGENT_ROLES, standbyAgentMarkup} from './agent-roles.js';
import {agentParticipation, agentParticipationLabel} from './agent-participation.js';

export function renderAgentEntry(data,{e,url}){
 return `<section aria-labelledby="agent-active-title">
  <h3 class="agent-active-title" id="agent-active-title">现役主力</h3>
  <div class="agent-entry-grid">${ACTIVE_AGENT_ROLES.map(({id,name,role})=>`<a class="panel agent-entry-card" data-agent-entry="${id}" href="${e(url('agents',{agent:id}))}">
   <span class="agent-entry-mark" aria-hidden="true">${e(name[0])}</span><h3>${e(name)}</h3><span class="agent-desc">${e(role)}</span><small>${e(agentParticipationLabel(id,agentParticipation(data,id)))}</small>
  </a>`).join('')}</div>
  ${standbyAgentMarkup(e,url)}
 </section>`;
}
