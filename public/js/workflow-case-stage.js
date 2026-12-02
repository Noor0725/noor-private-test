import {mountReferenceTextMotion} from './reference-text-motion.js';
import {mountRoundScene} from './round-scene.js';
import {mountWorkflowPanelGlass} from './workflow-glass.js';

const enterMs=360,exitMs=240,cooldownMs=320,wheelQuietMs=140;

export function mountWorkflowCaseStage({chapter,cards,quiet,pin,syncLock,casePhoto}){
 const doc=chapter.ownerDocument,win=doc.defaultView;
 const dialog=doc.createElement('dialog');
 dialog.id='workflow-case-dialog';dialog.className='workflow-case-dialog';dialog.hidden=true;
 dialog.setAttribute('aria-labelledby','workflow-case-title');
 const scroll=doc.createElement('div');scroll.className='workflow-case-scroll';
 const dial=doc.createElement('button');
 dial.type='button';dial.className='workflow-dial';dial.setAttribute('aria-label','关闭项目详情');
 dial.innerHTML='<span class="workflow-dial-ring" aria-hidden="true"><span class="workflow-dial-x"></span></span>';
 dialog.append(scroll,dial);doc.body.append(dialog);
 const stopText=mountReferenceTextMotion(dialog);
 let index=0,phase='idle',trigger=null,until=0,fadeFrame=0,stopScene=()=>{},scene=null,panelGlass=null,rendered='';
 const held=()=>phase!=='idle'||win.performance.now()<until;
 let guardTimer=0,openingInput=null;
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
  const previousScroll=rendered?scroll.scrollTop:0;
  scroll.replaceChildren(content);scroll.scrollTop=previousScroll;rendered=html;
  panelGlass=scene?mountWorkflowPanelGlass(scene,scroll,casePhoto(index)):null;
 }
 function cancelFade(){win.cancelAnimationFrame(fadeFrame);fadeFrame=0;}
 function fade(detailFrom,opening,started,done){
  cancelFade();
  const detailTo=opening?1:0;
  const duration=opening?enterMs:exitMs;
  // The dialog includes the photograph. Fade that composite over the intact
  // card so overlapping glass never exposes extra light midway through.
  chapter.style.setProperty('--workflow-rail-opacity','1');
  const tick=()=>{
   const fraction=quiet()?1:Math.min(1,(win.performance.now()-started)/duration);
   dialog.style.opacity=String(detailFrom+(detailTo-detailFrom)*(1-Math.pow(1-fraction,3)));
   if(fraction===1){
    if(opening)chapter.style.setProperty('--workflow-rail-opacity','0');
    fadeFrame=0;done();
   }
   else fadeFrame=win.requestAnimationFrame(tick);
  };
  dialog.style.opacity=String(detailFrom);
  if(quiet())tick();else fadeFrame=win.requestAnimationFrame(tick);
 }
 function release(restore){
  if(restore)until=Math.max(until,win.performance.now()+cooldownMs);
  cancelFade();setPhase('idle');dialog.hidden=true;
  if(dialog.open)dialog.close();
  syncLock();chapter.style.removeProperty('--workflow-rail-opacity');dialog.style.removeProperty('opacity');
  panelGlass?.dispose();panelGlass=null;stopScene();scene?.remove();scene=null;stopScene=()=>{};
  scroll.replaceChildren();rendered='';
  if(restore){pin(index);trigger?.focus({preventScroll:true});}
  trigger=null;
 }
 function close({immediate=false,restore=true}={}){
  const started=win.performance.now();
  if(phase==='idle'){if(!restore)until=0;return;}
  if(immediate){until=restore?win.performance.now()+cooldownMs:0;release(restore);return;}
  if(phase==='closing')return;
  until=win.performance.now()+cooldownMs;
  const detail=Number(win.getComputedStyle(dialog).opacity);
  setPhase('closing');pin(index);
  fade(detail,false,started,()=>release(true));
 }
 function request(i,content,html,opener){
  const started=openingInput?.card===cards[i]?openingInput.at:win.performance.now();
  openingInput=null;
  if((phase==='open'||phase==='opening')&&i===index){
   if(rendered!==html)install(content,html);
   return;
  }
  if(phase!=='idle')release(false);
  index=i;until=0;
  const fromCard=opener?.isConnected&&cards[index].contains(opener);
  trigger=fromCard?opener:cards[index].querySelector('.workflow-current-link');
  setPhase('opening');pin(index,true);install(content,html);measure();
  dialog.hidden=false;dialog.showModal();panelGlass?.measure();syncLock();dial.focus({preventScroll:true});
  // Direct links and a remounted reader are already on the selected project.
  if(!fromCard){dialog.style.opacity='1';chapter.style.setProperty('--workflow-rail-opacity','0');setPhase('open');return;}
  fade(.32,true,started,()=>setPhase('open'));
 }
 const requestCase=e=>{
  const template=doc.createElement('template');template.innerHTML=e.detail.html;
  const content=template.content.querySelector('template[data-workflow-case]')?.content.firstElementChild;
  const i=content?cards.findIndex(c=>c.dataset.workflowCard===content.dataset.project):-1;
  if(i<0)return;
  e.preventDefault();request(i,content,content.outerHTML,e.detail.trigger);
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
 dialog.addEventListener('cancel',cancel);dialog.addEventListener('click',click);
 doc.addEventListener('noor:workflow-case',requestCase);doc.addEventListener('noor:workflow-case-leave',leave);
 return {
  get heldIndex(){return held()?index:null;},get releaseTime(){return until;},get isOpen(){return phase!=='idle';},
  recordPick(card){openingInput={card,at:win.performance.now()};},
  resumeCooldown(i,time){index=i;until=time;syncInputGuard();},measure,close,
  dispose(){
   doc.removeEventListener('noor:workflow-case',requestCase);doc.removeEventListener('noor:workflow-case-leave',leave);
   close({immediate:true,restore:false});syncInputGuard();stopText();dialog.remove();
  }
 };
}
