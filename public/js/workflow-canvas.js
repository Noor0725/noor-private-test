const clamp=x=>Math.max(0,Math.min(1,x));
// Continuous velocity at the vertical/horizontal entry and exit, reversible.
export function workflowJourneyTravel(progress){
 const p=clamp(progress),a=.12,b=.88,area=.88;
 if(p<a)return p*p/(2*a*area);
 if(p<b)return(a/2+p-a)/area;
 return 1-(1-p)*(1-p)/(2*a*area);
}
export function workflowJourneyProgress(travel){
 const x=clamp(travel);let lo=0,hi=1;
 for(let i=0;i<40;i++){const mid=(lo+hi)/2;if(workflowJourneyTravel(mid)<x)lo=mid;else hi=mid;}
 return(lo+hi)/2;
}
// Quarter-circle entry and exit keep the track's velocity tangent continuous:
// down -> across -> down, and the exact reverse path when scrolling back.
export function workflowJourneyFrame(scroll,distance,radius){
 const r=Math.max(0,Math.min(radius,distance/2)),turn=r*Math.PI/2,cruise=Math.max(0,distance-2*r),span=cruise+2*turn;
 const s=Math.max(0,Math.min(span,scroll));
 if(!r)return {x:Math.min(distance,s),y:0,span};
 if(s<turn){const angle=s/r;return{x:r*(1-Math.cos(angle)),y:r*(1-Math.sin(angle)),span};}
 if(s<turn+cruise)return{x:r+s-turn,y:0,span};
 const angle=(s-turn-cruise)/r;
 return{x:distance-r+r*Math.sin(angle),y:-r*(1-Math.cos(angle)),span};
}
export function workflowJourneyScrollForX(x,distance,radius){
 const r=Math.max(0,Math.min(radius,distance/2)),v=Math.max(0,Math.min(distance,x));
 if(!r)return v;
 if(v<r)return r*Math.acos(1-v/r);
 if(v<=distance-r)return r*Math.PI/2+v-r;
 return r*Math.PI/2+Math.max(0,distance-2*r)+r*Math.asin((v-distance+r)/r);
}
// Native page scrolling owns the input. CSS sticky supplies the pin, and a
// single scheduled paint translates only the track: no second scroll engine,
// decorative ticker, per-frame geometry read, or data mutation.
export function mountWorkflowCanvas(root,_clock,{onProject=()=>{}}={}){
 const chapter=root.querySelector('#chapter-workflows'),stage=chapter?.querySelector('[data-workflow-pin]');
 const space=chapter?.querySelector('[data-workflow-scroll]'),journey=stage?.querySelector('[data-workflow-journey]'),track=journey?.querySelector('.workflow-rail');
 if(!chapter||!stage)return()=>{};
 if(!journey||!track){chapter.dataset.workflowMotion='static';return()=>{delete chapter.dataset.workflowMotion;};}
 const doc=root.ownerDocument,win=doc.defaultView,html=doc.documentElement,dialog=doc.querySelector('#detail-dialog');
 const cards=[...track.querySelectorAll('[data-workflow-card]')],position=stage.querySelector('[data-workflow-position]');
 const reduced=win.matchMedia('(prefers-reduced-motion: reduce)');
 let frame=0,measureFrame=0,dead=false,start=0,distance=0,span=0,radius=0,positions=[],selected='',keyboardFocus=false,lastTransform='';
 const quiet=()=>reduced.matches||html.dataset.reducedMotion==='true';
 function paint(){
  frame=0;if(dead||quiet())return;
  const {x,y}=workflowJourneyFrame(win.scrollY-start,distance,radius);
  const transform=`translate3d(${-x}px,${y}px,0)`;
  if(transform!==lastTransform){track.style.transform=transform;lastTransform=transform;}
  let nearest=0;for(let i=1;i<positions.length;i++)if(Math.abs(positions[i]-x)<Math.abs(positions[nearest]-x))nearest=i;
  const active=cards[nearest];
  if(active&&selected!==active.dataset.workflowCard){
   selected=active.dataset.workflowCard;
   cards.forEach((card,index)=>{card.dataset.workflowCurrent=String(card===active);if(index<=nearest)card.dataset.workflowLineVisible='true';});
   if(position)position.textContent=`${nearest+1} / ${cards.length}`;
   if(win.scrollY>=start&&win.scrollY<=start+span&&!dialog?.open)onProject(selected);
  }
 }
 const request=()=>{if(!dead&&!frame)frame=win.requestAnimationFrame(paint);};
 function measure(){
  measureFrame=0;if(dead)return;chapter.dataset.workflowMotion=quiet()?'static':'pinned';
  if(quiet()){track.style.removeProperty('transform');space.style.removeProperty('height');lastTransform='';return;}
  distance=Math.max(0,track.scrollWidth-journey.clientWidth);
  start=win.scrollY+space.getBoundingClientRect().top;
  radius=Math.min(64,win.innerWidth<768?40:64,stage.offsetHeight*.08,distance/4);
  span=workflowJourneyFrame(0,distance,radius).span;
  const height=`${stage.offsetHeight+span}px`;
  if(space.style.height!==height)space.style.height=height;
  const inset=parseFloat(win.getComputedStyle(track).paddingLeft)||0;
  positions=cards.map(card=>Math.max(0,Math.min(distance,card.offsetLeft-inset)));
  request();
 }
 function focus(event){
  if(!keyboardFocus||quiet()||dialog?.open)return;
  const card=event.target.closest('[data-workflow-card]'),index=cards.indexOf(card);if(index<0)return;
  const at=start+workflowJourneyScrollForX(positions[index],distance,radius);
  win.scrollTo({top:at,behavior:'instant'});request();
 }
 // Do not intercept touchmove. iOS must keep native asynchronous scrolling
 // and inertia rather than waiting on a cancelable main-thread gesture handler.
 const requestMeasure=()=>{if(!dead&&!measureFrame)measureFrame=win.requestAnimationFrame(measure);};
 const pointerModality=()=>{keyboardFocus=false;};
 const keyModality=event=>{if(['Tab','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key))keyboardFocus=true;};
 const prefs=new win.MutationObserver(requestMeasure);prefs.observe(html,{attributes:true,attributeFilter:['data-reduced-motion']});
 const resized=new win.ResizeObserver(requestMeasure);resized.observe(journey);resized.observe(root);
 win.addEventListener('scroll',request,{passive:true});win.addEventListener('resize',requestMeasure,{passive:true});win.addEventListener('noor:workflow-inspector-route',request);
 doc.addEventListener('pointerdown',pointerModality,true);doc.addEventListener('keydown',keyModality,true);
 journey.addEventListener('focusin',focus);
 reduced.addEventListener('change',requestMeasure);measure();doc.fonts?.ready.then(requestMeasure);
 return()=>{dead=true;win.cancelAnimationFrame(frame);win.cancelAnimationFrame(measureFrame);prefs.disconnect();resized.disconnect();win.removeEventListener('scroll',request);win.removeEventListener('resize',requestMeasure);win.removeEventListener('noor:workflow-inspector-route',request);doc.removeEventListener('pointerdown',pointerModality,true);doc.removeEventListener('keydown',keyModality,true);journey.removeEventListener('focusin',focus);reduced.removeEventListener('change',requestMeasure);track.style.removeProperty('transform');space.style.removeProperty('height');delete chapter.dataset.workflowMotion;};
}
