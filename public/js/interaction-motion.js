export const LANDO_EXPO='cubic-bezier(0.16, 1, 0.3, 1)';
export const DRAWER_TIMING=Object.freeze({plateDelay:60,plateDuration:420,contentDelay:160,stagger:45,contentDuration:180,lineDuration:350});
const running=new WeakMap(),presses=new WeakMap();
export function motionQuiet(doc=document){
 return doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches||doc.documentElement.dataset.reducedMotion==='true';
}

export function flashPress(node){
 if(!node||motionQuiet(node.ownerDocument)||node.disabled||node.closest?.('.night-project-row,.night-review-row,.night-file-ledger-row,.night-library-portal'))return;
 const previous=presses.get(node);previous?.cancel();
 const animation=node.animate([{backgroundColor:'#eae6df',color:'#101719',borderColor:'#eae6df',offset:0},{backgroundColor:'#eae6df',color:'#101719',borderColor:'#eae6df',offset:2/3},{backgroundColor:'#bca77d26',color:'#eae6df',borderColor:'#d2c2a4'}],{duration:120,easing:LANDO_EXPO});
 presses.set(node,animation);animation.onfinish=()=>{if(presses.get(node)===animation)presses.delete(node);};
}

// Form drawers have their own action row. The shared footer is display:none.
function hiddenFooter(dialog){
 return dialog.classList.contains('workspace-form-drawer') ? dialog.querySelector('.dialog-actions') : null;
}
export function dialogLayers(dialog,hidden=hiddenFooter(dialog)){
 const groups=Array.from({length:5},()=>[]);
 const top=dialog.querySelector('.dialog-top'),title=dialog.querySelector('#detail-title'),content=dialog.querySelector('#detail-content'),actions=dialog.querySelector('.dialog-actions');
 if(top)groups[0].push(top);if(title)groups[1].push(title);if(actions&&actions!==hidden)groups[4].push(actions);
 function visit(node){
  if(node.matches('.badge,.status,.meta-grid,[role=status],.review-binding'))groups[2].push(node);
  else if(node.matches('h3,h4,.agent-detail-heading'))groups[1].push(node);
  else if(node.matches('.button-row,.card-actions,button'))groups[4].push(node);
  else if(node.matches('form,.night-document,.file-preview,.inner-panel,.page-tabs,table,dl,ol,ul,p,pre,label'))groups[3].push(node);
  else if(node.children.length)for(const child of node.children)visit(child);
 }
 if(content)for(const node of content.children)visit(node);
 return groups;
}
export function cancelDialogMotion(dialog){running.get(dialog)?.();running.delete(dialog);}
export function revealDialog(dialog){
 cancelDialogMotion(dialog);
 // Reading inspectors own their side-panel layout. The generic form class
 // otherwise overrides it with the later, equally specific centered CSS rule.
 if(dialog.classList.contains('noor-inspector'))dialog.classList.remove('noor-snap-dialog');
 else dialog.classList.add('noor-snap-dialog');
 for(const rule of dialog.querySelectorAll('.snap-divider'))rule.remove();
 for(const node of dialog.querySelectorAll('[data-snap-rule]'))node.removeAttribute('data-snap-rule');
 if(motionQuiet(dialog.ownerDocument))return;
 const doc=dialog.ownerDocument,win=doc.defaultView,animations=[],rules=[];
 // One opening-time style read batch, never a per-scroll layout read.
 const hidden=hiddenFooter(dialog);
 const ruled=[...dialog.querySelectorAll('.dialog-actions,.section-heading,.card-stage,.record-row,.task-list li,.file-preview-header,.page-tabs,.version-list li,.inner-panel,.panel,.night-document,.file-preview')].filter(node=>node!==hidden).map(node=>{const style=win.getComputedStyle(node);return {node,top:style.borderTopWidth==='1px',bottom:style.borderBottomWidth==='1px'};}).filter(({top,bottom})=>top||bottom);
 for(const {node,top,bottom} of ruled){node.dataset.snapRule='true';for(const side of [...(top?['top']:[]),...(bottom?['bottom']:[])]){const line=doc.createElement('i');line.className='snap-divider snap-divider-'+side;line.setAttribute('aria-hidden','true');node.append(line);rules.push(line);}}
 const timing=DRAWER_TIMING;
 animations.push(dialog.animate([{clipPath:'inset(0 0 0 100%)',transform:'translate3d(24px,0,0)'},{clipPath:'inset(0 0 0 0%)',transform:'translate3d(0,0,0)'}],{delay:timing.plateDelay,duration:timing.plateDuration,easing:LANDO_EXPO,fill:'both'}));
 dialogLayers(dialog,hidden).forEach((group,index)=>group.forEach(node=>animations.push(node.animate([{transform:'translate3d(0,14px,0)',opacity:0},{transform:'translate3d(0,0,0)',opacity:1}],{delay:timing.contentDelay+index*timing.stagger,duration:timing.contentDuration,easing:LANDO_EXPO,fill:'both'}))));
 for(const rule of rules)animations.push(rule.animate([{transform:'scaleX(0)'},{transform:'scaleX(1)'}],{delay:160,duration:timing.lineDuration,easing:LANDO_EXPO,fill:'both'}));
 const reduced=win.matchMedia('(prefers-reduced-motion: reduce)');let cleaned=false;
 const finish=()=>{if(cleaned)return;cleaned=true;for(const animation of animations)animation.cancel();observer.disconnect();reduced.removeEventListener('change',onQuiet);running.delete(dialog);};
 const onQuiet=()=>{if(motionQuiet(doc))finish();};
 const observer=new win.MutationObserver(onQuiet);observer.observe(doc.documentElement,{attributes:true,attributeFilter:['data-reduced-motion']});reduced.addEventListener('change',onQuiet);
 running.set(dialog,finish);Promise.all(animations.map(a=>a.finished)).then(finish,()=>{});
}
