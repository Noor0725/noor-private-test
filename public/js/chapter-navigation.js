// A reversible disclosure, rather than a modal: page scrolling stays natural.
// The panel stays mounted while closing, so interrupted transitions can reverse.
export function mountChapterNavigation(nav,{jump,toStatic}) {
 const menu=nav.querySelector('#stream-menu');
 const toggle=nav.querySelector('[data-stream-menu]');
 const current=nav.querySelector('[data-stream-current]');
 const error=nav.querySelector('.stream-nav-error');
 const document=nav.ownerDocument;
 const window=document.defaultView;
 const reduced=()=>window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  ||document.documentElement.dataset.reducedMotion==='true';
 let opened=!menu.hidden&&!menu.inert,disposed=false,openFrame=0,secondFrame=0,hideTimer=0,labelAnimation=null;
 let currentLabel=current.textContent;
 const clearPending=()=>{
  window.cancelAnimationFrame(openFrame);window.cancelAnimationFrame(secondFrame);
  window.clearTimeout(hideTimer);openFrame=secondFrame=hideTimer=0;
 };
 const finishClose=()=>{
  if(opened||disposed)return;
  menu.hidden=true;menu.dataset.menuPhase='closed';
 };
 const applyOpen=()=>{
  if(!opened||disposed)return;
  const alreadyOpen=menu.dataset.menuOpen==='true';
  menu.dataset.menuOpen='true';menu.dataset.menuPhase=reduced()||alreadyOpen?'open':'opening';
 };
 const setOpen=(next,{restoreFocus=false}={})=>{
  if(disposed)return;
  const wasHidden=menu.hidden;
  // Notify before scroll-lock observers or layout can react.
  document.dispatchEvent(new window.CustomEvent('noor:navigation-toggle',{detail:{open:next}}));
  document.documentElement.dataset.navigationOpen=String(next);
  opened=next;clearPending();
  toggle.setAttribute('aria-expanded',String(next));
  toggle.setAttribute('aria-label',`${next?'关闭':'打开'}章节目录，当前${currentLabel}`);
  menu.setAttribute('aria-hidden',String(!next));menu.inert=!next;
  if(next){
   menu.hidden=false;
   if(wasHidden&&!reduced()){
    // Two paint opportunities establish the collapsed frame before expansion.
    openFrame=window.requestAnimationFrame(()=>{
     openFrame=0;secondFrame=window.requestAnimationFrame(()=>{secondFrame=0;applyOpen();});
    });
   }else applyOpen();
  }else{
   menu.dataset.menuOpen='false';menu.dataset.menuPhase='closing';
   if(restoreFocus)toggle.focus({preventScroll:true});
   if(reduced()||wasHidden)finishClose();
   else hideTimer=window.setTimeout(finishClose,560);
  }
 };
 const close=(options)=>setOpen(false,options);
 const onTransition=e=>{
  if(e.target!==menu||e.propertyName!=='grid-template-rows')return;
  if(opened)menu.dataset.menuPhase='open';else finishClose();
 };
 const click=e=>{
  const button=e.target.closest('button');
  if(!button||!nav.contains(button))return;
  if(button===toggle){setOpen(!opened);return;}
  if(button.dataset.streamJump){close();jump(button.dataset.streamJump);return;}
  if(button.hasAttribute('data-stream-static')){
   try{toStatic();}catch{error.hidden=false;error.textContent='显示偏好未能保存，请重试。';}
  }
 };
 const outside=e=>{if(opened&&!nav.contains(e.target))close();};
 const focusOut=e=>{
  if(opened&&e.relatedTarget&&!nav.contains(e.relatedTarget))close();
 };
 const key=e=>{
  if(e.key==='Escape'&&opened){e.preventDefault();close({restoreFocus:true});return;}
  if(e.target===toggle&&['ArrowDown','ArrowUp'].includes(e.key)){
   e.preventDefault();setOpen(true);
   const buttons=[...menu.querySelectorAll('button')];
   (e.key==='ArrowUp'?buttons.at(-1):buttons[0])?.focus({preventScroll:true});return;
  }
  if(!opened||!menu.contains(e.target)||!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
  const buttons=[...menu.querySelectorAll('button')],index=buttons.indexOf(e.target);
  const next=e.key==='Home'?0:e.key==='End'?buttons.length-1:(index+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length;
  e.preventDefault();buttons[next]?.focus();
 };
 // A workspace read may replace chapter content while the directory is opening.
 // Adopt the retained disclosure and finish its pending paint in this controller.
 if(opened)applyOpen();
 else if(!menu.hidden)finishClose();
 nav.addEventListener('click',click);nav.addEventListener('focusout',focusOut);
 menu.addEventListener('transitionend',onTransition);
 document.addEventListener('pointerdown',outside);document.addEventListener('keydown',key);
 return {
  close,
  setCurrent(id,label){
   if(disposed)return;
   nav.dataset.navChapter=id;
   menu.querySelectorAll('[data-stream-jump]').forEach(button=>{
    if(button.dataset.streamJump===id)button.setAttribute('aria-current','location');
    else button.removeAttribute('aria-current');
   });
   if(currentLabel===label)return;
   currentLabel=label;labelAnimation?.cancel();current.textContent=label;
   toggle.setAttribute('aria-label',`${opened?'关闭':'打开'}章节目录，当前${label}`);
   if(!reduced()&&current.animate)labelAnimation=current.animate(
    [{opacity:0,transform:'translateY(7px)'},{opacity:1,transform:'translateY(0)'}],
    {duration:220,easing:'cubic-bezier(.2,.65,.3,1)'});
  },
  dispose({preserveOpen=false}={}){
   if(!preserveOpen){
    if(opened)setOpen(false);
    delete document.documentElement.dataset.navigationOpen;
   }
   disposed=true;clearPending();labelAnimation?.cancel();
   nav.removeEventListener('click',click);nav.removeEventListener('focusout',focusOut);
   menu.removeEventListener('transitionend',onTransition);
   document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',key);
  }
 };
}
