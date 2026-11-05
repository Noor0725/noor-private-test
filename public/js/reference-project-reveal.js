import {gsap} from './vendor/gsap-3.12.5/index.js';
// Line-shaped blocks fill left-to-right, then clear left-to-right over fixed text.
// This is an entry reveal, not a scroll-scrub or a text translation.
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
 const show=()=>{played=true;completed.add(section);for(const {ink,cover}of rows){gsap.set(ink,{visibility:'visible'});gsap.set(cover,{scaleX:0});}};
 const play=()=>{if(dead||played)return;if(quiet()){show();return;}played=true;completed.add(section);const timeline=gsap.timeline({defaults:{ease:'power2.inOut'}});rows.forEach(({ink,cover},i)=>{const at=i*.17;timeline.set(cover,{transformOrigin:'left center',scaleX:0},at).to(cover,{scaleX:1,duration:.38},at).set(ink,{visibility:'visible'},at+.38).set(cover,{transformOrigin:'right center'},at+.38).to(cover,{scaleX:0,duration:.4},at+.4);});timelines.push(timeline);};
 for(const {ink,cover}of rows){gsap.set(ink,{visibility:'hidden'});gsap.set(cover,{scaleX:0});}
 if(quiet()||!win.IntersectionObserver)show();else{observer=new win.IntersectionObserver(entries=>{if(entries.some(entry=>entry.isIntersecting)){play();observer.disconnect();}},{threshold:.16});observer.observe(section);}
 const preference=()=>{if(quiet()){timelines.forEach(t=>t.kill());show();}};
 const prefs=new win.MutationObserver(preference);prefs.observe(root.ownerDocument.documentElement,{attributes:true,attributeFilter:['data-reduced-motion']});media.addEventListener('change',preference);
 return()=>{dead=true;observer?.disconnect();prefs.disconnect();media.removeEventListener('change',preference);timelines.forEach(t=>t.kill());for(const {row,ink}of rows)row.replaceWith(...ink.childNodes);};
}
