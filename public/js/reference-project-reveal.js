import {gsap} from './vendor/gsap-3.12.5/index.js';
// A restrained, clipped rise reveals each existing line once.
const completed=new WeakSet();
export function mountReferenceProjectReveal(root){
 const section=root.querySelector('#chapter-projects .demo-title');if(!section||completed.has(section))return()=>{};
 const win=root.ownerDocument.defaultView,media=win.matchMedia('(prefers-reduced-motion: reduce)');
 const rows=[],timelines=[];let observer,dead=false,played=false;
 for(const target of section.querySelectorAll('.demo-english>span,h2,.demo-description')){
  const nodes=[...target.childNodes],chunks=[[]];
  for(const node of nodes){if(node.nodeName==='BR')chunks.push([]);else chunks.at(-1).push(node);}
  target.replaceChildren();
  chunks.forEach((chunk,i)=>{if(i)target.append(root.ownerDocument.createElement('br'));const row=root.ownerDocument.createElement('span'),ink=root.ownerDocument.createElement('span'),cover=root.ownerDocument.createElement('i');row.className='reference-wipe-line';ink.className='reference-wipe-ink';cover.className='reference-wipe-cover';cover.setAttribute('aria-hidden','true');ink.append(...chunk);row.append(ink,cover);target.append(row);rows.push({row,ink,cover});});
 }
 const quiet=()=>media.matches||root.ownerDocument.documentElement.dataset.reducedMotion==='true';
 const show=()=>{played=true;completed.add(section);for(const {ink}of rows)gsap.set(ink,{visibility:'visible',opacity:1,yPercent:0});};
 const play=()=>{if(dead||played)return;if(quiet()){show();return;}played=true;completed.add(section);const timeline=gsap.timeline({defaults:{ease:'power3.out'}});rows.forEach(({ink},i)=>{timeline.fromTo(ink,{visibility:'visible',opacity:0,yPercent:24},{opacity:1,yPercent:0,duration:.78},i*.08);});timelines.push(timeline);};
 for(const {ink,cover}of rows){gsap.set(ink,{visibility:'hidden'});cover.hidden=true;}

 if(quiet()||!win.IntersectionObserver)show();else{observer=new win.IntersectionObserver(entries=>{if(entries.some(entry=>entry.isIntersecting)){play();observer.disconnect();}},{threshold:.16});observer.observe(section);}
 const preference=()=>{if(quiet()){timelines.forEach(t=>t.kill());show();}};
 const prefs=new win.MutationObserver(preference);prefs.observe(root.ownerDocument.documentElement,{attributes:true,attributeFilter:['data-reduced-motion']});media.addEventListener('change',preference);
 return()=>{dead=true;observer?.disconnect();prefs.disconnect();media.removeEventListener('change',preference);timelines.forEach(t=>t.kill());for(const {row,ink}of rows)row.replaceWith(...ink.childNodes);};
}
