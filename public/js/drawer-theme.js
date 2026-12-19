export const DRAWER_THEMES=Object.freeze({
 projects:['rgba(12,14,18,.78)','#EAB308'],approvals:['rgba(12,14,18,.78)','#38BDF8'],
 artifacts:['rgba(12,14,18,.78)','#E879F9'],workflows:['rgba(12,14,18,.78)','#F59E0B'],
 library:['rgba(12,14,18,.78)','#FB7185'],agents:['rgba(12,14,18,.78)','#EF4444']
});
export function applyDrawerTheme(dialog,trigger,fallback='projects',inherit=false){
 const theme=trigger?.closest?.('.dynamic-chapter')?.dataset.chapter||
  (trigger?.closest?.('#detail-dialog')?dialog.dataset.theme:null)||fallback;
 const [bg,accent]=DRAWER_THEMES[theme]||DRAWER_THEMES.projects;
 dialog.dataset.theme=theme;
 dialog.style.setProperty('--drawer-bg',bg);dialog.style.setProperty('--drawer-accent',accent);
 dialog.style.setProperty('--drawer-border','rgba(255,255,255,.14)');
 dialog.style.setProperty('--drawer-glow',`color-mix(in srgb, ${accent} 10%, transparent)`);
 delete dialog.dataset.chapterTheme;
 dialog.style.removeProperty('--local-ground');dialog.style.removeProperty('--local-accent');
 const source=(dialog.dataset.workspaceScope==='local'||inherit)?dialog.ownerDocument.querySelector('#chapter-'+theme):null;
 if(source){
  const computed=dialog.ownerDocument.defaultView.getComputedStyle(source);
  const ground=computed.getPropertyValue('--xdr-ground').trim(),lit=computed.getPropertyValue('--xdr-lit').trim();
  if(ground){dialog.style.setProperty('--drawer-bg',ground);dialog.style.setProperty('--local-ground',ground);}
  if(lit){dialog.style.setProperty('--drawer-accent',lit);dialog.style.setProperty('--local-accent',lit);}
  dialog.dataset.chapterTheme=theme;
 }
}

// Native dialogs live outside the active chapter. Borrow its resolved palette,
// including the colour sampled from a project's photograph.
const surfaceTokens={
 control:['cc-surface','cc-text','cc-muted','cc-accent','cc-line','cc-line-hover','cc-inset','cc-card'],
 round:['round-surface','round-ink','round-muted','round-accent','round-border','chip-line','round-inset','round-ground'],
 library:['business-surface','business-text','business-muted','business-accent','business-line','business-edge','business-inner','business-ground'],
};
const drawerTokens=['surface','text','muted','accent','line','border','inset','ground'];
export function inheritWorkspaceSurface(target,trigger,route){
 const doc=target.ownerDocument;
 if(trigger?.closest?.('#detail-dialog')===target&&target.dataset.surface)return;
 const round=trigger?.closest?.('.round-project')||(['projects','workflows'].includes(route)&&doc.querySelector('#workflow-case-dialog[open] .round-project,#detail-page .round-project'));
 const reader=trigger?.closest?.('.night-material,.library-loop')||(route==='library'&&doc.querySelector('#detail-page .night-material'));
 const atlas=trigger?.closest?.('#chapter-library')||(route==='library'&&doc.querySelector('#chapter-library'));
 const control=trigger?.closest?.('#control-screen')||doc.querySelector('#control-screen:not([hidden])');
 const kind=round?'round':reader||atlas?'library':control?'control':'';
 const source=round||reader||atlas||control;
 if(!kind||!source){delete target.dataset.surface;return;}
 const style=node=>doc.defaultView.getComputedStyle(node);
 const palette=style(source);
 const panel=style(source.querySelector('.round-overview,.cc-panel,.archive-shelf')||source);
 const button=style(source.querySelector('.round-toolbar-actions button,.cc-actions .cc-primary,.night-source-actions button,.archive-actions button')||source);
 const value=(name)=>palette.getPropertyValue('--'+name).trim();
 const mapToken=(key,v)=>target.style.setProperty('--workspace-'+key,v);
 const fallback=[panel.backgroundColor,panel.color,value('muted'),value('accent'),panel.borderTopColor,button.borderTopColor,button.backgroundColor,value('xdr-ground')];
 surfaceTokens[kind].forEach((name,i)=>mapToken(drawerTokens[i],value(name)||fallback[i]));
 mapToken('blur',panel.backdropFilter||panel.webkitBackdropFilter||'none');
 mapToken('fill',panel.backgroundImage);
 mapToken('radius',button.borderTopLeftRadius);
 mapToken('button',value(kind==='control'?'cc-surface':kind==='round'?'round-inset':'business-inner')||button.backgroundColor);
 mapToken('button-height',button.minHeight);
 mapToken('button-spacing',button.padding);
 mapToken('button-size',button.fontSize);
 mapToken('button-weight',button.fontWeight);
 mapToken('button-leading',button.lineHeight);
 mapToken('label-size',style(source.querySelector('.cc-row-title,.cc-source button,.round-overview dt,.meta-grid dt')||source).fontSize);
 target.dataset.surface=kind;
 if(target.id==='detail-dialog')target.style.setProperty('--drawer-accent','var(--workspace-accent)');
}

// Use the project form's scrolling body and fixed action row for every long sheet.
export function prepareWorkspaceDrawer(dialog){
 for(const field of dialog.querySelectorAll('input:is([type=datetime-local],[type=date],[type=time])')){
  const sync=()=>field.toggleAttribute('data-empty-time',!field.value);
  field.addEventListener('input',sync);
  field.addEventListener('change',sync);
  sync();
 }
 const form=dialog.querySelector('#detail-content > :is(form,.order-packet)');
 if(!form)return;
 const dismiss=form.querySelector('.button-row [data-action="close-dialog"]');
 if(dismiss&&['取消','关闭'].includes(dismiss.textContent.trim()))dismiss.remove();
 if(form.querySelector('.project-form-fields'))return;
 const children=[...form.children];
 const fields=dialog.ownerDocument.createElement('div'),actions=dialog.ownerDocument.createElement('div');
 form.classList.add('order-form');
 fields.className='project-form-fields';
 actions.className='project-form-actions';
 for(const child of children){
  const footer=child.matches('.form-error,.button-row');
  (footer?actions:fields).append(child);
 }
 form.append(fields);
 if(actions.childElementCount)form.append(actions);
}
