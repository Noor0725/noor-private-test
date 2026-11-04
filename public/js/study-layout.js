import {chapterVideoMarkup} from './chapter-video.js';
// One editorial composition replaces the retired A/B/C and circular studies.
if(typeof document!=='undefined')document.documentElement.dataset.study='editorial';
export const STUDY_CHAPTERS=['projects','approvals','artifacts','activity'];
export function studyVariantFor(){return 'editorial';}
export function editorialHeading(id,index,copy){
 const media=id==='agents'?'<img src="/assets/motion/agents-source-original-still-20261029.png" width="3456" height="1948" alt="" loading="lazy" decoding="async">':chapterVideoMarkup(id);
 return `<header class="demo-heading editorial-heading" data-demo-heading="${id}"><div class="demo-title"><p class="demo-eyebrow"><span>${String(index+1).padStart(2,'0')} / 09</span><span>${copy[2]}</span></p><p class="demo-english chapter-display-title" aria-hidden="true">${copy[0].map(line=>`<span>${line}</span>`).join('')}</p><h2 id="stream-title-${id}" tabindex="-1">${copy[1]}</h2><p class="demo-description">${copy[3]}</p></div><figure class="editorial-film" data-stream-scene="${id}">${media}</figure></header>`;
}
export const studyHeading=editorialHeading;
