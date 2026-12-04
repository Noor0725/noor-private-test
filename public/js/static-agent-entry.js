import {GALLERY_SEATS,agentPortrait} from './agent-roles.js';
import {agentParticipation,agentParticipationLabel} from './agent-participation.js';

export function renderAgentEntry(data,{e,url}){
 return `<div class="agent-static-gallery">${GALLERY_SEATS.map((seat,index)=>{
  const label=seat.standby?seat.role+' · 候场':agentParticipationLabel(seat.id,agentParticipation(data,seat.id));
  return `<a data-agent-entry="${seat.id}" data-spotlight="${seat.standby?'standby':'active'}" href="${e(url('agents',{agent:seat.id}))}">
   <img src="${e(agentPortrait(seat))}" alt="" width="640" height="420" loading="lazy"><h3>${String(index+1).padStart(2,'0')} ${e(seat.name)}</h3><small>${e(label)}</small></a>`;
 }).join('')}</div>`;
}
