import {projectApertureAt,projectAperturePath} from './project-aperture-geometry.js';
let apertureSequence=0;
// The video, edge and text share one native-ratio canvas and one measured path.
// Video callbacks stop when paused/offscreen; this adds no perpetual RAF loop.
export function mountProjectAperture(section){
 const aperture=section?.querySelector('.demo-media'),image=aperture?.querySelector('.demo-parallax-media'),video=aperture?.querySelector('video');
 if(!aperture||!image||!video)return()=>{};
 const doc=section.ownerDocument,win=doc.defaultView,id='project-aperture-'+(++apertureSequence);
 const ns='http://www.w3.org/2000/svg',svg=doc.createElementNS(ns,'svg');
 svg.classList.add('project-adaptive-edge');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');
 svg.innerHTML=`<defs><path id="${id}"/></defs><use class="project-edge-shadow" href="#${id}"/><use class="project-edge-metal" href="#${id}"/><use class="project-edge-highlight" href="#${id}"/><text class="project-perimeter-type" dy="-6"><textPath href="#${id}"></textPath></text>`;
 const path=svg.querySelector('path'),text=svg.querySelector('textPath');
 text.textContent=Array(8).fill('STORIES IN PROGRESS · NOOR PROJECTS · ').join('');
 aperture.append(svg);section.dataset.apertureAdaptive='true';
 let width=0,height=0,frame=null,dead=false,lastPath='',lastOffset='',resizeFrame=0;
 const reduced=win.matchMedia('(prefers-reduced-motion: reduce)');
 const quiet=()=>reduced.matches||doc.documentElement.dataset.reducedMotion==='true';
 function render(time=video.currentTime){
  if(dead||!width||!height)return;
  const shape=projectApertureAt(time),d=projectAperturePath(shape,width,height);
  if(d!==lastPath){path.setAttribute('d',d);image.style.clipPath=`path('${d}')`;lastPath=d;}
  const offset=quiet()?'0':String(-shape.time*28);
  if(offset!==lastOffset){text.setAttribute('startOffset',offset);lastOffset=offset;}
  section.dataset.aperturePhase=String(Math.round(shape.time*1000));
 }
 function measure(){
  if(dead)return;const box=aperture.getBoundingClientRect();
  // offsetWidth/Height exclude the parent scroll lens transform.
  width=aperture.offsetWidth||box.width;height=aperture.offsetHeight||box.height;
  svg.setAttribute('viewBox',`0 0 ${width} ${height}`);lastPath='';render();
 }
 function stopFrame(){if(frame!==null&&video.cancelVideoFrameCallback)video.cancelVideoFrameCallback(frame);frame=null;}
 function nextFrame(){
  if(dead||video.paused||video.ended||!video.requestVideoFrameCallback)return;
  stopFrame();frame=video.requestVideoFrameCallback((_,meta)=>{frame=null;render(meta.mediaTime);nextFrame();});
 }
 const onPlay=()=>{render();nextFrame();};
 const onStop=()=>{stopFrame();render();};
 const onSeek=()=>{render();nextFrame();};
 const onTime=()=>{if(!video.requestVideoFrameCallback||video.paused||video.ended)render();};
 const metadata=()=>{if(video.videoWidth&&video.videoHeight)aperture.style.setProperty('--aperture-ratio',`${video.videoWidth} / ${video.videoHeight}`);measure();};
 const resize=new win.ResizeObserver(()=>{win.cancelAnimationFrame(resizeFrame);resizeFrame=win.requestAnimationFrame(measure);});resize.observe(aperture);
 const preferences=new win.MutationObserver(()=>render());preferences.observe(doc.documentElement,{attributes:true,attributeFilter:['data-reduced-motion']});
 for(const event of ['loadedmetadata','loadeddata'])video.addEventListener(event,metadata);
 video.addEventListener('play',onPlay);video.addEventListener('pause',onStop);video.addEventListener('ended',onStop);video.addEventListener('timeupdate',onTime);video.addEventListener('seeked',onSeek);reduced.addEventListener('change',onTime);
 metadata();if(!video.paused)nextFrame();
 return()=>{dead=true;stopFrame();win.cancelAnimationFrame(resizeFrame);resize.disconnect();preferences.disconnect();svg.remove();image.style.removeProperty('clip-path');aperture.style.removeProperty('--aperture-ratio');delete section.dataset.apertureAdaptive;delete section.dataset.aperturePhase;for(const event of ['loadedmetadata','loadeddata'])video.removeEventListener(event,metadata);video.removeEventListener('play',onPlay);video.removeEventListener('pause',onStop);video.removeEventListener('ended',onStop);video.removeEventListener('timeupdate',onTime);video.removeEventListener('seeked',onSeek);reduced.removeEventListener('change',onTime);};
}
// A bounded lens move, using the existing GSAP/Lenis clock. Never seek the video.
export function animateProjectOculus(section,{gsap,coarse=false}){
 const aperture=section.querySelector('.demo-media'),image=section.querySelector('.demo-parallax-media');
 if(aperture&&image&&!coarse){
  const range={trigger:section,start:'top 95%',end:'top top',scrub:true};
  gsap.fromTo(aperture,{scale:.88,force3D:true},{scale:1,force3D:true,ease:'none',scrollTrigger:{...range}});
  // The inner image must not move independently of its shared clipping path.
 }
 const ledger=section.querySelector('.night-project-ledger');if(!ledger)return;
 const rules=[...ledger.querySelectorAll('.night-project-columns,.night-project-ledger>.night-project-row')];
 const rows=[...ledger.querySelectorAll(':scope>.night-project-row')];
 const reveal=gsap.timeline({scrollTrigger:{trigger:ledger,start:'top 96%',once:true}});
 reveal.fromTo(rules,{'--project-rule-scale':0},{'--project-rule-scale':1,duration:.5,stagger:.045,ease:'power2.out'});
 reveal.fromTo(rows,{y:14,opacity:0,force3D:true},{y:0,opacity:1,force3D:true,duration:.46,stagger:.07,ease:'power4.out',clearProps:'transform,opacity'},.22);
}
