import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {workflowContinuationClip,workflowCameraMetrics,workflowScrollPath,mountReferenceWorkflowMotion} from '../../public/js/reference-workflow-motion.js';

test('following chapter is clipped before the exit, uncovered through it, and fully released afterward',()=>{
 for(const viewport of [1,300,637.0451769779303,900])for(const distance of [1,800,4478])for(const hidden of [0,80,208]){
  const m=workflowCameraMetrics(viewport,distance),clip=raw=>workflowContinuationClip(raw,viewport,distance,hidden);
  for(const raw of [-100,0,m.entrySpan,m.exitStart])assert.equal(clip(raw),hidden);
  assert.ok(Math.abs(clip(m.exitStart+m.exitSpan*.5)-hidden*.5)<1e-8);
  for(const raw of [m.releaseAt,m.releaseAt+1,m.releaseAt+10000])assert.equal(clip(raw),0);
  const forward=Array.from({length:101},(_,i)=>clip(m.exitStart+m.exitSpan*i/100));
  assert.ok(forward.every((value,i)=>value>=0&&value<=hidden&&(!i||value<=forward[i-1])));
  const reverse=Array.from({length:101},(_,i)=>clip(m.exitStart+m.exitSpan*(100-i)/100));
  assert.deepEqual(reverse,forward.toReversed(),'backward scrolling retraces the same reveal');
 }
 assert.equal(workflowContinuationClip(0,900,0,208),0,'no travel requires no reveal interval');
 assert.equal(workflowContinuationClip(0,900,4478,-20),0);
});

test('clip position and velocity join continuously at both exit boundaries',()=>{
 const viewport=637.0451769779303,distance=4478,hidden=208,m=workflowCameraMetrics(viewport,distance),epsilon=1e-3;
 const clip=raw=>workflowContinuationClip(raw,viewport,distance,hidden);
 for(const boundary of [m.exitStart,m.releaseAt]){
  assert.ok(Math.abs(clip(boundary-epsilon)-clip(boundary+epsilon))<1e-6);
  assert.ok(Math.abs((clip(boundary+epsilon)-clip(boundary-epsilon))/(2*epsilon))<1e-4,'clip velocity settles to zero rather than snapping');
 }
 const edge=raw=>692+workflowScrollPath(raw,viewport,distance).y+clip(raw);
 assert.equal(edge(m.exitStart),900,'the first reveal starts precisely at the viewport bottom');
 for(const boundary of [m.exitStart,m.releaseAt]){
  const before=(edge(boundary)-edge(boundary-epsilon))/epsilon,after=(edge(boundary+epsilon)-edge(boundary))/epsilon;
  assert.ok(Math.abs(before-after)<1e-4,'the visible seam preserves the camera velocity');
 }
});

