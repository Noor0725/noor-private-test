import {personalSignatureMarkup} from './personal-signature.js';
import {chapterVideoMarkup} from './chapter-video.js';
// Restore the reference opening without replacing the current route lifecycle.
export function editorialOpening({pending='—',inProgress='—'}={}){
 return `<header class="narrative-opening" data-narrative-opening data-video-scroll-region>
  <div class="narrative-opening-sticky">
   <svg class="opening-terrain" viewBox="0 0 1600 1000" fill="none" aria-hidden="true"><g stroke="currentColor" stroke-width=".7">${Array.from({length:9},(_,i)=>`<ellipse cx="900" cy="470" rx="${210+i*58}" ry="${90+i*42}" transform="rotate(-22 900 470)"/>`).join('')}</g></svg>
   <div class="narrative-backtype" aria-hidden="true"><span class="opening-type-control chapter-display-title chapter-hero-title"><i class="opening-type-loop"><i>BE JOYFUL IN HOPE&nbsp; </i><i>BE JOYFUL IN HOPE&nbsp; </i></i></span><strong class="opening-type-archive chapter-display-title chapter-hero-title"><i class="opening-type-loop"><i>PATIENT IN AFFLICTION&nbsp; </i><i>PATIENT IN AFFLICTION&nbsp; </i></i></strong></div>
   <div class="narrative-opening-title stream-chapter-heading"><h2 id="stream-title-overview" tabindex="-1">总览</h2><p>AGENTS / PROJECTS</p></div>
   <div class="narrative-hero-film stream-chapter-art" data-stream-scene="overview"><div class="opening-film-plane">${chapterVideoMarkup('overview')}<div class="opening-slices" aria-hidden="true"><i></i><i></i></div><div class="opening-edge-pixels" aria-hidden="true">${Array.from({length:16},(_,i)=>`<i style="--pixel:${i};--px:${i%4};--py:${Math.floor(i/4)}"></i>`).join('')}</div><div class="opening-crosshairs" aria-hidden="true"><i>+</i><i>+</i><i>+</i><i>+</i></div>${personalSignatureMarkup()}</div></div>
   <div class="opening-scroll-readout" aria-hidden="true"><span data-opening-velocity>SCROLL // 000.0 PX/S</span><span data-opening-frame>SCROLL FRAME // 001—084</span></div>
   <div class="opening-footer">
    <div class="opening-focus"><span class="opening-focus-label" lang="en">IN FOCUS</span>
     <div class="opening-focus-stats">
      <a href="#/projects?${new URLSearchParams({status:'待我审批'})}"><b data-opening-count="pending">${pending}</b><span>待审阅</span></a>
      <span aria-hidden="true">·</span>
      <a href="#/projects?${new URLSearchParams({status:'协作中'})}"><b data-opening-count="in-progress">${inProgress}</b><span>协作中</span></a>
     </div>
    </div>
    <button type="button" class="opening-footer-toggle" data-action="open-control" aria-label="展开中控台" aria-controls="control-screen" aria-expanded="false"><svg viewBox="0 0 18 8" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M.75.75 9 7.375 17.25.75"/></svg></button>
    <div class="opening-signoff" lang="en"><span>NOOR</span><p>BE STILL IN FAITH.<br>BE STEADFAST IN ACTION.</p></div>
   </div>
  </div>
 </header>`;
}
