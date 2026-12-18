import {createScrollGeometry} from './scroll-geometry.js';
import {createMotionStyleBatch} from './motion-style-batch.js';

// Presentation-only candidates. In particular, the text-only workflow is not
// a target. No records, media nodes, source images or playback time are changed.
export const CINEMATIC_SCENES=Object.freeze(['overview']);
const clamp=value=>Math.max(0,Math.min(1,Number.isFinite(value)?value:0));
const smooth=value=>{const t=clamp(value);return t*t*(3-2*t);};
const mix=(a,b,t)=>a.map((v,i)=>Math.round(v+(b[i]-v)*t));
const paper=[232,232,218],ink=[20,18,14];
const properties=['--cinema-ground','--cinema-ink','--cinema-open','--cinema-field-opacity','--cinema-drift-x','--cinema-drift-y','--cinema-turn','--cinema-stretch','--cinema-shear'];

export function cinematicFrame(progress,{opening=false,compact=false,reduced=false,held=false}={}){
 const p=clamp(progress),tone=opening&&!compact&&!reduced?smooth((p-.12)/.55):1;
 const ground=mix(paper,ink,tone);
 // Switching ink at a measured luminance boundary avoids grey-on-grey text
 // halfway through the light-to-dark change. Information never fades away.
 const linear=v=>{const n=v/255;return n<=.04045?n/12.92:((n+.055)/1.055)**2.4;};
 const luminance=ground.reduce((sum,v,i)=>sum+linear(v)*[.2126,.7152,.0722][i],0);
 return {
  '--cinema-ground':ground.join(' '),'--cinema-ink':luminance>.179?'27 29 24':'245 241 229',
  '--cinema-open':(reduced||held||compact?1:smooth((p-.08)/.76)).toFixed(4),
  '--cinema-field-opacity':(reduced?.10:compact?.13:opening?.21:.16).toFixed(3),
  '--cinema-drift-x':`${(reduced?0:(p-.5)*(compact?14:56)).toFixed(2)}px`,
  '--cinema-drift-y':`${(reduced?0:(p-.5)*(compact?10:42)).toFixed(2)}px`,
  '--cinema-turn':`${(reduced?0:(p-.5)*(compact?3:10)).toFixed(3)}deg`,
  '--cinema-stretch':(reduced?1:1+.055*Math.sin(p*Math.PI)).toFixed(4),
  '--cinema-shear':`${(reduced?0:Math.sin(p*Math.PI*2)*(compact?1.5:4)).toFixed(3)}deg`
 };
}

// The library rides an independent workflow camera. Its visual position must
// drive the reveal, not the distant untransformed document position. Read only
// the camera's explicit offset, avoiding geometry feedback from our own effects.
export function cinematicSceneRect(rect,chapter){
 if(!rect||chapter?.dataset?.workflowContinuation!=='true')return rect;
 const shift=parseFloat(chapter.style?.getPropertyValue('--workflow-continuation-y'))||0;
 return {...rect,top:rect.top+shift,bottom:rect.bottom+shift};
}

// A deterministic, irregular contour family, not concentric ellipse rings.
// All coordinates are generated locally. The curve is not copied from Lando.
export function contourPath(index=0,family=0){
 const points=[],count=48;
 for(let i=0;i<count;i++){
  const a=i/count*Math.PI*2,r=1+index*.185;
  const wave=1+.16*Math.sin(3*a+family*.9)+.085*Math.cos(5*a-.6)+.045*Math.sin(7*a+index*.13);
  const x=(family?1240:380)+Math.cos(a)*260*r*wave+Math.sin(2*a)*72;
  const y=(family?690:290)+Math.sin(a)*162*r*wave+Math.cos(3*a)*42;
  points.push([x,y]);
 }
 const fmt=point=>point.map(n=>n.toFixed(1)).join(' ');
 let d=`M ${fmt(points[0])}`;
 for(let i=0;i<count;i++){
  const p0=points[(i-1+count)%count],p1=points[i],p2=points[(i+1)%count],p3=points[(i+2)%count];
  d+=` C ${fmt(p1.map((v,j)=>v+(p2[j]-p0[j])/6))} ${fmt(p2.map((v,j)=>v-(p3[j]-p1[j])/6))} ${fmt(p2)}`;
 }
 return d+' Z';
}
export function contourMarkup(){
 return `<svg class="cinema-contours" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"><g class="cinema-contour-near">${Array.from({length:9},(_,i)=>`<path d="${contourPath(i,0)}"/>`).join('')}</g><g class="cinema-contour-far">${Array.from({length:8},(_,i)=>`<path d="${contourPath(i,1)}"/>`).join('')}</g></svg>`;
}

