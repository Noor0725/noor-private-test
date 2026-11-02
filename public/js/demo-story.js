import {gsap} from './vendor/gsap-3.12.5/index.js';
import {ScrollTrigger} from './vendor/gsap-3.12.5/ScrollTrigger.js';
import {mountWorkflowGallery} from './workflow-gallery-motion.js';
import {chapterVideoMarkup,CHAPTER_VIDEOS} from './chapter-video.js';
if(typeof window!=='undefined')gsap.registerPlugin(ScrollTrigger);
export const demoTicker=gsap.ticker;
const copy={
 projects:[['PROJECTS'],'项目','PROJECTS FOR A BIGGER TOMORROW','从故事到世界，<br>在这里发生。'],
 approvals:[['YOUR','DECISION'],'待我审批','HUMAN IN THE LOOP','核对版本，再审批。看清材料，留下你的决定。'],
 artifacts:[['THE','COLLECTION'],'项目产物','THE COLLECTION','所有的过程，都将汇聚成可被保存的成果。'],
 workflows:[['STEP BY STEP'],'工作流','STEP BY STEP','从想法，到被看见的每一步，都有清晰的路径。'],
 library:[['SOURCE BOOK'],'资料库','SOURCE BOOK','灵感、素材与文档，在这里沉淀，也在这里启发新的创作。'],
 agents:[['WORKING','TOGETHER'],'智能体','WORKING TOGETHER','三种智能，一同创造更远的可能。'],
 activity:[['WORK','IN TIME'],'活动记录','AUDIT TRAIL','每一次推进，都让想法更接近完成。'],
 settings:[['MAKE','IT YOURS'],'设置','PREFERENCES','此刻，调整属于你的节奏。下一次，继续出发。']
};
function workflowGalleryMarkup(){
 const grid='<div class="workflow-reveal-grid" aria-hidden="true">'+Array.from({length:16},()=>'<i></i>').join('')+'</div>';
 const depths=[.18,.08,.12,.05];
 const scenes=[1,2,3,4].map((n,i)=>`<div class="workflow-scene workflow-scene-${n}" data-depth="${depths[i]}" style="--float-duration:${4+i*.65}s"><div class="workflow-motion-shell"><div class="workflow-scene-frame ${n===4?'workflow-original-film':''}"><div class="workflow-scene-content">${n===4?chapterVideoMarkup('workflows'):`<img src="/assets/motion/workflow-scene-0${n}.jpeg" alt="" loading="lazy" decoding="async">`}</div>${grid}</div></div></div>`).join('');
 return `<header class="demo-heading workflow-gallery" data-demo-heading="workflows"><div class="workflow-gallery-canvas">${scenes}</div><div class="demo-title workflow-gallery-title"><p class="demo-eyebrow">05 / 09 — STEP BY STEP</p><p class="demo-english" aria-hidden="true"><span>STEP BY STEP</span></p><h2 id="stream-title-workflows" tabindex="-1">工作流</h2><p class="demo-description">从想法，到被看见的每一步，都有清晰的路径。</p></div></header>`;
}
export function demoHeading(id,index){
 const c=copy[id];if(!c)return '';
 if(id==='workflows')return workflowGalleryMarkup();
 const media=id==='agents'?'<img src="/assets/motion/agents-source-original-still-20261029.png" width="3456" height="1948" alt="" loading="lazy" decoding="async">':chapterVideoMarkup(id);
 const ring=id==='projects'?`<svg class="project-orbit" viewBox="0 0 100 100" aria-hidden="true"><defs><path id="project-orbit-path" d="M50,2 a48,48 0 1,1 -.01,0"/></defs><text><textPath href="#project-orbit-path" textLength="296" lengthAdjust="spacing">NOOR / PROJECTS FOR A BIGGER TOMORROW / STORIES IN PROGRESS / </textPath></text></svg>`:'';
 const background=`<div class="demo-media" data-stream-scene="${id}" style="--demo-media-ratio:${id==='agents'?'3456 / 1948':`1280 / ${CHAPTER_VIDEOS[id].height}`}"><div class="demo-parallax-media">${media}</div>${ring}</div>`;
 return `<header class="demo-heading" data-demo-heading="${id}">${background}<div class="demo-shade" aria-hidden="true"></div>${id==='projects'?'<div class="demo-project-brand" aria-hidden="true"><span>NOOR</span><span>PROJECTS<br>FOR A<br>BIGGER TOMORROW</span></div>':''}<div class="demo-title"><p class="demo-eyebrow">${String(index+1).padStart(2,'0')} / 09 — ${c[2]}</p><p class="demo-english" aria-hidden="true">${c[0].map(line=>`<span>${line}</span>`).join('')}</p><h2 id="stream-title-${id}" tabindex="-1">${c[1]}</h2><p class="demo-description">${c[3]}</p>${id==='projects'?'<div class="project-contour-meta"><span data-project-count>PROJECTS / —</span><span data-project-pending>AWAITING REVIEW / —</span><span>STORIES IN PROGRESS</span></div>':''}</div>${id==='settings'?'<div class="demo-setting-note"><p><strong>此刻</strong><span>让工具贴合你的习惯。</span></p><p><strong>下一次</strong><span>保留这份偏好，继续出发。</span></p></div>':''}</header>`;
}
// Exact scroll ranges from the supplied demo; no pinning and no video seeking.
// The existing Lenis clock is driven by this same GSAP ticker, not another engine.
export function mountDemoMotion(root,clock){
 const reduced=matchMedia('(prefers-reduced-motion: reduce)'),coarse=matchMedia('(pointer: coarse)');
 let context,dead=false,refreshFrame=0,nearby;
 const stopGallery=mountWorkflowGallery(root,clock,{gsap,ScrollTrigger});
 function configure(){
  nearby?.disconnect();context?.revert();
  for(const media of root.querySelectorAll('.demo-parallax-media'))media.style.willChange='auto';
  const quiet=reduced.matches||document.documentElement.dataset.reducedMotion==='true';
  context=gsap.context(()=>{
   if(quiet)return;
   for(const section of root.querySelectorAll('.demo-chapter')){
    const title=section.querySelector('.demo-title'),media=section.querySelector('.demo-parallax-media');
    if(media)gsap.fromTo(media,{yPercent:-3,scale:1.08},{yPercent:3,scale:1,ease:'none',scrollTrigger:{trigger:section,start:'top bottom',end:'bottom top',scrub:true}});
    if(title&&!section.matches('.stream-layout-workflows'))gsap.fromTo(title,{y:50,opacity:.25},{y:-25,opacity:1,ease:'none',scrollTrigger:{trigger:section,start:'top 85%',end:'center center',scrub:true}});
   }
  },root);
  if(!quiet&&typeof IntersectionObserver!=='undefined'){nearby=new IntersectionObserver(items=>{for(const item of items){const media=item.target.querySelector('.demo-parallax-media');if(media)media.style.willChange=item.isIntersecting?'transform':'auto';}},{rootMargin:'50% 0px'});for(const section of root.querySelectorAll('.demo-chapter'))nearby.observe(section);}
  ScrollTrigger.refresh(true);clock.request();
 }
 const requestRefresh=()=>{cancelAnimationFrame(refreshFrame);refreshFrame=requestAnimationFrame(()=>{if(!dead){ScrollTrigger.refresh(true);clock.request();}});};
 const resize=new ResizeObserver(requestRefresh);resize.observe(root);
 const preferences=new MutationObserver(configure);preferences.observe(document.documentElement,{attributes:true,attributeFilter:['data-reduced-motion']});
 reduced.addEventListener('change',configure);coarse.addEventListener('change',configure);
 root.addEventListener('load',requestRefresh,true);root.addEventListener('loadedmetadata',requestRefresh,true);
 const unsubscribe=clock.subscribe(()=>ScrollTrigger.update());configure();
 document.fonts?.ready.then(()=>{if(!dead)requestRefresh();});
 return()=>{stopGallery();dead=true;cancelAnimationFrame(refreshFrame);unsubscribe();nearby?.disconnect();context?.revert();resize.disconnect();preferences.disconnect();reduced.removeEventListener('change',configure);coarse.removeEventListener('change',configure);root.removeEventListener('load',requestRefresh,true);root.removeEventListener('loadedmetadata',requestRefresh,true);};
}
