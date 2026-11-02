export function quickActionsMarkup(loading=false){
 return `<div class="quick-actions"><button type="button" class="quick-actions-toggle" data-quick-toggle aria-expanded="false" aria-controls="quick-actions-menu" aria-label="打开常用操作"><span class="quick-actions-plus" aria-hidden="true">＋</span><span>操作</span></button><div id="quick-actions-menu" class="quick-actions-menu" data-open="false" aria-hidden="true" inert hidden><div class="quick-actions-clip"><div class="quick-actions-list"><a href="/public-submit.html#upload" data-quick-item style="--quick-order:0"><span>上传资料</span><i aria-hidden="true">↗</i></a><a href="/public-submit.html#report" data-quick-item style="--quick-order:1"><span>提交状态</span><i aria-hidden="true">↗</i></a><button type="button" data-action="retry" data-quick-item style="--quick-order:2" ${loading?'disabled':''}><span>刷新</span><i aria-hidden="true">↻</i></button></div></div></div></div><p role="status" aria-live="polite" ${loading?'':'hidden'}></p>`;
}

export function mountQuickActions(bar){
 const root=bar.querySelector('.quick-actions'),toggle=root.querySelector('[data-quick-toggle]'),menu=root.querySelector('#quick-actions-menu');
 const doc=bar.ownerDocument,win=doc.defaultView;
 const reduced=()=>Boolean(win.matchMedia?.('(prefers-reduced-motion: reduce)').matches||doc.documentElement.dataset.reducedMotion==='true');
 let open=false,disposed=false,frame=0,secondFrame=0,timer=0;
 const clear=()=>{win.cancelAnimationFrame(frame);win.cancelAnimationFrame(secondFrame);win.clearTimeout(timer);frame=secondFrame=timer=0;};
 const finishClose=()=>{if(!open&&!disposed){menu.hidden=true;menu.dataset.phase='closed';}};
 const expand=()=>{if(open&&!disposed){menu.dataset.open='true';menu.dataset.phase=reduced()?'open':'opening';}};
 const setOpen=(next,restore=false)=>{
  if(disposed)return;const hidden=menu.hidden;open=next;clear();
  toggle.setAttribute('aria-expanded',String(next));toggle.setAttribute('aria-label',next?'关闭常用操作':'打开常用操作');
  menu.inert=!next;menu.setAttribute('aria-hidden',String(!next));
  if(next){menu.hidden=false;if(hidden&&!reduced()){frame=win.requestAnimationFrame(()=>{frame=0;secondFrame=win.requestAnimationFrame(()=>{secondFrame=0;expand();});});}else expand();}
  else{menu.dataset.open='false';menu.dataset.phase='closing';if(restore)toggle.focus({preventScroll:true});if(hidden||reduced())finishClose();else timer=win.setTimeout(finishClose,420);}
 };
 const click=e=>{const button=e.target.closest('[data-quick-toggle]');if(button===toggle){setOpen(!open);return;}const item=e.target.closest('[data-quick-item]');if(item&&root.contains(item)&&!item.disabled)setOpen(false,true);};
 const outside=e=>{if(open&&!root.contains(e.target))setOpen(false);};
 const focusOut=e=>{if(open&&e.relatedTarget&&!root.contains(e.relatedTarget))setOpen(false);};
 const items=()=>[...menu.querySelectorAll('[data-quick-item]')].filter(item=>!item.disabled);
 const key=e=>{
  if(e.key==='Escape'&&open){e.preventDefault();setOpen(false,true);return;}
  if(e.target===toggle&&['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();setOpen(true);const all=items();(e.key==='ArrowUp'?all.at(-1):all[0])?.focus({preventScroll:true});return;}
  if(!open||!menu.contains(e.target)||!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
  const all=items(),index=all.indexOf(e.target),next=e.key==='Home'?0:e.key==='End'?all.length-1:(index+(e.key==='ArrowDown'?1:-1)+all.length)%all.length;
  e.preventDefault();all[next]?.focus();
 };
 const transitioned=e=>{if(e.target===menu&&e.propertyName==='grid-template-rows'){if(open)menu.dataset.phase='open';else finishClose();}};
 root.addEventListener('click',click);root.addEventListener('focusout',focusOut);menu.addEventListener('transitionend',transitioned);doc.addEventListener('pointerdown',outside);doc.addEventListener('keydown',key);
 return()=>{disposed=true;clear();root.removeEventListener('click',click);root.removeEventListener('focusout',focusOut);menu.removeEventListener('transitionend',transitioned);doc.removeEventListener('pointerdown',outside);doc.removeEventListener('keydown',key);};
}
