import {ACTIVE_AGENT_ROLES, standbyAgentMarkup} from './agent-roles.js';
import {agentParticipation, agentParticipationLabel} from './agent-participation.js';

export function renderAgentEntry(data,{e,url}){
 const card=({id,name,role,scene,image})=>{
  const participation=agentParticipation(data,id);
  const href=e(url('agents',{agent:id}));
  return `<article class="agent-glow-card panel agent-entry-card night-agent-entry reference-agent-card" data-linked="${Boolean(participation.projects)}" data-agent-entry="${id}">
   <span class="night-agent-image" aria-hidden="true"><img src="${e(image||`assets/motion/${scene}.jpg`)}" alt="" width="640" height="360" loading="lazy" decoding="async"></span>
   <div class="agent-signal"><span class="agent-link-state">${e(agentParticipationLabel(id,participation))}</span></div>
   <div class="night-agent-copy"><h3><a class="reference-agent-primary" href="${href}" aria-label="查看 ${e(name)} · ${e(role)}">${e(name)}</a></h3><span class="night-agent-role">${e(role)}</span></div>
  </article>`;
 };
 return `<section class="reference-agent-picker" aria-labelledby="agent-active-title">
  <h3 class="agent-active-title" id="agent-active-title">现役主力</h3>
  <div class="agent-entry-grid night-agent-entries reference-agent-fan" data-reference-agent-fan data-agent-cards>${ACTIVE_AGENT_ROLES.map(card).join('')}</div>
  ${standbyAgentMarkup(e,url)}
 </section>`;
}
