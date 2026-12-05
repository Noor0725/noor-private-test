import {GALLERY_SEATS, agentPortrait} from './agent-roles.js';

export function renderAgentEntry(_data,{e,url}){
 const cards=GALLERY_SEATS.map((seat,index)=>{
  const {id,name,role,standby}=seat;
  return `<article class="night-agent-entry reference-agent-card" data-agent-entry="${id}" data-spotlight="${standby?'standby':'active'}">
   <span class="night-agent-image"><img src="${e(agentPortrait(seat))}" alt="" width="640" height="420" loading="lazy" decoding="async"></span>
   <div class="night-agent-copy"><h3><span class="agent-seat-number" aria-hidden="true">${String(index+1).padStart(2,'0')}</span><a class="reference-agent-primary" href="${e(url('agents',{agent:id}))}" aria-label="查看 ${e(name)} · ${e(role)}">${e(name)}</a></h3></div>
  </article>`;
 });
 return `<div class="reference-agent-picker"><div class="reference-agent-fan" data-reference-agent-fan data-agent-cards>${cards.join('')}</div></div>`;
}
