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
