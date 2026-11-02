import {internalRoute,isInspectorRoute,motionQuiet,SPRING_SMOOTH} from './chapter-refinements.js';
// Uses the existing native dialog for keyboard trapping, and existing renderers
// for version-bound content. It cannot authorize writes or invent an approval.
export function mountDetailInspector({doc=document,dialog,render,show,close}){
 const win=doc.defaultView;let active=false,fromHistory=false,closing=false,animation=null,opener=null,returnScroll=null,restoration='auto',restoreFrame=0;
 function open(href,trigger,{historyEntry=true}={}){
  const route=internalRoute(href);if(!isInspectorRoute(route))return false;
  const html=render(route);const template=doc.createElement('template');template.innerHTML=html;
  let detail=template.content.querySelector('.night-review-detail,.night-file-detail,.night-material-view,.night-detail-view');
  if(!detail&&route.path[0]==='agents'&&template.content.querySelector('.agent-detail-heading')){detail=doc.createElement('section');detail.append(...template.content.childNodes);}
  if(!detail)return false;
  for(const back of detail.querySelectorAll('.night-detail-back,.night-material-breadcrumb,.agent-detail-heading a'))back.remove();
  const title={projects:'项目详情',approvals:'审阅详情',artifacts:'文件与版本',library:'来源资料',agents:'智能体角色'}[route.path[0]];
  if(!active){opener=trigger;returnScroll={top:win.scrollY,left:win.scrollX};restoration=win.history.scrollRestoration;win.history.scrollRestoration='manual';}win.cancelAnimationFrame(restoreFrame);
  animation?.cancel();closing=false;dialog.classList.remove('is-closing');dialog.classList.add('noor-inspector');
  const workspace=doc.querySelector('#workspace');if(workspace)workspace.style.setProperty('--inspector-origin-y',(win.innerHeight/2-workspace.getBoundingClientRect().top)+'px');
  active=true;show(title,detail.outerHTML,opener);doc.documentElement.dataset.inspectorOpen='true';
  if(historyEntry){const state={...(win.history.state||{}),noorInspector:{href}};if(win.history.state?.noorInspector)win.history.replaceState(state,'',win.location.href);else win.history.pushState(state,'',win.location.href);}
  return true;
 }
 function finishClose(){fromHistory=true;close();fromHistory=false;}
 function requestClose(){
  if(!active||closing)return;closing=true;
  const finish=()=>{if(win.history.state?.noorInspector)win.history.back();else finishClose();};
  if(motionQuiet(doc)){finish();return;}
  dialog.classList.add('is-closing');animation=dialog.animate([{transform:'translateX(0)',opacity:1},{transform:'translateX(105%)',opacity:.8}],{duration:240,easing:SPRING_SMOOTH});animation.onfinish=finish;
 }
 const click=event=>{
  if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  if(active&&event.target.closest('[data-action="close-dialog"],.close-button')){event.preventDefault();event.stopImmediatePropagation();requestClose();return;}
  if(active&&event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom){event.preventDefault();event.stopImmediatePropagation();requestClose();return;}}
  const anchor=event.target.closest('a[href]');if(!anchor)return;
  const href=anchor.getAttribute('href');if(isInspectorRoute(internalRoute(href))&&open(href,anchor)){event.preventDefault();event.stopImmediatePropagation();}
  else if(active&&href?.startsWith('#/')){fromHistory=true;close();fromHistory=false;const state={...(win.history.state||{})};delete state.noorInspector;win.history.replaceState(state,'',win.location.href);}
 };
 const cancel=event=>{if(active){event.preventDefault();event.stopImmediatePropagation();requestClose();}};
 const pop=()=>{const href=win.history.state?.noorInspector?.href;if(href)open(href,opener,{historyEntry:false});else if(active)finishClose();};
 const closed=()=>{if(!active)return;active=false;closing=false;animation?.cancel();animation=null;delete doc.documentElement.dataset.inspectorOpen;dialog.classList.remove('noor-inspector','is-closing');if(!fromHistory&&win.history.state?.noorInspector){const state={...win.history.state};delete state.noorInspector;win.history.replaceState(state,'',win.location.href);}opener?.isConnected&&opener.focus({preventScroll:true});const position=returnScroll;restoreFrame=win.requestAnimationFrame(()=>{if(!active){win.scrollTo({...position,behavior:'instant'});win.history.scrollRestoration=restoration;}});};
 doc.addEventListener('click',click,true);dialog.addEventListener('cancel',cancel,true);dialog.addEventListener('close',closed);win.addEventListener('popstate',pop);
 return()=>{animation?.cancel();win.cancelAnimationFrame(restoreFrame);if(active)win.history.scrollRestoration=restoration;doc.removeEventListener('click',click,true);dialog.removeEventListener('cancel',cancel,true);dialog.removeEventListener('close',closed);win.removeEventListener('popstate',pop);};
}
