import {projectApertureAt,projectAperturePath} from './project-aperture-geometry.js';
let apertureSequence=0;
// A single, measured ellipse clips the image and draws the rim and type.
// Nothing here reads the playback time or starts a video/animation callback.
export function mountProjectAperture(section){
 const aperture=section?.querySelector('.demo-media'),image=aperture?.querySelector('.demo-parallax-media');
 if(!aperture||!image)return()=>{};
 const doc=section.ownerDocument,win=doc.defaultView,id='project-aperture-'+(++apertureSequence);
 const ns='http://www.w3.org/2000/svg',svg=doc.createElementNS(ns,'svg');
 svg.classList.add('project-adaptive-edge');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');
 svg.innerHTML=`<defs><path id="${id}"/></defs><use class="project-edge-shadow" href="#${id}"/><use class="project-edge-metal" href="#${id}"/><use class="project-edge-highlight" href="#${id}"/><text class="project-perimeter-type" dy="-7"><textPath href="#${id}" startOffset="0"></textPath></text>`;
 const path=svg.querySelector('path'),text=svg.querySelector('textPath');
 text.textContent=Array(8).fill('STORIES IN PROGRESS · NOOR PROJECTS · ').join('');
 aperture.append(svg);section.dataset.apertureAdaptive='stable';
 let width=0,height=0,dead=false,resizeFrame=0;
 function measure(){
  if(dead)return;
  const box=aperture.getBoundingClientRect(),nextWidth=aperture.offsetWidth||box.width,nextHeight=aperture.offsetHeight||box.height;
  if(!nextWidth||!nextHeight||nextWidth===width&&nextHeight===height)return;
  width=nextWidth;height=nextHeight;
  const d=projectAperturePath(projectApertureAt(),width,height);
  svg.setAttribute('viewBox',`0 0 ${width} ${height}`);path.setAttribute('d',d);image.style.clipPath=`path('${d}')`;
 }
 const resize=new win.ResizeObserver(()=>{win.cancelAnimationFrame(resizeFrame);resizeFrame=win.requestAnimationFrame(measure);});resize.observe(aperture);
 measure();
 return()=>{dead=true;win.cancelAnimationFrame(resizeFrame);resize.disconnect();svg.remove();image.style.removeProperty('clip-path');delete section.dataset.apertureAdaptive;};
}
// Keep the theatre fixed. Only the ledger rules and rows have an entrance.
export function animateProjectOculus(section,{gsap}){
 const ledger=section.querySelector('.night-project-ledger');if(!ledger)return;
 const rules=[...ledger.querySelectorAll('.night-project-columns,.night-project-ledger>.night-project-row')];
 const rows=[...ledger.querySelectorAll(':scope>.night-project-row')];
 const reveal=gsap.timeline({scrollTrigger:{trigger:ledger,start:'top 96%',once:true}});
 reveal.fromTo(rules,{'--project-rule-scale':0},{'--project-rule-scale':1,duration:.5,stagger:.045,ease:'power2.out'});
 reveal.fromTo(rows,{y:14,opacity:0,force3D:true},{y:0,opacity:1,force3D:true,duration:.46,stagger:.07,ease:'power4.out',clearProps:'transform,opacity'},.22);
}
