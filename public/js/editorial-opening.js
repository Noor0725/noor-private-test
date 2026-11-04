import {chapterVideoMarkup} from './chapter-video.js';
// The landing is ordinary document flow. Media remains the existing source and
// controller, and its geometry never moves while someone is watching it.
export function editorialOpening(v){
 return `<header class="narrative-opening editorial-opening" data-narrative-opening data-video-scroll-region>
  <div class="narrative-opening-sticky">
   <div class="editorial-opening-copy"><p class="demo-eyebrow"><span>01 / 09</span><span>PERSONAL WORKSPACE</span></p><p class="editorial-wordmark chapter-display-title" aria-hidden="true">NOOR</p><div class="editorial-opening-caption"><h2 id="stream-title-overview" tabindex="-1">项目、材料与下一步。</h2><p>在这里，继续。</p></div></div>
   <div class="narrative-hero-film stream-chapter-art" data-stream-scene="overview"><div class="opening-film-plane">${chapterVideoMarkup('overview')}</div></div>
   <div class="editorial-opening-footer"><span class="narrative-now-label">此刻 / IN FOCUS</span><div class="narrative-now"><a href="#/approvals"><strong>${v.c.pending}</strong><span>项待我审批 <i aria-hidden="true">↗</i></span></a><a href="#/projects"><b>${v.c.projects}</b><span>个项目 <i aria-hidden="true">↗</i></span></a></div><a class="editorial-continue" href="#/projects">查看项目 <span aria-hidden="true">↗</span></a></div>
  </div>
 </header>`;
}
