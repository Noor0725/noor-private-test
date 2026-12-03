import {curtainClip,createCurtainMotion} from './curved-curtain.js';
import {mountReferenceTextMotion} from './reference-text-motion.js';
import {mountRoundScene} from './round-scene.js';
import {mountWorkflowPanelGlass} from './workflow-glass.js';
import {restoreFileDisclosures} from './file-detail-origin.js';

const cooldownMs=320,wheelQuietMs=140;

export function mountWorkflowCaseStage({chapter,cards,quiet,pin,syncLock,casePhoto,prepareScene}){
 const doc=chapter.ownerDocument,win=doc.defaultView,motion=createCurtainMotion(win);
 const dialog=doc.createElement('dialog');
 dialog.id='workflow-case-dialog';dialog.className='workflow-case-dialog';dialog.hidden=true;
 dialog.setAttribute('aria-labelledby','workflow-case-title');
 const scroll=doc.createElement('div');scroll.className='workflow-case-scroll';
 const dial=doc.createElement('button');
 dial.type='button';dial.className='workflow-dial';dial.setAttribute('aria-label','关闭项目详情');
 dial.innerHTML='<span class="workflow-dial-ring" aria-hidden="true"><span class="workflow-dial-x"></span></span>';
 dialog.append(scroll,dial);doc.body.append(dialog);
 const stopText=mountReferenceTextMotion(dialog);
 let index=0,phase='idle',trigger=null,until=0,coverage=0,origin=null,pending=null,stopScene=()=>{},scene=null,panelGlass=null,rendered='';
 const held=()=>phase!=='idle'||win.performance.now()<until;
 let guardTimer=0,openingInput=null,finishMotion=null;
 function syncInputGuard(){
  win.clearTimeout(guardTimer);
  if(held()){
   chapter.setAttribute('data-workflow-render-held','');
   const capture={passive:false,capture:true};
   win.addEventListener('wheel',contain,capture);win.addEventListener('touchmove',contain,capture);
   if(phase==='idle')guardTimer=win.setTimeout(syncInputGuard,Math.ceil(until-win.performance.now())+1);
  }else{
   win.removeEventListener('wheel',contain,true);win.removeEventListener('touchmove',contain,true);
   if(chapter.hasAttribute('data-workflow-render-held')){
    chapter.removeAttribute('data-workflow-render-held');
    win.queueMicrotask(()=>doc.dispatchEvent(new win.Event('noor:workflow-render-ready')));
   }
  }
 }

 function measure(){
  const margin=win.innerWidth<760?16:80,width=Math.min(1040,win.innerWidth-2*margin);
  const y=Math.min(win.innerWidth<760?48:50,win.innerHeight*.12);
  for(const [key,value] of Object.entries({x:(win.innerWidth-width)/2,y,width,height:win.innerHeight-2*y}))
   dialog.style.setProperty('--case-'+key,value+'px');
  panelGlass?.measure();
 }
 function setPhase(value){
  phase=value;dialog.dataset.phase=value;scroll.inert=value==='closing';
  chapter.toggleAttribute('data-workflow-case-open',value!=='idle');syncInputGuard();
 }
 function install(content,html){
  panelGlass?.dispose();stopScene();scene?.remove();scene=content.querySelector('.round-scene');
  if(scene){dialog.prepend(scene);stopScene=mountRoundScene(dialog,scene.querySelector('img'));}
  const entry=win.history?.state?.noorPage;
  const fileReturn=!rendered&&entry&&entry.href===win.location?.hash&&entry.fileReturn;
  const previousScroll=rendered?scroll.scrollTop:fileReturn?.caseScroll||0;
  scroll.replaceChildren(content);restoreFileDisclosures(scroll,fileReturn);scroll.scrollTop=previousScroll;rendered=html;
  panelGlass=scene?mountWorkflowPanelGlass(scene,scroll,casePhoto(index)):null;
 }
 function move(opening,done){
  finishMotion=done;
  motion.run({target:dialog,opening,from:coverage,immediate:quiet()||doc.hidden,
   paint(value,t,nativeClip){coverage=value;if(!nativeClip)dialog.style.clipPath=curtainClip(value);},
   finish(){finishMotion=null;done();}});
 }
 function syncMotion(){
  if(finishMotion&&(quiet()||doc.hidden))move(phase==='opening',finishMotion);
 }
 function opened(){setPhase('open');dialog.style.removeProperty('clip-path');}
 function release(restore){
  if(restore)until=Math.max(until,win.performance.now()+cooldownMs);
  motion.cancel();finishMotion=null;pending=null;coverage=0;
  setPhase('idle');dialog.hidden=true;
  if(dialog.open)dialog.close();
  syncLock();dialog.style.removeProperty('clip-path');
  panelGlass?.dispose();panelGlass=null;stopScene();scene?.remove();scene=null;stopScene=()=>{};
  scroll.replaceChildren();rendered='';
  if(restore){pin(index);trigger?.focus({preventScroll:true});}
  else origin=null;
  trigger=null;
 }
 function close({immediate=false,restore=true}={}){
  if(phase==='idle'){if(!restore)until=0;return;}
  if(immediate){until=restore?win.performance.now()+cooldownMs:0;release(restore);return;}
  if(phase==='closing')return;
  until=win.performance.now()+cooldownMs;
  setPhase('closing');pin(index);
  move(false,()=>release(restore));
 }
 function railReady(){
  if(!pending||phase!=='opening'||!cards[index].hasAttribute('data-workflow-photo-ready'))return;
  if(!['webgl','static'].includes(chapter.dataset.workflowMotion))return;
  const {content,html}=pending;pending=null;
  if(!origin){pin(index,true);origin=position();}
  measure();install(content,html);
  move(true,opened);
 }
 function request(i,content,html,opener,fromList){
  const picked=openingInput?.card===cards[i]?openingInput:null;
  openingInput=null;
  if(phase!=='idle'&&i===index){
   if(pending){Object.assign(pending,{content,html});railReady();return;}
   if(rendered!==html)install(content,html);
   if(phase==='closing'){until=0;setPhase('opening');move(true,opened);}
   return;
  }
  if(phase!=='idle')release(false);
  index=i;until=0;
  const fromCard=opener?.isConnected&&cards[index].contains(opener);
  trigger=fromCard?opener:cards[index].querySelector('.workflow-current-link');
  const entry=win.history?.state?.noorPage;
  const saved=entry?.href===win.location?.hash?entry?.workflowCase:null;
  const onCard=fromList&&cards[i].dataset.workflowCurrent==='true';
  origin=picked?.position||(onCard?position():saved);
  setPhase('opening');pin(index,true);
  dialog.style.clipPath=curtainClip(0);
  dialog.hidden=false;dialog.showModal();syncLock();dial.focus({preventScroll:true});
  pending={content,html};
  if(cards[i].hasAttribute('data-workflow-photo-ready'))railReady();
  else prepareScene(i).then(railReady);
 }
 const position=()=>({top:win.scrollY,width:win.innerWidth,height:win.innerHeight});
 const requestCase=e=>{
  const template=doc.createElement('template');template.innerHTML=e.detail.html;
  const content=template.content.querySelector('template[data-workflow-case]')?.content.firstElementChild;
  const i=content?cards.findIndex(c=>c.dataset.workflowCard===content.dataset.project):-1;
  if(i<0)return;
  e.preventDefault();request(i,content,content.outerHTML,e.detail.trigger,e.detail.fromList);
 };
 function dismiss(){if(phase==='closing'||phase==='idle')return;close();doc.dispatchEvent(new win.Event('noor:workflow-case-dismiss'));}
 const cancel=e=>{e.preventDefault();e.stopPropagation();dismiss();};
 const click=e=>{if(e.target===dialog||dial.contains(e.target)){e.preventDefault();dismiss();}};
 const leave=e=>close(e.detail?.toList?{}:{immediate:true,restore:false});
 function contain(e){
  if(!held()||e.ctrlKey)return;
  const other=e.target.closest?.('dialog[open]');
  if(other&&other!==dialog)return;
  if(phase==='open'&&scroll.contains(e.target)){
   if(e.type==='touchmove')return;
   const table=e.target.closest?.('.archive-table');
   if(Math.abs(e.deltaX)>Math.abs(e.deltaY)&&table&&table.scrollWidth>table.clientWidth)return;
   if(e.deltaY<0&&scroll.scrollTop>0||e.deltaY>0&&scroll.scrollTop+scroll.clientHeight<scroll.scrollHeight-1)return;
  }
  if(phase==='closing'||phase==='idle')until=Math.max(until,win.performance.now()+wheelQuietMs);
  if(e.cancelable)e.preventDefault();
  e.stopImmediatePropagation();
 }
 doc.addEventListener('visibilitychange',syncMotion);
 dialog.addEventListener('cancel',cancel);dialog.addEventListener('click',click);
 doc.addEventListener('noor:workflow-case',requestCase);doc.addEventListener('noor:workflow-case-leave',leave);
 return {
  get heldIndex(){return held()?index:null;},get releaseTime(){return until;},get isOpen(){return phase!=='idle';},
  originFor(cardIndex){return cardIndex===index?origin:null;},
  recordPick(card){openingInput={card,position:position()};},
  resumeCooldown(i,time,position){index=i;until=time;origin=position;syncInputGuard();},railReady,syncMotion,measure,close,
  dispose(){
   doc.removeEventListener('visibilitychange',syncMotion);
   doc.removeEventListener('noor:workflow-case',requestCase);doc.removeEventListener('noor:workflow-case-leave',leave);
   close({immediate:true,restore:false});syncInputGuard();stopText();dialog.remove();
  }
 };
}
