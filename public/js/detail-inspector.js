import {applyDrawerTheme} from './drawer-theme.js';
import {LANDO_EXPO,flashPress,cancelDialogMotion} from './interaction-motion.js';
import {internalRoute,isInspectorRoute,motionQuiet} from './chapter-refinements.js';
import {plainRouteClick} from './detail-navigation.js';
// Uses the existing native dialog for keyboard trapping, and existing renderers
// for version-bound content. It cannot authorize writes or invent an approval.
export function mountDetailInspector({doc=document,dialog,render,show,close}){
 const win=doc.defaultView;let active=false,fromHistory=false,closing=false,animation=null,opener=null,returnScroll=null,restoration='auto',restoreFrame=0,currentHref='',trail=[],restoreOnClose=true,backdropHash='';
 function open(href,trigger,{historyEntry=true,remember=true,animate=true}={}){
  const route=internalRoute(href);if(!isInspectorRoute(route))return false;
  const html=render(route);const template=doc.createElement('template');template.innerHTML=html;
  const detail=template.content.querySelector('.night-review-detail');
  if(!detail)return false;
  if(active&&remember&&href!==currentHref)trail.push(currentHref);
  currentHref=href;
  for(const back of detail.querySelectorAll('.night-detail-back'))back.remove();
  applyDrawerTheme(dialog,trigger,route.path[0]);
  dialog.dataset.inspectorPage=route.path[0];
  const title='审阅详情';
  if(!active){restoreOnClose=true;backdropHash=win.location.hash;opener=trigger;returnScroll={top:win.scrollY,left:win.scrollX};restoration=win.history.scrollRestoration;win.history.scrollRestoration='manual';}win.cancelAnimationFrame(restoreFrame);
  animation?.cancel();closing=false;dialog.classList.remove('is-closing');dialog.classList.add('noor-inspector');
  const workspace=doc.querySelector('#workspace');if(workspace)workspace.style.setProperty('--inspector-origin-y',(win.innerHeight/2-workspace.getBoundingClientRect().top)+'px');
  if(historyEntry&&trigger){opener?.removeAttribute?.('data-inspector-source');trigger.setAttribute('data-inspector-source','true');flashPress(trigger);}
  active=true;show(title,(trail.length?'<button type="button" class="text-link inspector-back" data-inspector-back>← 返回上一层</button>':'')+detail.outerHTML,opener,{animate});doc.documentElement.dataset.inspectorOpen='true';
  if(historyEntry||win.history.state?.noorInspector){const state={...(win.history.state||{}),noorInspector:{href}};if(win.history.state?.noorInspector)win.history.replaceState(state,'',win.location.href);else win.history.pushState(state,'',win.location.href);}
  return true;
 }
 function finishClose(){fromHistory=true;close();fromHistory=false;}
 function requestClose(){
  if(!active||closing)return;closing=true;
  const finish=()=>{if(win.history.state?.noorInspector)win.history.back();else finishClose();};
  if(motionQuiet(doc)){finish();return;}
  cancelDialogMotion(dialog);dialog.classList.add('is-closing');animation=dialog.animate([{clipPath:'inset(0 0 0 0%)',transform:'translate3d(0,0,0)'},{clipPath:'inset(0 0 0 100%)',transform:'translate3d(16px,0,0)'}],{duration:200,easing:LANDO_EXPO,fill:'forwards'});animation.onfinish=finish;
 }
 const click=event=>{
  if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  if(active&&event.target.closest('[data-action="close-dialog"],.close-button')){event.preventDefault();event.stopImmediatePropagation();requestClose();return;}
  if(active&&event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom){event.preventDefault();event.stopImmediatePropagation();requestClose();return;}}
  if(active&&event.target.closest('[data-inspector-back]')){event.preventDefault();event.stopImmediatePropagation();const href=trail.pop();if(href)open(href,null,{remember:false});return;}
  const anchor=event.target.closest('[data-noor-route],a[href]');if(!anchor)return;
  if(!plainRouteClick(event,anchor))return;
  const href=anchor.dataset.noorRoute||anchor.getAttribute('href');if(isInspectorRoute(internalRoute(href))&&open(href,anchor)){event.preventDefault();event.stopImmediatePropagation();}
  else if(active&&href?.startsWith('#/')){restoreOnClose=false;fromHistory=true;close();fromHistory=false;const state={...(win.history.state||{})};delete state.noorInspector;win.history.replaceState(state,'',win.location.href);}
 };
 const cancel=event=>{if(active){event.preventDefault();event.stopImmediatePropagation();requestClose();}};
 const pop=()=>{const href=win.history.state?.noorInspector?.href;if(href)open(href,opener,{historyEntry:false});else if(active){restoreOnClose=win.location.hash===backdropHash;finishClose();}};
 const closed=()=>{if(!active)return;active=false;closing=false;currentHref='';trail=[];delete dialog.dataset.inspectorPage;animation?.cancel();animation=null;cancelDialogMotion(dialog);for(const source of doc.querySelectorAll('[data-inspector-source]'))source.removeAttribute('data-inspector-source');delete doc.documentElement.dataset.inspectorOpen;dialog.classList.remove('noor-inspector','is-closing');if(!fromHistory&&win.history.state?.noorInspector){const state={...win.history.state};delete state.noorInspector;win.history.replaceState(state,'',win.location.href);}const restore=restoreOnClose;restore&&opener?.isConnected&&opener.focus({preventScroll:true});const position=returnScroll;restoreFrame=win.requestAnimationFrame(()=>{if(!active){if(restore)win.scrollTo({...position,behavior:'instant'});win.history.scrollRestoration=restoration;}});};
 doc.addEventListener('click',click,true);dialog.addEventListener('cancel',cancel,true);dialog.addEventListener('close',closed);win.addEventListener('popstate',pop);
 return {open,dispose(){animation?.cancel();win.cancelAnimationFrame(restoreFrame);if(active)win.history.scrollRestoration=restoration;doc.removeEventListener('click',click,true);dialog.removeEventListener('cancel',cancel,true);dialog.removeEventListener('close',closed);win.removeEventListener('popstate',pop);}};
}
