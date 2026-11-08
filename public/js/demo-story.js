import {studyHeading,STUDY_CHAPTERS,editorialHeading} from './study-layout.js';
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
 agents:[['WORKING','TOGETHER'],'智能体','WORKING TOGETHER','不同角色，一同创造更远的可能。'],
 activity:[['WORK','IN TIME'],'活动记录','AUDIT TRAIL','每一次推进，都让想法更接近完成。'],
 settings:[['MAKE','IT YOURS'],'设置','PREFERENCES','此刻，调整属于你的节奏。下一次，继续出发。']
};
function workflowGalleryMarkup(){
 const contours=Array.from({length:15},(_,i)=>`<path d="M ${-180+i*19} -80 C ${410+i*26} ${80+i*12}, ${230+i*9} ${440+i*14}, ${720+i*15} ${260+i*22} S ${1320+i*20} ${490+i*11}, ${1670+i*17} 960"/>`).join('');
 const stills=[['01','光中的侧影','.13'],['02','月下水面','-.09'],['03','落日与行者','.2']];
 return `<div class="workflow-contours" aria-hidden="true"><svg viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" fill="none" stroke="currentColor" stroke-width="1">${contours}</svg></div><div class="workflow-chapter-melt" aria-hidden="true"></div><div class="workflow-ambient-melt" aria-hidden="true"></div><header class="demo-heading workflow-canvas-heading" data-demo-heading="workflows"><div class="workflow-canvas-title"><p class="workflow-eyebrow">05 / 09 — STEP BY STEP</p><h2 id="stream-title-workflows" tabindex="-1">STEP BY STEP</h2><p class="workflow-chinese-title">工作流</p><p class="workflow-lead">从想法，到被看见的每一步，<br>都有清晰的路径。</p><svg class="workflow-signature" viewBox="0 0 270 55" fill="none" aria-hidden="true"><path d="M7 33C49 21 79 5 88 9C97 14 52 39 43 38C26 36 94 21 127 20C144 19 122 34 112 36C104 36 138 13 153 14C165 14 151 29 141 32C133 34 167 19 174 21C181 24 171 29 174 30C193 31 218 17 261 13M100 46C146 35 196 30 251 33" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></div><div class="workflow-cinema" aria-label="光影剧照">${stills.map(([id,alt,speed])=>`<figure class="workflow-cinema-frame workflow-cinema-${id}" data-speed="${speed}"><img class="workflow-cinema-glow" src="/assets/motion/workflow-scene-${id}.jpeg" alt="" aria-hidden="true" width="1536" height="707" loading="lazy" decoding="async"><div class="workflow-cinema-crop"><img src="/assets/motion/workflow-scene-${id}.jpeg" alt="${alt}" width="1536" height="707" loading="lazy" decoding="async"></div></figure>`).join('')}</div></header>`;
}
export function demoHeading(id,index){
 const c=copy[id];if(!c)return '';
 if(id==='projects'||id==='library')return editorialHeading(id,index,c);
 if(STUDY_CHAPTERS.includes(id))return studyHeading(id,index,c);
 if(id==='workflows')return workflowGalleryMarkup();
 const media=id==='agents'?'<img src="/assets/motion/agents-source-original-still-20261029.png" width="3456" height="1948" alt="" loading="lazy" decoding="async">':chapterVideoMarkup(id);

 const background=`<div class="demo-media" data-stream-scene="${id}" style="--demo-media-ratio:${id==='agents'?'3456 / 1948':`1280 / ${CHAPTER_VIDEOS[id].height}`}"><div class="demo-parallax-media">${media}</div></div>`;
 return `<header class="demo-heading" data-demo-heading="${id}">${background}<div class="demo-shade" aria-hidden="true"></div><div class="demo-title"><p class="demo-eyebrow">${String(index+1).padStart(2,'0')} / 09${id==='projects'?'':' — '+c[2]}</p><p class="demo-english chapter-display-title chapter-hero-title" aria-hidden="true">${c[0].map(line=>`<span>${line}</span>`).join('')}</p><h2 id="stream-title-${id}" tabindex="-1">${c[1]}</h2><p class="demo-description">${c[3]}</p></div>${id==='settings'?'<div class="demo-setting-note"><p><strong>此刻</strong><span>让工具贴合你的习惯。</span></p><p><strong>下一次</strong><span>保留这份偏好，继续出发。</span></p></div>':''}</header>`;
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
    const title=section.querySelector('.demo-title'),media=section.querySelector('.demo-parallax-media');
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
 const unsubscribe=clock.subscribe(()=>ScrollTrigger.update());configure();
 document.fonts?.ready.then(()=>{if(!dead)requestRefresh();});
 return()=>{stopGallery();dead=true;cancelAnimationFrame(refreshFrame);unsubscribe();nearby?.disconnect();context?.revert();resize.disconnect();preferences.disconnect();reduced.removeEventListener('change',configure);coarse.removeEventListener('change',configure);root.removeEventListener('load',requestRefresh,true);root.removeEventListener('loadedmetadata',requestRefresh,true);};
}
