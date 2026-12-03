import {isAgentEventId} from './agent-activity-client.js';

export const isFileDetailRoute=route=>Boolean(route?.path[0]==='artifacts'&&route.q.get('selected'));

export function fileDetailHref(id,version,scope,project){
 const q=new URLSearchParams({selected:id});
 if(version)q.set('version',version);
 if(scope==='library')q.set('scope',scope);
 if(project)q.set('project',project);
 return '#/artifacts?'+q;
}

export function captureFileOrigin(doc,origin,trigger){
 const container=trigger?.closest?.('.dynamic-chapter');
 const section=container?.dataset.chapter?container:null;
 const chapter=section?.dataset.chapter||origin.path[0];
 const path=chapter===origin.path[0]?origin.path:[chapter];
 const q=chapter===origin.path[0]?new URLSearchParams(origin.q):new URLSearchParams(decodeURIComponent(section.dataset.context||'').split('?')[1]);
 const dialog=trigger?.closest?.('#workflow-case-dialog[open]');
 const reader=trigger?.closest?.('#detail-page')?.id==='detail-page';
 let disclosureRoot,anchor,audit;
 if(chapter==='activity'&&section){
  const dossier=section.querySelector('.audit-dossier[data-event-id]');
  if(dossier){
   const eventId=dossier.dataset.eventId;
   q.set('selected',eventId);
   if(isAgentEventId(eventId))q.set('agentEvent','1');else q.delete('agentEvent');
   anchor='.audit-dossier';
   const rail=section.querySelector('.timeline-carousel');
   const selection=rail?.querySelector?.('.timeline-slide.is-selected');
   const limit=rail?.scrollWidth-rail?.clientWidth;
   if(limit>0&&selection?.dataset.eventId===eventId){
    const last=selection.parentElement.children.length-1;
    audit={eventId,offset:rail.scrollLeft/limit*last-Number(selection.dataset.index)};
   }
  }
 }else if(chapter==='artifacts'&&section){
  disclosureRoot=trigger.closest('[data-delivery-selected]');
  if(disclosureRoot){
   const toggle=disclosureRoot.querySelector('.delivery-project-toggle');
   const project=new URLSearchParams(toggle?.dataset.noorRoute?.split('?')[1]).get('project');
   if(project)q.set('project',project);
   q.delete('collapsed');anchor='[data-delivery-selected]';
  }
 }else disclosureRoot=dialog?.id==='workflow-case-dialog'?dialog:reader?doc.getElementById('detail-page'):null;
 const caseScroll=dialog?.querySelector?.('.workflow-case-scroll')?.scrollTop;
 const disclosures=disclosureRoot?[...disclosureRoot.querySelectorAll('details')].map(item=>item.open):undefined;
 const anchorNode=section&&(anchor?section.querySelector(anchor):section);
 return {href:'#/'+path.map(encodeURIComponent).join('/')+(q.size?'?'+q:''),chapter,
  ...(anchorNode?{anchor:anchor||null,top:anchorNode.getBoundingClientRect().top}:{}),...(audit?{audit}:{}),
  ...(reader?{reader:true}:{}),...(caseScroll!==undefined?{caseScroll}:{}),...(disclosures?.length?{disclosures}:{})};
}

export function restoreFileDisclosures(root,origin){
 if(!origin?.disclosures||!root)return;
 [...root.querySelectorAll('details')].forEach((item,index)=>{
  if(index<origin.disclosures.length)item.open=origin.disclosures[index];
 });
}
