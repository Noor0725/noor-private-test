import {createScrollGeometry} from './scroll-geometry.js';
import {chapterVideoMarkup} from './chapter-video.js';
import {createMotionStyleBatch} from './motion-style-batch.js';

// 2026-10-28: use the selected enhanced real videos for both workflow and activity.
// AI comparison images remain on disk only; no active scene references them.
export const NIGHT_AI_STILLS=Object.freeze({});
function nightSceneMedia(id){
 const still=NIGHT_AI_STILLS[id];
 if(!still)return chapterVideoMarkup(id);
 return `<figure class="night-ai-still" data-ai-still="${id}" aria-describedby="night-media-note-${id}"><img src="/assets/night-ai/${still.file}" width="${still.width}" height="${still.height}" alt="${still.alt}" decoding="async" loading="lazy"></figure>`;
}

// Local night study. The same records/actions remain below the moving scene.
// Motion changes image framing, never video time or form/control geometry.
const copy={
 projects:{en:['PROJECTS'],zh:'项目',note:'从故事到世界，\n在这里发生。',style:'portal'},
 approvals:{en:['YOUR','DECISION'],zh:'待我审批',note:'看清材料，留下你的决定。',style:'decision'},
 artifacts:{en:['THE','COLLECTION'],zh:'项目产物',note:'所有的过程，\n都将聚成为被保存的成果。',style:'collection'},
 workflows:{en:['STEP BY STEP'],zh:'工作流',note:'从想法，到被看见的每一步，\n都有清晰的路径。',style:'process'},
 library:{en:['SOURCE BOOK'],zh:'资料库',note:'灵感、素材与文档，\n在这里沉淀，也在这里启发新的创作。',style:'source'},
 activity:{en:['WORK','IN TIME'],zh:'活动记录',note:'每一次推进，\n都让想法更接近完成。',style:'record'},
 settings:{en:['MAKE','IT YOURS'],zh:'设置',note:'此刻，调整属于你的节奏。\n下一次，继续出发。',style:'settings'}
};
export function nightSceneHeading(id,index){
 if(id==='agents')return `<header class="night-agent-scene" data-night-scene="agents" data-video-scroll-region>
  <div class="night-agent-film" data-stream-scene="agents"><img class="night-agent-original-still" src="/assets/motion/agents-source-original-still-20261029.png" width="3456" height="1948" alt="" decoding="async" loading="lazy"></div>
  <div class="night-agent-shade" aria-hidden="true"></div>
  <div class="night-agent-heading"><p class="night-agent-english" aria-hidden="true"><span>WORKING</span><span>TOGETHER</span></p><h2 id="stream-title-agents" tabindex="-1">智能体</h2><p class="night-agent-intro">不同角色 · 一同创造更远的可能</p></div>
 </header>`;
 const c=copy[id];if(!c)return '';const still=NIGHT_AI_STILLS[id];
 return `<header class="night-scene night-scene-${c.style}" data-night-scene="${id}"${still?' data-night-media-kind="ai-still"':''} data-video-scroll-region>
  <div class="night-scene-sticky">
   <div class="night-film" data-stream-scene="${id}">${nightSceneMedia(id)}</div>
   <div class="night-scene-shade" aria-hidden="true"></div>
   <div class="night-scene-copy"><p class="night-chapter-index">${String(index+1).padStart(2,'0')} / 09</p><p class="night-scene-english" aria-hidden="true">${c.en.map(line=>`<span>${line}</span>`).join('')}</p><h2 id="stream-title-${id}" tabindex="-1">${c.zh}</h2><p class="night-scene-description">${c.note.replaceAll('\n','<br>')}</p></div>
   ${still?`<p class="night-media-caption" id="night-media-note-${id}">AI 静图 · 滚动视差</p>`:''}
   <span class="night-scene-rule" aria-hidden="true"></span>
  </div>
 </header>`;
}
export function mountNightScenes(root,clock){
 const scenes=[...root.querySelectorAll('[data-night-scene]')];
 const agents=[...root.querySelectorAll('.night-agent-entry')],lines=[...root.querySelectorAll('.night-step,.night-event-timeline')];
 const reduce=matchMedia('(prefers-reduced-motion: reduce)');let frame=0;const makeBatch=createMotionStyleBatch();
 const geometry=createScrollGeometry([...scenes,...agents,...lines],{request:()=>schedule()});
 const update=()=>{frame=0;if(document.documentElement.dataset.inspectorOpen==='true')return;const scrollY=window.scrollY;geometry.measure(scrollY);const h=innerHeight||800,batch=makeBatch();const quiet=reduce.matches||document.documentElement.dataset.reducedMotion==='true';
  for(const scene of scenes){const r=geometry.rect(scene,scrollY);if(r.bottom<0||r.top>h)continue;
   const p=quiet?1:Math.max(0,Math.min(1,(h*.35-r.top)/Math.max(h*.25,r.height-h*.7)));
   const settled=scene.matches(':focus-within')||scene.dataset.held==='true';
   const reveal=quiet?1:Math.max(0,Math.min(1,(h*.92-r.top)/(h*.46)));
   if(!settled){batch.set(scene,'--title-reveal',reveal.toFixed(4));batch.set(scene,'--title-lag',Math.max(0,Math.min(1,(reveal-.16)/.84)).toFixed(4));}
   batch.set(scene,'--scene-progress',p.toFixed(4));
   if(!settled){batch.set(scene,'--scene-scale',quiet?'1':(1.07-.07*p).toFixed(4));batch.set(scene,'--scene-aperture',quiet?'0%':`${(1-p)*12}%`);batch.set(scene,'--scene-pan',quiet?'0px':`${(1-p)*58}px`);}
  }
  agents.forEach((card,i)=>{if(card.matches(':hover,:focus-within')||card.dataset.motionHeld==='true')return;const r=geometry.rect(card,scrollY),p=Math.max(0,Math.min(1,(h-r.top)/(h+r.height)));batch.set(card.querySelector('.night-agent-image>img')||card,'--agent-image-drift',`${quiet?0:(p-.5)*(i===1?-42:54)}px`);});
  lines.forEach(line=>{const r=geometry.rect(line,scrollY),p=quiet?1:Math.max(0,Math.min(1,(h*.8-r.top)/Math.max(1,r.height)));batch.set(line,'--path-reveal',p.toFixed(4));});
  batch.flush();
 };
 const schedule=()=>{if(clock){clock.request();return;}if(!frame)frame=requestAnimationFrame(update);};
 const hold=e=>{const s=e.target.closest('[data-night-scene]');if(s)s.dataset.held='true';const card=e.target.closest('.night-agent-entry');if(card)card.dataset.motionHeld='true';};
 const disclosureSelector='.night-tools,.night-library-actions';
 const closeDisclosure=(d,focus=false)=>{d.open=false;if(focus)d.querySelector('summary')?.focus({preventScroll:true});};
 const disclosureKey=e=>{if(e.key!=='Escape')return;const d=e.target.closest(disclosureSelector);if(d?.open){e.preventDefault();closeDisclosure(d,true);}};
 const disclosureClick=e=>{const d=e.target.closest(disclosureSelector);if(d&&e.target.closest('a,button'))closeDisclosure(d,true);};
 const disclosureOutside=e=>{for(const d of root.querySelectorAll(disclosureSelector))if(d.open&&!d.contains(e.target))closeDisclosure(d);};
 root.addEventListener('keydown',disclosureKey);root.addEventListener('click',disclosureClick);document.addEventListener('pointerdown',disclosureOutside);
 const preferences=new MutationObserver(()=>{geometry.invalidate();schedule();});preferences.observe(document.documentElement,{attributes:true,attributeFilter:['data-reduced-motion','data-inspector-open']});
 const unsubscribe=clock?.subscribe(update);if(!clock)addEventListener('scroll',schedule,{passive:true});addEventListener('resize',schedule,{passive:true});reduce.addEventListener('change',schedule);root.addEventListener('pointerdown',hold,true);update();
 return()=>{unsubscribe?.();cancelAnimationFrame(frame);removeEventListener('scroll',schedule);removeEventListener('resize',schedule);reduce.removeEventListener('change',schedule);root.removeEventListener('pointerdown',hold,true);preferences.disconnect();geometry.dispose();root.removeEventListener('keydown',disclosureKey);root.removeEventListener('click',disclosureClick);document.removeEventListener('pointerdown',disclosureOutside);};
}
