import {LANDO_EXPO} from './interaction-motion.js';
import {motionQuiet} from './chapter-refinements.js';
export function mountProjectDisclosure(root,follow=()=>{}){
 const section=root.querySelector('#chapter-projects'),toggle=section?.querySelector('[data-projects-toggle]'),extra=section?.querySelector('.night-project-extra');
 if(!toggle||!extra)return()=>{};
 const doc=root.ownerDocument,win=doc.defaultView,animations=[];let timer;
 function settle(open){extra.classList.toggle('is-expanded',open);extra.inert=!open;extra.setAttribute('aria-hidden',String(!open));toggle.setAttribute('aria-expanded',String(open));toggle.textContent=open?'收起其余项目 ↑':`展开全部${toggle.dataset.total}个项目（还有${toggle.dataset.extra}项） ↓`;section.dataset.projectsExpanded=String(open);}
 settle(section.dataset.projectsExpanded==='true');
 function click(){
  const open=toggle.getAttribute('aria-expanded')!=='true';
  for(const animation of animations)animation.cancel();animations.length=0;win.clearTimeout(timer);
  if(!open&&extra.contains(doc.activeElement))toggle.focus({preventScroll:true});
  doc.documentElement.dataset.disclosureAnimating='true';settle(open);
  if(open&&!motionQuiet(doc))for(const [i,row]of [...extra.querySelectorAll('.night-project-row')].entries())animations.push(row.animate([{opacity:0,transform:'translate3d(0,10px,0)'},{opacity:1,transform:'translate3d(0,0,0)'}],{delay:i*45,duration:280,easing:LANDO_EXPO,fill:'backwards'}));
  follow(section,extra,open);
  timer=win.setTimeout(()=>{delete doc.documentElement.dataset.disclosureAnimating;},motionQuiet(doc)?0:520);
 }
 toggle.addEventListener('click',click);
 return()=>{toggle.removeEventListener('click',click);win.clearTimeout(timer);delete doc.documentElement.dataset.disclosureAnimating;for(const a of animations)a.cancel();};
}
