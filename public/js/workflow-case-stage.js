import {mountReferenceTextMotion} from './reference-text-motion.js';
import {mountRoundScene} from './round-scene.js';
// Native replacement for the React CasesView shell. The reference engine owns
// the opening Track. The host owns the exit, focus and native scrolling.
// openItem centers the selected mesh. The native scroll position can settle
// between CSS pixels even when the entry animation is already complete.
export function workflowCaseReady(state){
 return Boolean(state&&state.entry>=1&&!state.locked&&state.openPhase==='idle');
}
export function mountWorkflowCaseStage({chapter,stage,canvas,cards,getSlider,quiet,syncLock,onReturn}){
 const doc=chapter.ownerDocument,win=doc.defaultView;
 const dialog=doc.createElement('dialog');dialog.id='workflow-case-dialog';dialog.className='workflow-case-dialog';dialog.setAttribute('aria-labelledby','workflow-case-title');
 const scroll=doc.createElement('div');scroll.className='workflow-case-scroll';dialog.append(scroll);doc.body.append(dialog);const stopText=mountReferenceTextMotion(dialog);
 const dial=doc.createElement('button');dial.type='button';dial.className='workflow-dial';dial.tabIndex=-1;dial.setAttribute('aria-label','工作流滚动位置');
 dial.innerHTML='<span class="workflow-dial-ring"><span class="workflow-dial-tick"></span><span class="workflow-dial-x"></span></span>';stage.append(dial);
 let open=false,phase='idle',index=0,trigger=null,returnOffset=0,flips=[],pending=0,dead=false;
 let exitAnimations=[],exitDone=null,leaveTimer=0;
 const rail=chapter.querySelector('.workflow-rail-viewport');
 const backdrop=stage.querySelector('.workflow-scene-background');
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
  for(const [from,to]of [['.workflow-order-copy h3','[data-case-flip-title]'],['.workflow-card-phase','[data-case-flip-stage]']]){
   const source=card?.querySelector(from),target=scroll.querySelector(to);if(!source||!target)continue;
   target.style.transform='none';const a=source.getBoundingClientRect(),b=target.getBoundingClientRect();
   const ratio=parseFloat(getComputedStyle(source).fontSize)/parseFloat(getComputedStyle(target).fontSize);
   flips.push({target,dx:a.left-b.left,dy:a.top-b.top,ratio});
  }
 }
 function paint(k){
  k=Math.max(0,Math.min(1,k));dialog.style.setProperty('--case-open',String(k));
  for(const {target,dx,dy,ratio}of flips){target.style.transform=`translate(${dx*(1-k)}px,${dy*(1-k)}px) scale(${ratio+(1-ratio)*k})`;target.style.opacity='1';}
 }
 function request(indexWanted,content,opener){
  if(dead)return;
  win.clearTimeout(leaveTimer);
  if(phase==='closing')finishExit();
  if(open&&indexWanted===index){
   install(content);stamp();paint(1);return;
  }
  if(open)close({immediate:true,restore:false});
  win.cancelAnimationFrame(pending);pending=0;
  index=indexWanted;trigger=opener||cards[index]?.querySelector('.workflow-current-link');
  const target=projectScroll();returnOffset=(win.scrollY-target)/win.innerHeight;
  if(!quiet()&&getSlider()){win.scrollTo({top:target,behavior:'instant'});getSlider().setProgress(index,false);}
  const begin=()=>{
   if(dead)return;const slider=getSlider(),state=canvas.workflowState;
   if(opener&&!quiet()&&slider&&!workflowCaseReady(state)){pending=win.requestAnimationFrame(begin);return;}
   pending=0;open=true;phase=quiet()||!slider||!opener?'open':'opening';dialog.dataset.phase=phase;chapter.dataset.workflowExpanding='true';chapter.dataset.workflowCaseOpen='true';
   dialog.hidden=false;dialog.inert=false;install(content);measure();dialog.append(dial);dialog.showModal();syncLock();dial.classList.add('is-close');dial.tabIndex=0;dial.setAttribute('aria-label','关闭项目详情');dial.focus({preventScroll:true});
   stamp();paint(phase==='open'?1:0);
   if(phase==='opening')slider.openItem(index);
  };begin();
 }
 function releaseDetail(){
  if(dialog.hidden)return;
  dialog.hidden=true;
  stage.append(dial);dial.classList.remove('is-close');dial.tabIndex=-1;dial.setAttribute('aria-label','工作流滚动位置');
  scroll.replaceChildren();flips=[];
 }
 function finishExit(){
  if(phase!=='closing')return;
  phase='idle';dialog.dataset.phase=phase;
  for(const animation of exitAnimations)animation.cancel();
  exitAnimations=[];exitDone=null;
  releaseDetail();clearScene();
 }
 function close({immediate=false,restore=true,start=win.performance.now()}={}){
  win.cancelAnimationFrame(pending);pending=0;
  if(phase==='closing'){
   if(immediate)finishExit();
   return exitDone||Promise.resolve();
  }
  if(!open)return Promise.resolve();
  const slider=getSlider(),animate=!immediate&&!quiet()&&Boolean(slider);
  const mix=Number(dialog.style.getPropertyValue('--case-open'));
  open=false;phase='closing';dialog.dataset.phase=phase;
  // Release top-layer inertness, wheel input and engine picking in the click
  // itself. The same scrolled detail stays painted until its opacity reaches 0.
  dialog.close();syncLock();dialog.inert=true;
  delete chapter.dataset.workflowCaseOpen;delete chapter.dataset.workflowExpanding;
  slider?.closeItem();
  if(restore){
   win.scrollTo({top:projectScroll()+returnOffset*win.innerHeight,behavior:'instant'});
   onReturn(index);
   if(trigger?.isConnected)trigger.focus({preventScroll:true});
  }
  if(!animate){finishExit();return Promise.resolve();}
  const easing='cubic-bezier(0.2, 0, 0, 1)';
  const effect=(element,frames,duration,delay=0)=>{
   const animation=element.animate(frames,{duration,delay,easing,fill:'both'});
   animation.startTime=start;exitAnimations.push(animation);return animation;
  };
  if(scene){
   // Layer the outgoing photograph behind the returning cards. Both photos
   // use the same source and focal point, including custom project artwork.
   stage.insertBefore(scene,canvas);
   effect(scene,[{opacity:mix},{opacity:0}],260);
  }
  const detailFade=effect(dialog,[{opacity:1,transform:'scale(1)'},{opacity:0,transform:'scale(.985)'}],180);
  if(backdrop)effect(backdrop,[{transform:`scale(${1+.025*mix})`,filter:`blur(${1.2*mix}px)`},{transform:'scale(1)',filter:'blur(0px)'}],260);
  const cardFrames=[{opacity:1-mix,transform:`scale(${1-.04*mix})`},{opacity:1,transform:'scale(1)'}];
  for(const surface of [canvas,rail])effect(surface,cardFrames,220,mix>.99?40:0);
  const running=exitAnimations;
  detailFade.finished.then(()=>{if(exitAnimations===running)releaseDetail();},()=>{});
  exitDone=Promise.all(running.map(animation=>animation.finished)).then(()=>{
   if(exitAnimations===running)finishExit();
  },()=>{});
  return exitDone;
 }
 function enginePhase(value){
  if(!open||value==='idle')return;
  phase=value;dialog.dataset.phase=value;
  if(value==='open'){paint(1);delete chapter.dataset.workflowExpanding;}
 }
 function motion(state){
  dial.style.setProperty('--dial',String(state.outputProgress/Math.max(cards.length-1,1)));
  if(open)paint(state.surfaceMix);
 }
 const event=e=>{
  const t=doc.createElement('template');t.innerHTML=e.detail.html;
  const content=t.content.querySelector('template[data-workflow-case]')?.content.firstElementChild?.cloneNode(true);if(!content)return;
  const i=cards.findIndex(c=>c.dataset.workflowCard===content.dataset.project);if(i<0)return;
  e.preventDefault();request(i,content,e.detail.trigger);
 };
 function dismiss(event){
  close({start:event.timeStamp});
  doc.dispatchEvent(new win.Event('noor:workflow-case-dismiss'));
 }
 const cancel=e=>{e.preventDefault();e.stopPropagation();dismiss(e);};
 const containScroll=e=>{if(open&&!scroll.contains(e.target)&&e.cancelable)e.preventDefault();};
 dialog.addEventListener('wheel',containScroll,{passive:false});
 dialog.addEventListener('touchmove',containScroll,{passive:false});
 const click=e=>{
  if(e.target.closest('.workflow-dial')){e.preventDefault();dismiss(e);return;}
  if(e.target===dialog)dismiss(e);
 };
 // Navigation to another chapter or a version viewer remains handled by the
 // existing application. Release the stage before that handler runs.
 const leaving=e=>{if(!open)return;const anchor=e.target.closest('a[href], [data-noor-route]');const href=anchor?.dataset.noorRoute||anchor?.getAttribute('href');if(href?.startsWith('#/')&&!href.startsWith('#/workflows'))leaveTimer=win.setTimeout(()=>close({immediate:true,restore:false}),0);};
 const leave=()=>{if(open||pending)close({immediate:true,restore:false});};
 const pendingEscape=e=>{if(pending&&e.key==='Escape')dismiss(e);};
 doc.addEventListener('keydown',pendingEscape);
 doc.addEventListener('noor:workflow-case',event);dialog.addEventListener('cancel',cancel);dialog.addEventListener('click',click);dialog.addEventListener('click',leaving,true);doc.addEventListener('noor:workflow-case-leave',leave);
 return {get isOpen(){return open;},rect,measure,motion,enginePhase,close,dispose(){stopText();dead=true;win.clearTimeout(leaveTimer);doc.removeEventListener('keydown',pendingEscape);win.cancelAnimationFrame(pending);close({immediate:true,restore:false});doc.removeEventListener('noor:workflow-case',event);dialog.remove();dial.remove();doc.removeEventListener('noor:workflow-case-leave',leave);}};
}
