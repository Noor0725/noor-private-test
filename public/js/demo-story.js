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
 const stills=[['workflow-scene-02.jpeg','双月海面'],['workflow-scene-03.jpeg','红日剪影'],['workflows-source-hq-20261028.jpg','日食旋涡中的人物'],['workflow-scene-01.jpeg','暖橙侧影']];
 return `<div class="workflow-contours" aria-hidden="true"><svg viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" fill="none" stroke="currentColor" stroke-width="1">${contours}</svg></div><div class="workflow-ambient-melt" aria-hidden="true"></div><div class="workflow-cinema-layer" aria-label="四张电影剧照"><div class="workflow-cinema-rail">${stills.map(([src,alt],i)=>`<figure class="workflow-cinema-frame workflow-cinema-${i+1}" data-speed="0.45"><img class="workflow-cinema-glow" src="/assets/motion/${src}" alt="" aria-hidden="true" loading="lazy" decoding="async"><div class="workflow-cinema-crop"><img src="/assets/motion/${src}" alt="${alt}" loading="lazy" decoding="async"></div></figure>`).join('')}</div></div>`;
}
export function workflowIntroMarkup(projects=[]){
 const escape=value=>String(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
 return `<header class="workflow-intro" data-workflow-intro><p class="workflow-eyebrow">05 / 09 — STEP BY STEP</p><div class="workflow-intro-type"><h2 id="stream-title-workflows" tabindex="-1">STEP BY STEP</h2><p class="workflow-intro-chinese">工作流</p><div class="workflow-project-index" aria-label="工作流所有项目">${projects.map((p,i)=>`<span class="workflow-index-name workflow-index-name-${i%3}" data-workflow-index="${escape(p.id)}">${escape(p.name)}</span>`).join('')}</div></div><p class="workflow-intro-lead">从想法，到被看见的每一步，都有清晰的路径。</p></header>`;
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
