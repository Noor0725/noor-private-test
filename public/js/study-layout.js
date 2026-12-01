import {CHAPTER_COUNT} from './page-theme-config.js';
import {chapterVideoMarkup} from './chapter-video.js';
// Selected chapter compositions. One original film leads each selected gallery;
// supporting stills remain frames from that same chapter's film.
// A/B/C query variants remain available for comparison; the default is the chosen mix.
const candidate=new URLSearchParams(typeof location==='undefined'?'':location.search).get('study')?.toLowerCase();
const variant=['a','b','c','selected'].includes(candidate)?candidate:'selected';
if(typeof document!=='undefined')document.documentElement.dataset.study=variant;
export const STUDY_CHAPTERS=['projects','approvals','artifacts','activity'];
const selectedVariants={projects:'a',approvals:'b',artifacts:'c',activity:'b'};
export function studyVariantFor(id){return variant==='selected'?selectedVariants[id]||'':variant;}
const shots={projects:[1,2,3],approvals:[2],artifacts:[2],activity:[3,2,1]};
const titles={projects:'剧场群像',approvals:'幽蓝圆门背影',artifacts:'AFTERLAND',activity:'雪阶人物'};
const selectedShots={
 projects:['projects-1.jpg'],
 approvals:['approvals-2.jpg','approvals-hand.jpg','approvals-device.jpg'],
 artifacts:['artifacts-2.jpg','artifacts-portrait.jpg','artifacts-neon.jpg'],
 activity:['activity-3.jpg','activity-2.jpg','activity-1.jpg']
};
const shotAlts={'approvals-hand.jpg':'幽蓝原片中的白衣人物与手腕装置','approvals-device.jpg':'幽蓝原片中的手腕装置特写','artifacts-neon.jpg':'AFTERLAND 人物与霓虹招牌近景','artifacts-portrait.jpg':'AFTERLAND 原片中的人物正面近景'};
export function studyHeading(id,index,copy){
 if(id==='activity')return `<header class="demo-heading reference-activity-opening" data-demo-heading="activity"><div class="reference-activity-film" data-stream-scene="activity">${chapterVideoMarkup('activity')}</div><div class="audit-heading-row"><div class="demo-title reference-activity-title"><p class="demo-eyebrow">${String(index+1).padStart(2,'0')} / ${CHAPTER_COUNT} — ${copy[2]}</p><p class="demo-english chapter-display-title chapter-hero-title" aria-hidden="true">${copy[0].map(line=>`<span>${line}</span>`).join('')}</p><h2 id="stream-title-activity" tabindex="-1">${copy[1]}</h2><p class="demo-description">${copy[3]}</p></div></div></header>`;

 const images=variant==='selected'?selectedShots[id]:shots[id]?.map(frame=>`${id}-${frame}.jpg`);if(!images)return '';
 const classes=['primary','secondary','tertiary'];
 const media=(file,n)=>variant==='selected'&&n===0
  ? `<figure class="study-film study-primary${id==='projects'?' demo-media':''}"><div class="${id==='projects'?'demo-parallax-media':'study-video'}">${chapterVideoMarkup(id)}</div></figure>`
  : `<figure class="study-film study-${classes[n]}"><img src="/assets/study-media/${file}" alt="${shotAlts[file]||titles[id]}，来自本章原视频真实画面" loading="eager" decoding="async"></figure>`;
 return `<header class="demo-heading study-heading" data-demo-heading="${id}" data-media-count="${images.length}"><div class="demo-title study-title"><p class="demo-eyebrow">${String(index+1).padStart(2,'0')} / ${CHAPTER_COUNT} — ${copy[2]}</p><p class="demo-english chapter-display-title chapter-hero-title" aria-hidden="true">${copy[0].map(line=>`<span>${line}</span>`).join('')}</p><h2 id="stream-title-${id}" tabindex="-1">${copy[1]}</h2><p class="demo-description">${copy[3]}</p></div><div class="study-gallery" data-media-count="${images.length}">${images.map(media).join('')}</div></header>`;
}

// The two individually reviewed exceptions keep rectangular source media.
export function editorialHeading(id,index,copy){
 // The selected project frame is the existing original-film poster. Keep it
 // outside the video controller so scrolling or global play cannot replace it.
 const media=id==='agents'?'<img src="/assets/motion/agents-source-original-still-20261029.png" width="3456" height="1948" alt="" loading="lazy" decoding="async">':chapterVideoMarkup(id);
 if(id==='projects')return `<header class="demo-heading editorial-heading" data-demo-heading="projects"><div class="demo-title"><p class="demo-english chapter-display-title chapter-hero-title" id="stream-title-projects" role="heading" aria-level="2" tabindex="-1"><span>${copy[0][0]}</span></p><p class="demo-eyebrow"><span>${String(index+1).padStart(2,'0')} / ${CHAPTER_COUNT}</span><span>${copy[2]}</span></p></div></header>`;
 const titleAttributes=id==='projects'?'id="stream-title-projects" role="heading" aria-level="2" tabindex="-1"':'aria-hidden="true"';
 const introduction=id==='projects'?'':`<h2 id="stream-title-${id}" tabindex="-1">${copy[1]}</h2><p class="demo-description">${copy[3]}</p>`;
 return `<header class="demo-heading editorial-heading" data-demo-heading="${id}"><div class="demo-title"><p class="demo-eyebrow"><span>${String(index+1).padStart(2,'0')} / ${CHAPTER_COUNT}</span><span>${copy[2]}</span></p><p class="demo-english chapter-display-title chapter-hero-title" ${titleAttributes}>${copy[0].map(line=>`<span>${line}</span>`).join('')}</p>${introduction}</div><figure class="editorial-film" data-stream-scene="${id}">${media}</figure></header>`;
}
