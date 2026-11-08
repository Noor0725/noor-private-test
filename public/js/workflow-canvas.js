import {gsap} from './vendor/gsap-3.12.5/index.js';
import {ScrollTrigger} from './vendor/gsap-3.12.5/ScrollTrigger.js';
if(typeof window!=='undefined')gsap.registerPlugin(ScrollTrigger);
const openDetails=new Set();

// Native page scrolling and natural document height own the reading experience.
export function mountWorkflowCanvas(root,clock,{onProject=()=>{}}={}){
 const chapter=root.querySelector('#chapter-workflows'),canvas=chapter?.querySelector('[data-workflow-canvas]');
 if(!chapter||!canvas)return()=>{};
 const view=root.ownerDocument.defaultView,html=root.ownerDocument.documentElement;
 const pills=[...canvas.querySelectorAll('[data-workflow-select]')],panels=[...canvas.querySelectorAll('[data-workflow-panel]')];
 const reduced=view.matchMedia('(prefers-reduced-motion: reduce)');
 for(const button of canvas.querySelectorAll('[data-workflow-detail-toggle]')){
  const id=button.getAttribute('aria-controls'),detail=root.ownerDocument.getElementById(id);
  if(openDetails.has(id)||button.getAttribute('aria-expanded')==='true'){
   openDetails.add(id);button.setAttribute('aria-expanded','true');detail.dataset.open='true';detail.inert=false;
  }
 }
 let context,frame=0,settleFrame=0,settleTimer=0,disposed=false;
 const refresh=()=>{view.cancelAnimationFrame(frame);frame=view.requestAnimationFrame(()=>{if(!disposed){ScrollTrigger.refresh();clock?.request();}});};
 const settle=()=>{view.clearTimeout(settleTimer);view.cancelAnimationFrame(settleFrame);settleFrame=view.requestAnimationFrame(()=>{if(disposed)return;ScrollTrigger.refresh();clock?.request();settleFrame=view.requestAnimationFrame(()=>{delete chapter.dataset.workflowExpanding;});});};
 function select(pill){
  const id=pill.dataset.workflowSelect;if(!panels.some(panel=>panel.dataset.workflowPanel===id))return;
  for(const button of pills){const active=button===pill;button.setAttribute('aria-selected',String(active));button.tabIndex=active?0:-1;}
  for(const panel of panels)panel.hidden=panel.dataset.workflowPanel!==id;
  onProject(id);refresh();
 }
 function click(event){
  const pill=event.target.closest('[data-workflow-select]');
  if(pill&&canvas.contains(pill)){select(pill);return;}
  const button=event.target.closest('[data-workflow-detail-toggle]');if(!button||!canvas.contains(button))return;
  const detail=root.ownerDocument.getElementById(button.getAttribute('aria-controls'));if(!detail)return;
  const open=button.getAttribute('aria-expanded')!=='true';button.setAttribute('aria-expanded',String(open));
  chapter.dataset.workflowExpanding='true';view.clearTimeout(settleTimer);view.cancelAnimationFrame(settleFrame);
  detail.dataset.open=String(open);detail.inert=!open;
  if(open)openDetails.add(detail.id);else openDetails.delete(detail.id);
  if(reduced.matches||html.dataset.reducedMotion==='true')settle();
  else settleTimer=view.setTimeout(settle,480);
 }
 function keydown(event){
  const pill=event.target.closest('[data-workflow-select]');if(!pill)return;
  const index=pills.indexOf(pill),last=pills.length-1;
  const next=event.key==='ArrowRight'?(index+1)%pills.length:event.key==='ArrowLeft'?(index+last)%pills.length:event.key==='Home'?0:event.key==='End'?last:-1;
  if(next<0)return;event.preventDefault();select(pills[next]);pills[next].focus({preventScroll:true});
 }
 const transition=event=>{if(event.propertyName==='grid-template-rows')settle();};
 function configure(){
  context?.revert();
  context=gsap.context(()=>{
   if(reduced.matches||html.dataset.reducedMotion==='true')return;
   for(const frame of chapter.querySelectorAll('.workflow-cinema-frame')){
    const distance=Number(frame.dataset.speed)*280;
    gsap.fromTo(frame,{y:-distance},{y:distance,ease:'none',scrollTrigger:{trigger:chapter.querySelector('.workflow-canvas-heading'),start:'top bottom',end:'bottom top',scrub:true,invalidateOnRefresh:true}});
   }
   gsap.fromTo(chapter.querySelector('.workflow-contours'),{y:-24},{y:32,ease:'none',scrollTrigger:{trigger:chapter,start:'top bottom',end:'bottom top',scrub:true}});
   gsap.fromTo(chapter.querySelector('.workflow-ambient-melt'),{opacity:0},{opacity:.3,ease:'none',scrollTrigger:{trigger:chapter,start:'bottom bottom',end:'bottom top',scrub:true}});
  },chapter);refresh();
 }
 const visible=new view.IntersectionObserver(entries=>{chapter.dataset.workflowVisible=String(entries[0].isIntersecting);},{rootMargin:'20% 0px'});visible.observe(chapter);
 const preference=new view.MutationObserver(configure);preference.observe(html,{attributes:true,attributeFilter:['data-reduced-motion']});
 canvas.addEventListener('click',click);canvas.addEventListener('keydown',keydown);canvas.addEventListener('transitionend',transition);
 chapter.addEventListener('load',refresh,true);reduced.addEventListener('change',configure);
 configure();
 return()=>{disposed=true;view.cancelAnimationFrame(frame);view.cancelAnimationFrame(settleFrame);view.clearTimeout(settleTimer);context?.revert();visible.disconnect();preference.disconnect();canvas.removeEventListener('click',click);canvas.removeEventListener('keydown',keydown);canvas.removeEventListener('transitionend',transition);chapter.removeEventListener('load',refresh,true);reduced.removeEventListener('change',configure);delete chapter.dataset.workflowVisible;delete chapter.dataset.workflowExpanding;};
}
