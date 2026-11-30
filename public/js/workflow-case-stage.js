import {mountReferenceTextMotion} from './reference-text-motion.js';
import {mountRoundScene} from './round-scene.js';
// Native replacement for the React CasesView shell. The reference engine owns
// the open/close Track; the DOM owns readable content, focus and native scrolling.
// openItem centers the selected mesh. The native scroll position can settle
// between CSS pixels even when the entry animation is already complete.
export function workflowCaseReady(state){
 return Boolean(state&&state.entry>=1&&!state.locked&&state.openPhase==='idle');
}
export function mountWorkflowCaseStage({chapter,stage,canvas,cards,getSlider,quiet,onReturn}){
 const doc=chapter.ownerDocument,win=doc.defaultView;
 const dialog=doc.createElement('dialog');dialog.id='workflow-case-dialog';dialog.className='workflow-case-dialog';dialog.setAttribute('aria-labelledby','workflow-case-title');
 const scroll=doc.createElement('div');scroll.className='workflow-case-scroll';dialog.append(scroll);doc.body.append(dialog);const stopText=mountReferenceTextMotion(dialog);
 const dial=doc.createElement('button');dial.type='button';dial.className='workflow-dial';dial.tabIndex=-1;dial.setAttribute('aria-label','工作流滚动位置');
 dial.innerHTML='<span class="workflow-dial-ring"><span class="workflow-dial-tick"></span><span class="workflow-dial-x"></span></span>';stage.append(dial);
 let open=false,phase='idle',index=0,trigger=null,returnOffset=0,flips=[],pending=0,dead=false,finish=null,closingPromise=null;
 let scene=null,stopScene=()=>{};
 function clearScene(){stopScene();scene?.remove();scene=null;stopScene=()=>{};}
 function install(content){
  clearScene();
  scene=content.querySelector('.round-scene');
  if(scene){dialog.prepend(scene);stopScene=mountRoundScene(dialog,scene.querySelector('img'));}
  scroll.replaceChildren(content);scroll.scrollTop=0;
 }
 function rect(){const mobile=win.innerWidth<760,w=Math.min(1040,win.innerWidth-(mobile?32:160)),y=Math.min(mobile?48:50,win.innerHeight*.12);return{x:(win.innerWidth-w)/2,y,width:w,height:win.innerHeight-2*y};}
 function projectScroll(){
  if(chapter.dataset.workflowMotion==='static'){
   const box=cards[index].getBoundingClientRect();return win.scrollY+box.top+(box.height-win.innerHeight)/2;
  }
  const track=chapter.querySelector('.workflow-cases-space'),span=Math.max(0,track.offsetHeight-stage.clientHeight);
  return win.scrollY+track.getBoundingClientRect().top+span*index/Math.max(cards.length-1,1);
 }
 function measure(){const r=rect();for(const [k,v]of Object.entries(r))dialog.style.setProperty('--case-'+k,v+'px');dialog.style.setProperty('--case-x',r.x+'px');dialog.style.setProperty('--case-y',r.y+'px');}
 function stamp(){
  const card=cards[index];flips=[];
  for(const [from,to]of [['.workflow-order-copy h3','[data-case-flip-title]'],['.workflow-order-status>p','[data-case-flip-stage]']]){
   const source=card?.querySelector(from),target=scroll.querySelector(to);if(!source||!target)continue;
   target.style.transform='none';const a=source.getBoundingClientRect(),b=target.getBoundingClientRect();
   const ratio=parseFloat(getComputedStyle(source).fontSize)/parseFloat(getComputedStyle(target).fontSize);
   flips.push({target,dx:a.left-b.left,dy:a.top-b.top,ratio});
  }
 }
 function paint(k){
  k=Math.max(0,Math.min(1,k));dialog.style.setProperty('--case-open',String(k));dialog.style.setProperty('--case-content',String(Math.max(0,(k-.55)/.45)));
  for(const {target,dx,dy,ratio}of flips){target.style.transform=`translate(${dx*(1-k)}px,${dy*(1-k)}px) scale(${ratio+(1-ratio)*k})`;target.style.opacity='1';}
 }
 function request(indexWanted,content,opener){
  if(dead)return;
  if(open){
   if(indexWanted!==index){close().then(()=>request(indexWanted,content,opener));return;}
   if(phase==='closing')return;
   install(content);stamp();paint(1);scroll.querySelector('[data-case-flip-stage]')?.setAttribute('tabindex','-1');scroll.querySelector('[data-case-flip-stage]')?.focus({preventScroll:true});return;
  }
  win.cancelAnimationFrame(pending);index=indexWanted;trigger=opener||cards[index]?.querySelector('.workflow-current-link');
  const target=projectScroll();returnOffset=(win.scrollY-target)/win.innerHeight;
  if(!quiet()&&getSlider()){win.scrollTo({top:target,behavior:'instant'});getSlider().setProgress(index,false);}
  const begin=()=>{
   if(dead)return;const slider=getSlider(),state=canvas.workflowState;
   if(!quiet()&&slider&&!workflowCaseReady(state)){pending=win.requestAnimationFrame(begin);return;}
   open=true;phase=quiet()||!slider?'open':'opening';dialog.dataset.phase=phase;chapter.dataset.workflowExpanding='true';chapter.dataset.workflowCaseOpen='true';
   install(content);measure();dialog.append(canvas,dial);dialog.showModal();dial.classList.add('is-close');dial.tabIndex=0;dial.setAttribute('aria-label','关闭项目详情');dial.focus({preventScroll:true});
   stamp();paint(phase==='open'?1:0);canvas.hidden=phase==='open';
   if(phase==='opening'){canvas.hidden=false;slider.openItem(index);}
  };begin();
 }
 function closed(restore=true){
  if(!open)return;open=false;phase='idle';dialog.dataset.phase='idle';dialog.close();stage.append(canvas,dial);dial.classList.remove('is-close');dial.tabIndex=-1;dial.setAttribute('aria-label','工作流滚动位置');
  delete chapter.dataset.workflowExpanding;delete chapter.dataset.workflowCaseOpen;canvas.hidden=quiet();if(restore){win.scrollTo({top:projectScroll()+returnOffset*win.innerHeight,behavior:'instant'});onReturn(index);trigger?.isConnected&&trigger.focus({preventScroll:true});}flips=[];scroll.replaceChildren();clearScene();finish?.();finish=null;closingPromise=null;
 }
 function close({immediate=false,restore=true}={}){
  if(!open)return Promise.resolve();if(closingPromise&&!immediate)return closingPromise;
  win.cancelAnimationFrame(pending);closingPromise=new Promise(resolve=>finish=resolve);
  if(immediate||quiet()||!getSlider()){closed(restore);return closingPromise||Promise.resolve();}
  scroll.scrollTop=0;stamp();phase='closing';dialog.dataset.phase=phase;canvas.hidden=false;getSlider().closeItem();return closingPromise;
 }
 function enginePhase(value){if(!open)return;if(value==='idle'){closed();return;}phase=value;dialog.dataset.phase=value;if(value==='open'){paint(1);delete chapter.dataset.workflowExpanding;}}
 function motion(state){
  dial.style.setProperty('--dial',String(state.outputProgress/Math.max(cards.length-1,1)));
  if(open&&phase!=='idle')paint(state.surfaceMix);
 }
 const event=e=>{
  const t=doc.createElement('template');t.innerHTML=e.detail.html;
  const content=t.content.querySelector('template[data-workflow-case]')?.content.firstElementChild?.cloneNode(true);if(!content)return;
  const i=cards.findIndex(c=>c.dataset.workflowCard===content.dataset.project);if(i<0)return;
  e.preventDefault();request(i,content,e.detail.trigger);
 };
 const cancel=e=>{e.preventDefault();e.stopPropagation();close();};
 const click=e=>{
  if(e.target.closest('.workflow-dial')){e.preventDefault();close();return;}
  const button=e.target.closest('[data-case-node]');if(button){e.preventDefault();cards[index].querySelector(`[data-workflow-step="${button.dataset.caseNode}"]`)?.click();return;}
  if(e.target.closest('[data-case-next]')){e.preventDefault();const nextId=scroll.querySelector('[data-next-project]')?.dataset.nextProject;const next=cards.find(c=>c.dataset.workflowCard===nextId);close().then(()=>next?.querySelector('.workflow-current-link')?.click());return;}
  if(e.target===dialog)close();
 };
 // Navigation to another chapter or a version viewer remains handled by the
 // existing application. Release the stage before that handler runs.
 const leaving=e=>{if(!open)return;const anchor=e.target.closest('a[href], [data-noor-route]');const href=anchor?.dataset.noorRoute||anchor?.getAttribute('href');if(href?.startsWith('#/')&&!href.startsWith('#/workflows'))win.setTimeout(()=>close({immediate:true,restore:false}),0);};
 const pop=()=>{if(open)close({immediate:true,restore:false});};
 doc.addEventListener('noor:workflow-case',event);dialog.addEventListener('cancel',cancel);dialog.addEventListener('click',click);dialog.addEventListener('click',leaving,true);dial.addEventListener('click',click);win.addEventListener('popstate',pop);
 return {get isOpen(){return open;},rect,measure,motion,enginePhase,close,dispose(){stopText();dead=true;win.cancelAnimationFrame(pending);close({immediate:true,restore:false});doc.removeEventListener('noor:workflow-case',event);dialog.remove();dial.remove();win.removeEventListener('popstate',pop);}};
}