function fixture(t,{desktop=true,reduced=false,trackHeight=496}={}){
 const target=()=>({listeners:new Map(),addEventListener(type,fn){if(!this.listeners.has(type))this.listeners.set(type,new Set());this.listeners.get(type).add(fn);},removeEventListener(type,fn){this.listeners.get(type)?.delete(fn);},emit(type){for(const fn of this.listeners.get(type)||[])fn();}});
 const style=()=>({height:'',values:new Map(),setProperty(k,v){this.values.set(k,v);},getPropertyValue(k){return this.values.get(k)||'';},removeProperty(k){this.values.delete(k);}});
 const media={desktop:{...target(),matches:desktop},reduced:{...target(),matches:reduced},phone:{...target(),matches:!desktop}},observers=[],subscribers=new Set();
 class Observer{constructor(fn){this.fn=fn;observers.push(this);}observe(){}disconnect(){this.dead=true;}}
 const html={dataset:{},toggleAttribute(){},removeAttribute(){},style:{setProperty(){},removeProperty(){}}},win={...target(),scrollY:0,innerWidth:1440,innerHeight:900,ResizeObserver:Observer,MutationObserver:Observer,
  matchMedia:query=>query.includes('prefers-reduced')?media.reduced:query.includes('min-width: 1000')?media.desktop:media.phone,
  getComputedStyle:()=>({getPropertyValue:()=>'',top:'80px',paddingTop:'12px',paddingBottom:'20px'}),requestAnimationFrame:()=>0,cancelAnimationFrame(){},scrollTo({top}){this.scrollY=top;},scrollBy({top}){this.scrollY+=top;}};
 const root={...target(),ownerDocument:{defaultView:win,documentElement:html}};
 const lane={dataset:{},style:style(),offsetTop:1000,offsetParent:null};
 const sticky={get offsetHeight(){return parseFloat(lane.style.getPropertyValue('--workflow-stage-height'))||720;}};
 Object.defineProperty(lane,'offsetHeight',{get:()=>parseFloat(lane.style.height)||sticky.offsetHeight});
 const viewport={...target(),id:'continuation-test',clientWidth:1000,clientHeight:600,scrollLeft:0},track={querySelector:()=>({setAttribute(){}}),closest:()=>null,querySelectorAll:()=>[],style:style(),scrollWidth:5478,offsetHeight:trackHeight};
 const stops=Array.from({length:6},(_,i)=>({offsetLeft:i*913,offsetWidth:913}));
 const following={dataset:{unrelated:'keep'},style:style(),offsetParent:null,get offsetTop(){return lane.offsetTop+lane.offsetHeight+48;},getBoundingClientRect(){return{top:this.offsetTop-win.scrollY+(parseFloat(this.style.getPropertyValue('--workflow-continuation-y'))||0)};}};
 following.style.setProperty('--unrelated','keep');
 // Reading-preference UI has separate integrated tests; this fixture isolates
 // the real camera mount, its layout geometry and the following chapter styles.
 const chapter={...target(),dataset:{},nextElementSibling:following,getBoundingClientRect:()=>({top:800-win.scrollY,bottom:1800-win.scrollY}),querySelector:selector=>selector==='[data-reference-workflow]'?lane:null,querySelectorAll:()=>[]};
 root.querySelector=selector=>selector==='#chapter-workflows'?chapter:null;
 lane.querySelector=selector=>({'.reference-workflow-sticky':sticky,'.reference-workflow-viewport':viewport,'.reference-workflow-track':track})[selector];
 lane.querySelectorAll=selector=>selector==='[data-reference-workflow-stop]'?stops:[];
 const clock={request(){},subscribe(fn){subscribers.add(fn);return()=>subscribers.delete(fn);}};
 const stop=mountReferenceWorkflowMotion(root,clock);t.after(stop);
 const tick=raw=>{if(raw!==undefined)win.scrollY=920+raw;for(const fn of subscribers)fn();};
 return{root,chapter,win,html,lane,following,track,media,subscribers,stop,tick,mutate(){for(const observer of observers)if(!observer.dead)observer.fn();}};
}

test('mounted camera keeps the library below the viewport through the entire horizontal interval',t=>{
 const f=fixture(t),viewport=Number(f.lane.dataset.workflowCameraViewport),m=workflowCameraMetrics(viewport,4478);
 assert.equal(f.lane.dataset.workflowScroll,'pinned');assert.equal(f.following.dataset.workflowContinuation,'true');
 for(let i=0;i<=100;i++){
  f.tick(m.entrySpan+(m.exitStart-m.entrySpan)*i/100);
  const clip=parseFloat(f.following.style.getPropertyValue('--workflow-continuation-clip'));
  assert.equal(clip,209,'one CSS pixel also covers subpixel layout rounding');
  assert.ok(f.following.getBoundingClientRect().top+clip>=f.win.innerHeight-.002,'no blue section can appear before its turn');
 }
 const samples=[];
 for(const amount of [0,.25,.5,.75,1]){f.tick(m.exitStart+m.exitSpan*amount);samples.push(f.following.style.getPropertyValue('--workflow-continuation-clip'));}
 const reversed=[];
 for(const amount of [1,.75,.5,.25,0]){f.tick(m.exitStart+m.exitSpan*amount);reversed.push(f.following.style.getPropertyValue('--workflow-continuation-clip'));}
 assert.deepEqual(reversed,samples.toReversed());assert.equal(samples[2],'104.500px');
 f.tick(m.releaseAt+900);
 assert.equal(f.following.style.getPropertyValue('--workflow-continuation-clip'),'0.000px');
 for(const axis of ['x','y'])assert.ok(Math.abs(parseFloat(f.following.style.getPropertyValue(`--workflow-continuation-${axis}`)))<.001);
});

test('native, system reduced motion, settings reduced motion and tall-content fallbacks leave no clipping',t=>{
 for(const options of [{desktop:false},{reduced:true},{trackHeight:850}]){
  const f=fixture(t,options);assert.equal(f.lane.dataset.workflowScroll,'native');assert.equal(f.following.dataset.workflowContinuation,'false');
  for(const raw of [0,500,6000]){f.tick(raw);assert.equal(f.following.style.getPropertyValue('--workflow-continuation-clip'),'0px');}
 }
 for(const setting of ['system','application']){
  const f=fixture(t);assert.equal(f.following.style.getPropertyValue('--workflow-continuation-clip'),'209.000px');
  if(setting==='system'){f.media.reduced.matches=true;f.media.reduced.emit('change');}else{f.html.dataset.reducedMotion='true';f.mutate();}
  f.tick();assert.equal(f.following.dataset.workflowContinuation,'false');assert.equal(f.following.style.getPropertyValue('--workflow-continuation-clip'),'0px');
  if(setting==='system'){f.media.reduced.matches=false;f.media.reduced.emit('change');}else{delete f.html.dataset.reducedMotion;f.mutate();}
  f.tick(0);assert.equal(f.following.dataset.workflowContinuation,'true');assert.equal(f.following.style.getPropertyValue('--workflow-continuation-clip'),'209.000px');
 }
});

