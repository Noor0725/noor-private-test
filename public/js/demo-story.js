import {CHAPTER_COUNT,PAGE_THEMES} from './page-theme-config.js';
import {WORKFLOW_HEADER_BG,focalStyle} from './workflow-backgrounds.js';
import {studyHeading,STUDY_CHAPTERS,editorialHeading} from './study-layout.js';
import {gsap} from './vendor/gsap-3.12.5/index.js';
import {ScrollTrigger} from './vendor/gsap-3.12.5/ScrollTrigger.js';
import {mountWorkflowGallery} from './workflow-gallery-motion.js';
import {chapterVideoMarkup,CHAPTER_VIDEOS} from './chapter-video.js';
if(typeof window!=='undefined')gsap.registerPlugin(ScrollTrigger);
export const demoTicker=gsap.ticker;
const copy={
 projects:[['PROJECTS'],'项目','PROJECTS FOR A BIGGER TOMORROW','从故事到世界，<br>在这里发生。'],
 artifacts:[['THE','COLLECTION'],'项目产物','THE COLLECTION','所有的过程，都将汇聚成可被保存的成果。'],
 workflows:[['STEP BY STEP'],'工作流','STEP BY STEP','从想法，到被看见的每一步，都有清晰的路径。'],
 library:[['SOURCE ARCHIVE'],'资料库','SOURCE ARCHIVE','接单来件、标准母版与定稿留档。智能体按单调取，终版自动归档。'],
 agents:[['WORKING','TOGETHER'],'智能体','WORKING TOGETHER','不同角色，一同创造更远的可能。'],
 activity:[['WORK IN TIME'],'活动记录','AUDIT TRAIL','智能体协同审计与时间轴追踪'],
 settings:[['MAKE','IT YOURS'],'设置','PREFERENCES','此刻，调整属于你的节奏。下一次，继续出发。']
};
export function workflowIntroMarkup(){
 return `<header class="workflow-intro" data-workflow-intro><div class="workflow-intro-background" aria-hidden="true"><img class="workflow-intro-desert" src="${WORKFLOW_HEADER_BG.src}" style="${focalStyle(WORKFLOW_HEADER_BG.focalPoint)}" alt="" loading="lazy"></div><div class="workflow-intro-copy demo-title"><p class="demo-eyebrow">${PAGE_THEMES.workflows.chapter} / ${CHAPTER_COUNT} — WORKFLOW PIPELINE</p><p class="demo-english chapter-display-title chapter-hero-title" aria-hidden="true">WORKFLOW</p><h2 id="stream-title-workflows" tabindex="-1">工作流</h2><p class="demo-description">追踪节点进度，查看当前产出与执行状态。</p></div></header>`;
}
export function demoHeading(id,index){
 const c=copy[id];if(!c)return '';
 if(id==='projects'||id==='library')return editorialHeading(id,index,c);
 if(STUDY_CHAPTERS.includes(id))return studyHeading(id,index,c);
 if(id==='workflows')return '<div class="workflow-rail-heading"><span data-workflow-position aria-label="当前项目位置"></span></div>'; 
 const media=id==='agents'?'<img src="/assets/motion/agents-source-original-still-20261029.png" width="3456" height="1948" alt="" loading="lazy" decoding="async">':chapterVideoMarkup(id);

 const background=`<div class="demo-media" data-stream-scene="${id}" style="--demo-media-ratio:${id==='agents'?'3456 / 1948':`1280 / ${CHAPTER_VIDEOS[id].height}`}"><div class="demo-parallax-media">${media}</div></div>`;
 return `<header class="demo-heading" data-demo-heading="${id}">${background}<div class="demo-shade" aria-hidden="true"></div><div class="demo-title"><p class="demo-eyebrow">${String(index+1).padStart(2,'0')} / ${CHAPTER_COUNT}${id==='projects'?'':' — '+c[2]}</p><p class="demo-english chapter-display-title chapter-hero-title" aria-hidden="true">${c[0].map(line=>`<span>${line}</span>`).join('')}</p><h2 id="stream-title-${id}" tabindex="-1">${c[1]}</h2><p class="demo-description">${c[3]}</p></div>${id==='settings'?'<div class="demo-setting-note"><p><strong>此刻</strong><span>让工具贴合你的习惯。</span></p><p><strong>下一次</strong><span>保留这份偏好，继续出发。</span></p></div>':''}</header>`;
}
// Exact scroll ranges from the supplied demo; no pinning and no video seeking.
// Decorative effects share the existing ticker; the browser owns wheel/touch scrolling.
export function mountDemoMotion(root,clock){
 const reduced=matchMedia('(prefers-reduced-motion: reduce)'),coarse=matchMedia('(pointer: coarse)');
 let context,dead=false,refreshFrame=0,nearby;
 const stopGallery=root.querySelector('[data-reference-workflow]')?()=>{}:mountWorkflowGallery(root,clock,{gsap,ScrollTrigger});
 function configure(){
  nearby?.disconnect();context?.revert();
  for(const media of root.querySelectorAll('.demo-parallax-media'))media.style.willChange='auto';
  const quiet=reduced.matches||document.documentElement.dataset.reducedMotion==='true';
  context=gsap.context(()=>{
   if(quiet)return;
   for(const section of root.querySelectorAll('.demo-chapter')){
    const media=section.querySelector('.demo-parallax-media');
    if(media)gsap.fromTo(media,{yPercent:-3,scale:1.08},{yPercent:3,scale:1,ease:'none',scrollTrigger:{trigger:section,start:'top bottom',end:'bottom top',scrub:true}});
    // Heading lines illuminate in the shared narrative clock without moving text.
   }
  },root);
  if(!quiet&&typeof IntersectionObserver!=='undefined'){nearby=new IntersectionObserver(items=>{for(const item of items){const media=item.target.querySelector('.demo-parallax-media');if(media)media.style.willChange=item.isIntersecting?'transform':'auto';}},{rootMargin:'50% 0px'});for(const section of root.querySelectorAll('.demo-chapter'))nearby.observe(section);}
  ScrollTrigger.refresh(true);clock.request();
 }
 const requestRefresh=()=>{cancelAnimationFrame(refreshFrame);refreshFrame=requestAnimationFrame(()=>{if(!dead&&!root.querySelector('[data-workflow-expanding=true]')){ScrollTrigger.refresh(true);clock.request();}});};
 const resize=new ResizeObserver(requestRefresh);resize.observe(root);
 const preferences=new MutationObserver(configure);preferences.observe(document.documentElement,{attributes:true,attributeFilter:['data-reduced-motion']});
 reduced.addEventListener('change',configure);coarse.addEventListener('change',configure);
 root.addEventListener('load',requestRefresh,true);root.addEventListener('loadedmetadata',requestRefresh,true);
 // ScrollTrigger already owns a native scroll listener. Calling update again
 // on every shared decorative tick repeated all trigger work, including idle
 // text-arrival frames. Lenis retains its own explicit update when applicable.
 configure();
 document.fonts?.ready.then(()=>{if(!dead)requestRefresh();});
 return()=>{stopGallery();dead=true;cancelAnimationFrame(refreshFrame);nearby?.disconnect();context?.revert();resize.disconnect();preferences.disconnect();reduced.removeEventListener('change',configure);coarse.removeEventListener('change',configure);root.removeEventListener('load',requestRefresh,true);root.removeEventListener('loadedmetadata',requestRefresh,true);};
}
