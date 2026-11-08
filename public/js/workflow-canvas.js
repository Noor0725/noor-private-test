import {gsap} from './vendor/gsap-3.12.5/index.js';
import {ScrollTrigger} from './vendor/gsap-3.12.5/ScrollTrigger.js';
import Lenis from './vendor/lenis-1.3.27/lenis.mjs';
if(typeof window!=='undefined')gsap.registerPlugin(ScrollTrigger);
const clamp=x=>Math.max(0,Math.min(1,x));
// Integrate a velocity ramp so entrance, cruise and arrival share a tangent.
// The last 15% belongs to the colour melt and release, not an empty rail.
export function workflowJourneyTravel(progress){
 const p=clamp(progress),a=.12,b=.73,end=.85,area=.73;
 if(p<a)return p*p/(2*a*area);
 if(p<b)return(a/2+p-a)/area;
 if(p<end)return 1-(end-p)*(end-p)/(2*(end-b)*area);
 return 1;
}
export function workflowJourneyProgress(travel){
 const x=clamp(travel);let lo=0,hi=.85;
 for(let i=0;i<40;i++){const mid=(lo+hi)/2;if(workflowJourneyTravel(mid)<x)lo=mid;else hi=mid;}
 return (lo+hi)/2;
}
export function mountWorkflowCanvas(root,clock,{onProject=()=>{}}={}){
 const chapter=root.querySelector('#chapter-workflows'),stage=chapter?.querySelector('[data-workflow-pin]');
 const scrollSpace=chapter?.querySelector('[data-workflow-scroll]');
 const journey=stage?.querySelector('[data-workflow-journey]'),track=journey?.querySelector('.workflow-rail');
 if(!chapter||!stage)return()=>{};
 if(!journey||!track){chapter.dataset.workflowMotion='static';return()=>{delete chapter.dataset.workflowMotion;};}
 const doc=root.ownerDocument,win=doc.defaultView,html=doc.documentElement;
 const cards=[...track.querySelectorAll('[data-workflow-card]')];
 const media=stage.querySelector('.workflow-cinema-rail'),frames=[...stage.querySelectorAll('.workflow-cinema-frame')];
 const reduced=win.matchMedia('(prefers-reduced-motion: reduce)'),dialog=doc.querySelector('#detail-dialog');
 let context,lenis,trigger,timeline,raf,refreshFrame=0,dead=false,distance=0,selected='',locked=false;
 const driver={progress:0},setX=gsap.quickSetter(track,'x','px'),setMediaX=gsap.quickSetter(media,'x','px');
 const frameY=frames.map(frame=>gsap.quickSetter(frame,'y','px'));
 const setMelt=gsap.quickSetter(stage.querySelector('.workflow-ambient-melt'),'opacity');
 const setContours=gsap.quickSetter(stage.querySelector('.workflow-contours'),'x','px');
 function measure(){
  distance=Math.max(0,track.scrollWidth-journey.clientWidth);
  // Reserve the fully expanded height even while folded: toggling never moves
  // the track, and the image band remains above every project's content.
  const trackTop=track.getBoundingClientRect().top;
  const expandedHeight=Math.max(...cards.map(card=>{
   const fold=card.querySelector('.workflow-fold'),inner=card.querySelector('.workflow-fold-inner');
   return card.getBoundingClientRect().height-fold.getBoundingClientRect().height+inner.scrollHeight+card.getBoundingClientRect().top-trackTop;
  }));
  const projectTop=Math.max(64,Math.min(win.innerHeight*.44,win.innerHeight-expandedHeight-24));
  stage.style.setProperty('--workflow-project-top',projectTop+'px');
  stage.style.setProperty('--workflow-media-space',Math.max(24,projectTop-32)+'px');
  // Spread the resized stills across the same 0.45x horizontal journey.
  const mediaStyle=win.getComputedStyle(media),padding=parseFloat(mediaStyle.paddingLeft)+parseFloat(mediaStyle.paddingRight);
  const widths=frames.reduce((sum,frame)=>sum+frame.getBoundingClientRect().width,0);
  media.style.gap=Math.max(win.innerWidth*.04,(win.innerWidth+distance*.45-padding-widths)/Math.max(1,frames.length-1))+'px';
  lenis?.resize();
 }
 function focusCard(id){
  const isDrawer=Boolean(dialog?.open&&dialog.dataset.inspectorPage==='workflows');
  for(const card of cards)card.dataset.workflowFocused=String(isDrawer&&card.dataset.workflowCard===id);
 }
 function paint(){
  const p=driver.progress,travel=workflowJourneyTravel(p),x=distance*travel;
  setX(-x);setMediaX(-x*.45);setContours(-travel*44);
  frames.forEach((_,i)=>frameY[i](Math.sin(p*Math.PI*2+i*1.4)*9));
  setMelt(gsap.parseEase('power1.inOut')(clamp((p-.85)/.15)));
  chapter.dataset.workflowPhase=p<.12?'enter':p<.85?'horizontal':'exit';
  const inset=win.innerWidth*.08;
  let active=cards[0],delta=Infinity;
  for(const card of cards){const next=Math.abs(Math.max(0,Math.min(distance,card.offsetLeft-inset))-x);if(next<delta){active=card;delta=next;}}
  if(active&&active.dataset.workflowCard!==selected&&!locked){
   selected=active.dataset.workflowCard;
   cards.forEach(card=>card.dataset.workflowCurrent=String(card===active));

   if(trigger?.isActive&&!dialog?.open)onProject(selected);
  }
 }
 function toggleCard(card){
  const open=card.dataset.workflowOpen!=='true';
  for(const item of cards){const expanded=item===card&&open,button=item.querySelector('[data-workflow-toggle]'),fold=item.querySelector('.workflow-fold');item.dataset.workflowOpen=String(expanded);button.setAttribute('aria-expanded',String(expanded));button.setAttribute('aria-label',(expanded?'收起':'展开')+item.querySelector('h3').textContent+'的六个步骤');button.querySelector('i').textContent=expanded?'−':'＋';fold.setAttribute('aria-hidden',String(!expanded));fold.inert=!expanded;}
 }
 const click=event=>{const card=event.target.closest('[data-workflow-card]');if(!card)return;if(event.target.closest('[data-workflow-toggle]'))toggleCard(card);};
 const cancelSmooth=()=>{if(!locked){lenis?.stop();lenis?.start();}};
 const syncDialog=()=>{
  const next=Boolean(dialog?.open);if(next!==locked){locked=next;if(next){lenis?.stop();trigger?.getTween()?.pause();}else{lenis?.start();trigger?.getTween()?.play();}}
  const q=new URLSearchParams(win.location.hash.split('?')[1]||'');focusCard(q.get('project'));
 };
 const requestRefresh=()=>{win.cancelAnimationFrame(refreshFrame);refreshFrame=win.requestAnimationFrame(()=>{if(dead)return;measure();ScrollTrigger.refresh();paint();});};
 function configure(){
  context?.revert();if(raf)gsap.ticker.remove(raf);lenis?.destroy();lenis=null;
  const quiet=reduced.matches||html.dataset.reducedMotion==='true';chapter.dataset.workflowMotion=quiet?'static':'pinned';
  context=gsap.context(()=>{
   if(quiet)return;
   lenis=new Lenis({autoRaf:false,autoResize:false,lerp:.12,smoothWheel:true,wheelMultiplier:1,syncTouch:false,
    prevent:node=>Boolean(node.closest('dialog,[data-reference-settings]')),
    virtualScroll:()=>Boolean(trigger&&!locked&&win.scrollY>trigger.start-win.innerHeight*.8&&win.scrollY<trigger.end+win.innerHeight*.8)
   });
   lenis.on('scroll',()=>{ScrollTrigger.update();clock?.request();});
   raf=seconds=>lenis?.raf(seconds*1000);gsap.ticker.add(raf,false,true);
   measure();
   timeline=gsap.timeline({paused:true,onUpdate:paint});
   timeline.fromTo(driver,{progress:0},{progress:1,duration:1,ease:'none'},0);
   timeline.fromTo(track,{y:20},{y:0,duration:.12,ease:'power1.inOut'},0);
   trigger=ScrollTrigger.create({trigger:scrollSpace,pin:stage,pinSpacing:false,start:'top top',end:()=>'+='+Math.max(1,scrollSpace.offsetHeight-stage.offsetHeight),scrub:.65,animation:timeline,invalidateOnRefresh:true,anticipatePin:1,onRefresh:()=>{measure();paint();},onToggle:self=>{chapter.dataset.workflowVisible=String(self.isActive);}});
   syncDialog();
  },chapter);
  requestRefresh();
 }
 const preferences=new win.MutationObserver(configure);preferences.observe(html,{attributes:true,attributeFilter:['data-reduced-motion']});
 const drawerWatch=new win.MutationObserver(syncDialog);if(dialog)drawerWatch.observe(dialog,{attributes:true,attributeFilter:['open','data-inspector-page']});
 const visible=new win.IntersectionObserver(entries=>{chapter.dataset.workflowVisible=String(entries[0].isIntersecting);},{rootMargin:'30% 0px'});visible.observe(chapter);
 journey.addEventListener('click',click);doc.addEventListener('pointerdown',cancelSmooth,true);win.addEventListener('hashchange',cancelSmooth);win.addEventListener('resize',requestRefresh);win.addEventListener('noor:workflow-inspector-route',syncDialog);chapter.addEventListener('load',requestRefresh,true);reduced.addEventListener('change',configure);
 configure();doc.fonts?.ready.then(()=>{if(!dead)requestRefresh();});
 return()=>{dead=true;win.cancelAnimationFrame(refreshFrame);if(raf)gsap.ticker.remove(raf);lenis?.destroy();context?.revert();preferences.disconnect();drawerWatch.disconnect();visible.disconnect();journey.removeEventListener('click',click);doc.removeEventListener('pointerdown',cancelSmooth,true);win.removeEventListener('hashchange',cancelSmooth);win.removeEventListener('resize',requestRefresh);win.removeEventListener('noor:workflow-inspector-route',syncDialog);chapter.removeEventListener('load',requestRefresh,true);reduced.removeEventListener('change',configure);delete chapter.dataset.workflowMotion;delete chapter.dataset.workflowVisible;};
}