test('cleanup removes only owned continuation styles and CSS clips only the active camera chapter',t=>{
 const f=fixture(t);f.stop();f.stop();
 for(const name of ['clip','x','y'])assert.equal(f.following.style.getPropertyValue(`--workflow-continuation-${name}`),'');
 assert.equal(f.following.dataset.workflowContinuation,undefined);assert.equal(f.following.dataset.unrelated,'keep');assert.equal(f.following.style.getPropertyValue('--unrelated'),'keep');assert.equal(f.subscribers.size,0);
 const css=fs.readFileSync(new URL('../../public/css/reference-workflow-motion.css',import.meta.url),'utf8');
 assert.match(css,/\[data-workflow-continuation=true\]\{[^}]*clip-path:inset\(var\(--workflow-continuation-clip,0px\) 0 0\)/);
});

test('a source change from a turning rail to zero projects leaves the library in natural flow',t=>{
 for(const phase of ['middle','after']){
  const f=fixture(t),m=workflowCameraMetrics(Number(f.lane.dataset.workflowCameraViewport),4478);
  f.tick(phase==='middle'?m.exitStart+m.exitSpan*.5:m.releaseAt+900);
  f.stop();
  f.chapter.querySelector=()=>null;
  const stopEmpty=mountReferenceWorkflowMotion(f.root,{request(){},subscribe(){throw Error('an empty source must not install a camera');}});
  assert.equal(typeof stopEmpty,'function');stopEmpty();
  assert.equal(f.chapter.dataset.referenceWorkflowMounted,undefined);
  assert.equal(f.following.dataset.workflowContinuation,undefined);
  for(const name of ['clip','x','y'])assert.equal(f.following.style.getPropertyValue(`--workflow-continuation-${name}`),'');
  assert.equal(f.subscribers.size,0);
 }
});

test('a locked remount preserves the library reveal together with the remembered reading rail',t=>{
 const f=fixture(t),m=workflowCameraMetrics(Number(f.lane.dataset.workflowCameraViewport),4478);
 const raw=m.exitStart+m.exitSpan*.5;f.tick(raw);
 const before=Object.fromEntries(['clip','x','y'].map(name=>[name,f.following.style.getPropertyValue(`--workflow-continuation-${name}`)]));
 const rail=f.track.style.getPropertyValue('--workflow-x');f.stop();
 f.html.dataset.inspectorOpen='true';f.win.scrollY=920;
 const stop=mountReferenceWorkflowMotion(f.root,{request(){},subscribe(fn){f.subscribers.add(fn);return()=>f.subscribers.delete(fn);}});t.after(stop);
 assert.equal(f.track.style.getPropertyValue('--workflow-x'),rail);
 const after=Object.fromEntries(['clip','x','y'].map(name=>[name,f.following.style.getPropertyValue(`--workflow-continuation-${name}`)]));
 assert.deepEqual(after,before,'the backdrop cannot switch to a different camera point while the rail stays frozen');
 delete f.html.dataset.inspectorOpen;f.mutate();f.tick(raw);
 assert.deepEqual(Object.fromEntries(['clip','x','y'].map(name=>[name,f.following.style.getPropertyValue(`--workflow-continuation-${name}`)])),before);
});

test('switching to native layout while locked cannot leave the library clipped by a retired camera',t=>{
 for(const change of ['reduced','short-viewport']){
  const f=fixture(t),m=workflowCameraMetrics(Number(f.lane.dataset.workflowCameraViewport),4478);
  f.tick(m.exitStart+m.exitSpan*.5);f.html.dataset.inspectorOpen='true';
  if(change==='reduced'){f.media.reduced.matches=true;f.media.reduced.emit('change');}
  else{f.track.offsetHeight=850;f.mutate();}
  f.tick();assert.equal(f.lane.dataset.workflowScroll,'native');
  assert.equal(f.following.dataset.workflowContinuation,'false');
  for(const axis of ['clip','x','y'])assert.equal(f.following.style.getPropertyValue(`--workflow-continuation-${axis}`),'0px');
 }
});