export function mountCinematicAtmosphere(root,clock){
 const doc=root?.ownerDocument,win=doc?.defaultView;if(!win)return()=>{};
 const html=doc.documentElement,reduced=win.matchMedia('(prefers-reduced-motion: reduce)'),compact=win.matchMedia('(max-width:999px), (max-height:699px), (pointer:coarse)');
 const scenes=CINEMATIC_SCENES.map(id=>{
  const chapter=root.querySelector(`#chapter-${id}`);
  const host=chapter?.querySelector(id==='overview'?'.narrative-opening-sticky':'.editorial-heading');
  if(!host)return null;
  const anchor=id==='overview'?chapter.querySelector('[data-narrative-opening]'):host;
  const field=doc.createElement('div');field.className='cinema-field';field.setAttribute('aria-hidden','true');field.innerHTML='';
  host.prepend(field);host.dataset.cinematicScene=id;
  // Library's ::after is its original static blue grading layer. Give the
  // moving reveal its own node rather than translating that existing gradient.
  const film=id==='library'?host.querySelector('.editorial-film'):null;
  const curtain=film?doc.createElement('div'):null;
  if(curtain){curtain.className='cinema-curtain';curtain.setAttribute('aria-hidden','true');film.append(curtain);}
  const fullBleed=id==='overview'&&Boolean(host.querySelector?.('.opening-footer'));
  return{id,chapter,host,anchor,field,curtain,fullBleed,held:false};
 }).filter(Boolean);
 if(!scenes.length)return()=>{};
 let dead=false,frame=0;
 const batchFactory=createMotionStyleBatch();
 const request=()=>{if(dead)return;if(clock)clock.request();else if(!frame)frame=win.requestAnimationFrame(update);};
 const geometry=createScrollGeometry([...scenes.flatMap(scene=>[scene.anchor,scene.host]),root],{win,request});
 function update(){
  frame=0;if(dead||doc.hidden)return;
  if(html.dataset.inspectorOpen==='true'||html.dataset.scrollLocked==='true')return;
  const y=win.scrollY,h=win.innerHeight||800,quiet=reduced.matches||html.dataset.reducedMotion==='true';
  geometry.measure(y);const batch=batchFactory();
  for(const scene of scenes){
   const rect=cinematicSceneRect(geometry.rect(scene.anchor,y),scene.chapter);if(!rect)continue;
   if(rect.bottom<0||rect.top>h)continue;
   const p=scene.id==='overview'?clamp(-rect.top/Math.max(1,rect.height-geometry.rect(scene.host,y).height)):clamp((h-rect.top)/(h*.92));
   const values=cinematicFrame(p,{opening:scene.id==='overview',compact:compact.matches,reduced:quiet,held:scene.held});
   // The full-bleed film has its own fixed ground and no contour paths.
   if(scene.fullBleed){
    batch.set(scene.host,'--cinema-ink',values['--cinema-ink']);
    batch.set(scene.field,'--cinema-field-opacity',values['--cinema-field-opacity']);
   }else for(const [key,value]of Object.entries(values))batch.set(scene.host,key,value);
   if(scene.host.dataset.cinematicQuiet!==String(quiet))scene.host.dataset.cinematicQuiet=String(quiet);
  }
  batch.flush();
 }
 const hold=event=>{
  const target=event.target?.closest?.('[data-cinematic-scene]');const scene=scenes.find(item=>item.host===target);
  if(!scene)return;
  scene.held=true;scene.host.dataset.cinematicHeld='true';scene.host.style.setProperty('--cinema-open','1');request();
 };
 const preferences=new win.MutationObserver(()=>{geometry.invalidate();request();});
 preferences.observe(html,{attributes:true,attributeFilter:['data-reduced-motion','data-inspector-open','data-scroll-locked']});
 reduced.addEventListener('change',request);compact.addEventListener('change',request);doc.addEventListener('visibilitychange',request);
 root.addEventListener('focusin',hold,true);root.addEventListener('pointerdown',hold,true);root.addEventListener('load',request,true);
 if(!clock)win.addEventListener('scroll',request,{passive:true});
 const unsubscribe=clock?.subscribe(update);update();
 return()=>{
  dead=true;unsubscribe?.();win.cancelAnimationFrame(frame);geometry.dispose();preferences.disconnect();
  reduced.removeEventListener('change',request);compact.removeEventListener('change',request);doc.removeEventListener('visibilitychange',request);
  root.removeEventListener('focusin',hold,true);root.removeEventListener('pointerdown',hold,true);root.removeEventListener('load',request,true);
  if(!clock)win.removeEventListener('scroll',request);
  for(const scene of scenes){scene.curtain?.remove();scene.field.remove();delete scene.host.dataset.cinematicScene;delete scene.host.dataset.cinematicQuiet;delete scene.host.dataset.cinematicHeld;for(const name of properties)scene.host.style.removeProperty(name);}
 };
}
