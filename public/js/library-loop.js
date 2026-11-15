import {createVerticalLoop} from './library-loop-engine.js';
import {libraryLoopItems,libraryLoopEligible} from './library-loop-view.js';

// View state only. Workspace records and file access stay with the existing app.
const positions=new Map();
export function mountLibraryLoop(root,d,q,rerender){
 // Category back has an explicit destination. The legacy route sanitizer can
 // discard a history parent when it removes an empty project filter.
 const back=root.querySelector('.noor-detail-nav [data-detail-return]');
 if(back){back.removeAttribute('data-detail-return');back.dataset.noorRoute='#/library';}
 const media=matchMedia('(prefers-reduced-motion: reduce)');
 const change=()=>rerender();media.addEventListener('change',change);
 const host=root.querySelector('.library-loop');
 if(!host||!libraryLoopEligible(d,q))return ()=>media.removeEventListener('change',change);
 const container=host.querySelector('.vloop__scrolling-container'),content=host.querySelector('.vloop__scrolling-content'),cadre=host.querySelector('.vloop__cadre');
 const items=libraryLoopItems(d,q),key=JSON.stringify([document.documentElement.dataset.projectSource,q.get('type'),q.get('project'),q.get('q'),items.map(x=>x.link)]);
 let api=null,active=null,index=0,disposed=false,startY=0,moved=false;
 root.classList.add('has-library-loop');
 const start=()=>{
  if(disposed||api||document.hidden)return;
  api=createVerticalLoop({container,content,cadre,items,initialPosition:positions.get(key)||0,onActive:link=>{
   active?.setAttribute('aria-selected','false');active=link;index=Number(link.dataset.index);
   link.setAttribute('aria-selected','true');container.setAttribute('aria-activedescendant',link.id);cadre.setAttribute('aria-label',items[index].text+' · 预览');
  }});
  content.querySelectorAll('a').forEach((link,i)=>{link.id='library-loop-item-'+i;link.setAttribute('aria-selected','false');});
 };
 const stop=()=>{if(!api)return;positions.set(key,api.position());if(positions.size>12)positions.delete(positions.keys().next().value);api.destroy();api=null;active=null;container.removeAttribute('aria-activedescendant');};
 const visibility=()=>document.hidden?stop():start();
 const keydown=event=>{
  if(event.target!==container||!api)return;
  if(['ArrowDown','ArrowUp','Home','End','PageDown','PageUp'].includes(event.key)){
   event.preventDefault();index=event.key==='Home'?0:event.key==='End'?items.length-1:index+({ArrowDown:1,ArrowUp:-1,PageDown:3,PageUp:-3}[event.key]);
   index=(index%items.length+items.length)%items.length;api.select(index);
  }else if((event.key==='Enter'||event.key===' ')&&active){event.preventDefault();active.click();}
 };
 const touchstart=e=>{startY=e.touches[0]?.clientY||0;moved=false;};
 const touchmove=e=>{if(Math.abs((e.touches[0]?.clientY||0)-startY)>8)moved=true;};
 // Capture at document level before the app's route listener sees a drag click.
 const click=e=>{if(!container.contains(e.target))return;if(moved){e.preventDefault();e.stopImmediatePropagation();moved=false;}};
 document.addEventListener('visibilitychange',visibility);window.addEventListener('click',click,true);
 container.addEventListener('keydown',keydown);container.addEventListener('touchstart',touchstart,{passive:true});container.addEventListener('touchmove',touchmove,{passive:true});
 start();
 return ()=>{disposed=true;stop();root.classList.remove('has-library-loop');media.removeEventListener('change',change);document.removeEventListener('visibilitychange',visibility);window.removeEventListener('click',click,true);container.removeEventListener('keydown',keydown);container.removeEventListener('touchstart',touchstart);container.removeEventListener('touchmove',touchmove);};
}
