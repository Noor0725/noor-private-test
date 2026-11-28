import {personalSignatureMarkup} from './personal-signature.js';
import {chapterVideoMarkup} from './chapter-video.js';
// Restore the reference opening without replacing the current route lifecycle.
export function editorialOpening(v){
 return `<header class="narrative-opening" data-narrative-opening data-video-scroll-region>
  <div class="narrative-opening-sticky">
   <svg class="opening-terrain" viewBox="0 0 1600 1000" fill="none" aria-hidden="true"><g stroke="currentColor" stroke-width=".7">${Array.from({length:9},(_,i)=>`<ellipse cx="900" cy="470" rx="${210+i*58}" ry="${90+i*42}" transform="rotate(-22 900 470)"/>`).join('')}</g></svg>
   <div class="narrative-backtype" aria-hidden="true"><span class="opening-type-control chapter-display-title chapter-hero-title"><i class="opening-type-loop"><i>BE JOYFUL IN HOPE&nbsp; </i><i>BE JOYFUL IN HOPE&nbsp; </i></i></span><strong class="opening-type-archive chapter-display-title chapter-hero-title"><i class="opening-type-loop"><i>PATIENT IN AFFLICTION&nbsp; </i><i>PATIENT IN AFFLICTION&nbsp; </i></i></strong></div>
   <div class="narrative-opening-title stream-chapter-heading"><h2 id="stream-title-overview" tabindex="-1">总览</h2><p>AGENTS / PROJECTS</p></div>
   <div class="narrative-hero-film stream-chapter-art" data-stream-scene="overview"><div class="opening-film-plane">${chapterVideoMarkup('overview')}<div class="opening-slices" aria-hidden="true"><i></i><i></i></div><div class="opening-edge-pixels" aria-hidden="true">${Array.from({length:16},(_,i)=>`<i style="--pixel:${i};--px:${i%4};--py:${Math.floor(i/4)}"></i>`).join('')}</div><div class="opening-crosshairs" aria-hidden="true"><i>+</i><i>+</i><i>+</i><i>+</i></div>${personalSignatureMarkup()}</div></div>
   <div class="opening-scroll-readout" aria-hidden="true"><span data-opening-velocity>SCROLL // 000.0 PX/S</span><span data-opening-frame>SCROLL FRAME // 001—084</span></div>
   <div class="narrative-now"><span class="narrative-now-label">此刻 / IN FOCUS</span><a href="#/approvals"><strong${String(v.c.pending)==='1'?' class="optical-one"':''}>${v.c.pending}</strong><span>项待我审批</span></a><a href="#/projects"><b${String(v.c.projects)==='1'?' class="optical-one"':''}>${v.c.projects}</b><span>个项目</span></a></div>
   <div class="narrative-opening-note"><span>NOOR</span><p>BE STILL IN FAITH.<br>BE STEADFAST IN ACTION.</p><a href="#/projects">查看项目</a></div>
   <button type="button" class="narrative-scroll-note hud-toggle" data-action="toggle-control-hud" aria-expanded="false" aria-controls="control-hud" aria-label="展开中控屏"><span>PROJECTS</span><svg viewBox="0 0 24 12" aria-hidden="true"><path d="M2 2l10 8 10-8"/></svg></button>
  </div>
 </header>`;
}
