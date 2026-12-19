import {CHAPTER_COUNT} from './page-theme-config.js';
import {chapterVideoMarkup} from './chapter-video.js';
// Selected chapter compositions. One original film leads each selected gallery;
// supporting stills remain frames from that same chapter's film.
// A/B/C query variants remain available for comparison; the default is the chosen mix.
const candidate=new URLSearchParams(typeof location==='undefined'?'':location.search).get('study')?.toLowerCase();
const variant=['a','b','c','selected'].includes(candidate)?candidate:'selected';
if(typeof document!=='undefined')document.documentElement.dataset.study=variant;
export const STUDY_CHAPTERS=['artifacts','activity'];
const selectedVariants={projects:'a',artifacts:'c',activity:'b'};
export function studyVariantFor(id){return variant==='selected'?selectedVariants[id]||'':variant;}
const shotAlts={'artifacts-neon.jpg':'AFTERLAND 人物与霓虹招牌近景','artifacts-portrait.jpg':'AFTERLAND 原片中的人物正面近景'};
export function studyHeading(id,index,copy){
 if(id==='activity')return `<header class="demo-heading reference-activity-opening" data-demo-heading="activity"><div class="audit-heading-row"><div class="demo-title reference-activity-title"><p class="demo-eyebrow">${String(index+1).padStart(2,'0')} / ${CHAPTER_COUNT} — ${copy[2]}</p><p class="demo-english chapter-display-title chapter-hero-title" aria-hidden="true">${copy[0].map(line=>`<span>${line}</span>`).join('')}</p><h2 id="stream-title-activity" tabindex="-1">${copy[1]}</h2><p class="demo-description">${copy[3]}</p></div></div></header>`;

 if(id!=='artifacts')return '';
 const images=variant==='selected'?[null,'artifacts-portrait.jpg','artifacts-neon.jpg']:['artifacts-2.jpg'];
 const classes=['primary','secondary','tertiary'];
 const media=(file,n)=>file===null
  ? `<figure class="study-film study-primary"><div class="study-video">${chapterVideoMarkup(id)}</div></figure>`
  : `<figure class="study-film study-${classes[n]}"><img src="/assets/study-media/${file}" alt="${shotAlts[file]||'AFTERLAND'}，来自本章原视频真实画面" loading="eager" decoding="async"></figure>`;
 return `<header class="demo-heading study-heading" data-demo-heading="${id}" data-media-count="${images.length}"><div class="demo-title study-title"><p class="demo-eyebrow">${String(index+1).padStart(2,'0')} / ${CHAPTER_COUNT} — ${copy[2]}</p><p class="demo-english chapter-display-title chapter-hero-title" aria-hidden="true">${copy[0].map(line=>`<span>${line}</span>`).join('')}</p><h2 id="stream-title-${id}" tabindex="-1">${copy[1]}</h2><p class="demo-description">${copy[3]}</p></div><div class="study-gallery" data-media-count="${images.length}">${images.map(media).join('')}</div></header>`;
}

export function editorialHeading(id,index,copy){
 if(id==='projects')return `<header class="demo-heading editorial-heading" data-demo-heading="projects"><div class="demo-title"><p class="demo-english chapter-display-title chapter-hero-title" id="stream-title-projects" role="heading" aria-level="2" tabindex="-1"><span>${copy[0][0]}</span></p><p class="demo-eyebrow"><span>${String(index+1).padStart(2,'0')} / ${CHAPTER_COUNT}</span><span>${copy[2]}</span></p></div></header>`;
 const media=chapterVideoMarkup(id);
 const introduction=`<h2 id="stream-title-${id}" tabindex="-1">${copy[1]}</h2>${copy[3]?`<p class="demo-description">${copy[3]}</p>`:''}`;
 return `<header class="demo-heading editorial-heading" data-demo-heading="${id}"><div class="demo-title"><p class="demo-eyebrow"><span>${String(index+1).padStart(2,'0')} / ${CHAPTER_COUNT}</span><span>${copy[2]}</span></p><p class="demo-english chapter-display-title chapter-hero-title" aria-hidden="true">${copy[0].map(line=>`<span>${line}</span>`).join('')}</p>${introduction}</div><figure class="editorial-film" data-stream-scene="${id}">${media}</figure></header>`;
}
