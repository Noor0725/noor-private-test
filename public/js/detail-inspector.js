import {libraryInspectorTitle} from './library-inspector-view.js';
import {applyDrawerTheme} from './drawer-theme.js';
import {LANDO_EXPO,flashPress,cancelDialogMotion} from './interaction-motion.js';
import {internalRoute,isInspectorRoute,motionQuiet} from './chapter-refinements.js';
// Uses the existing native dialog for keyboard trapping, and existing renderers
// for version-bound content. It cannot authorize writes or invent an approval.
export function mountDetailInspector({doc=document,dialog,render,show,close}){
 const win=doc.defaultView;let active=false,fromHistory=false,closing=false,animation=null,opener=null,returnScroll=null,restoration='auto',restoreFrame=0,currentHref='',trail=[],searchTimer=0;
 function open(href,trigger,{historyEntry=true,remember=true,animate=true}={}){
  const route=internalRoute(href);if(!isInspectorRoute(route)&&!(active&&route?.path[0]==='library'))return false;
  win.clearTimeout(searchTimer);const html=render(route);const template=doc.createElement('template');template.innerHTML=html;
  let detail=template.content.querySelector('.night-review-detail,.night-file-detail,.night-material-view,.night-detail-view,.night-library-list,.night-library-home');
  if(!detail&&route.path[0]==='agents'&&template.content.querySelector('.agent-detail-heading')){detail=doc.createElement('section');detail.append(...template.content.childNodes);}
  if(!detail)return false;
  if(active&&remember&&href!==currentHref)trail.push(currentHref);
  currentHref=href;
  for(const back of detail.querySelectorAll('.night-detail-back,.night-material-breadcrumb,.agent-detail-heading a'))back.remove();
  applyDrawerTheme(dialog,trigger,route.path[0]);
  dialog.dataset.inspectorPage=route.path[0];
  let title=route.path[0]==='library'&&!route.q.get('selected')?libraryInspectorTitle(route.q):{projects:'项目详情',approvals:'审阅详情',artifacts:'文件与版本',library:'来源资料',agents:'智能体角色'}[route.path[0]];
  if(route.path[0]==='library'&&route.q.get('selected')){const heading=detail.querySelector('.night-material-heading h3');if(heading){title=heading.textContent;heading.remove();}}
  if(!active){opener=trigger;returnScroll={top:win.scrollY,left:win.scrollX};restoration=win.history.scrollRestoration;win.history.scrollRestoration='manual';}win.cancelAnimationFrame(restoreFrame);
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
 function updateLibrary(key,value){const route=internalRoute(currentHref);if(!active||route?.path[0]!=='library')return;const input=dialog.querySelector('[data-library-search]'),focused=doc.activeElement===input,selection=input?.selectionStart;route.q.set('view','files');route.q.set(key,value);route.q.delete('selected');route.q.set('page','1');open('#/library?'+route.q,null,{remember:false,historyEntry:false,animate:false});if(focused){const next=dialog.querySelector('[data-library-search]');next?.focus({preventScroll:true});if(selection!==null)next?.setSelectionRange?.(selection,selection);}else if(key==='type')dialog.querySelector('[data-library-type="'+win.CSS.escape(value)+'"]')?.focus({preventScroll:true});else if(key==='project')dialog.querySelector('.library-project-picker summary')?.focus({preventScroll:true});}
 const input=event=>{if(!active||!event.target.matches('[data-library-search]'))return;win.clearTimeout(searchTimer);const value=event.target.value;searchTimer=win.setTimeout(()=>updateLibrary('q',value),120);};
 const click=event=>{
  if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  if(active&&event.target.closest('[data-action="close-dialog"],.close-button')){event.preventDefault();event.stopImmediatePropagation();requestClose();return;}
  if(active&&event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom){event.preventDefault();event.stopImmediatePropagation();requestClose();return;}}
  const type=active&&event.target.closest('[data-library-type]'),project=active&&event.target.closest('[data-library-project]');if(type||project){event.preventDefault();event.stopImmediatePropagation();win.clearTimeout(searchTimer);updateLibrary(type?'type':'project',(type||project).dataset[type?'libraryType':'libraryProject']);return;}
  if(active&&event.target.closest('[data-inspector-back]')){event.preventDefault();event.stopImmediatePropagation();const href=trail.pop();if(href)open(href,null,{remember:false});return;}
  const anchor=event.target.closest('[data-noor-route],a[href]');if(!anchor)return;
  const href=anchor.dataset.noorRoute||anchor.getAttribute('href');if((isInspectorRoute(internalRoute(href))||(active&&internalRoute(href)?.path[0]==='library'))&&open(href,anchor)){event.preventDefault();event.stopImmediatePropagation();}
  else if(active&&href?.startsWith('#/')){fromHistory=true;close();fromHistory=false;const state={...(win.history.state||{})};delete state.noorInspector;win.history.replaceState(state,'',win.location.href);}
 };
 const cancel=event=>{const picker=active&&dialog.querySelector('.library-project-picker[open]');if(picker){event.preventDefault();event.stopImmediatePropagation();picker.open=false;picker.querySelector('summary').focus();return;}if(active){event.preventDefault();event.stopImmediatePropagation();requestClose();}};
 const pop=()=>{const href=win.history.state?.noorInspector?.href;if(href)open(href,opener,{historyEntry:false});else if(active)finishClose();};
 const closed=()=>{if(!active)return;active=false;closing=false;win.clearTimeout(searchTimer);currentHref='';trail=[];delete dialog.dataset.inspectorPage;animation?.cancel();animation=null;cancelDialogMotion(dialog);for(const source of doc.querySelectorAll('[data-inspector-source]'))source.removeAttribute('data-inspector-source');delete doc.documentElement.dataset.inspectorOpen;dialog.classList.remove('noor-inspector','is-closing');if(!fromHistory&&win.history.state?.noorInspector){const state={...win.history.state};delete state.noorInspector;win.history.replaceState(state,'',win.location.href);}opener?.isConnected&&opener.focus({preventScroll:true});const position=returnScroll;restoreFrame=win.requestAnimationFrame(()=>{if(!active){win.scrollTo({...position,behavior:'instant'});win.history.scrollRestoration=restoration;}});};
 doc.addEventListener('input',input);doc.addEventListener('click',click,true);dialog.addEventListener('cancel',cancel,true);dialog.addEventListener('close',closed);win.addEventListener('popstate',pop);
 return {open,filter(form){if(!active||!form.dataset.filter)return false;const params=new URLSearchParams();for(const [k,v]of new win.FormData(form))if(String(v).trim())params.set(k,v);params.set('page','1');const name=doc.activeElement?.name;const result=open('#/'+form.dataset.filter+'?'+params,null,{remember:false});if(name)dialog.querySelector('[name="'+win.CSS.escape(name)+'"]')?.focus({preventScroll:true});return result;},dispose(){win.clearTimeout(searchTimer);doc.removeEventListener('input',input);animation?.cancel();win.cancelAnimationFrame(restoreFrame);if(active)win.history.scrollRestoration=restoration;doc.removeEventListener('click',click,true);dialog.removeEventListener('cancel',cancel,true);dialog.removeEventListener('close',closed);win.removeEventListener('popstate',pop);}};
}
