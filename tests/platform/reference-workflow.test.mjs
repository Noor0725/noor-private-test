import test from 'node:test';
import assert from 'node:assert/strict';
import {mountReferenceWorkflowMotion,workflowCameraMetrics,workflowScrollPath,workflowScrollForX,workflowScrollForReadingX} from '../../public/js/reference-workflow-motion.js';

function harness(t,{desktop=true,reduced=false,scrollY=0,viewportHeight=540,mountScrollShift=0,windowHeight,projectGallery=false}={}){
 const target=()=>({listeners:new Map(),addEventListener(type,fn,options){const list=this.listeners.get(type)||new Map();list.set(fn,options);this.listeners.set(type,list);},removeEventListener(type,fn){this.listeners.get(type)?.delete(fn);},emit(type,event={}){for(const fn of this.listeners.get(type)?.keys()||[])fn(event);}});
 const style=()=>({height:'',values:new Map(),setProperty(key,value){this.values.set(key,value);},removeProperty(key){this.values.delete(key);}});
 const observers=[],scrolls=[],horizontal=[],pending=new Set();
 const media={desktop:{...target(),matches:desktop},reduced:{...target(),matches:reduced}};
 const html={dataset:{},toggleAttribute(){},removeAttribute(){},style:{setProperty(){},removeProperty(){}}},doc={documentElement:html};
 class Observer{constructor(fn){this.fn=fn;this.dead=false;observers.push(this);}observe(){}disconnect(){this.dead=true;}}
 const win={...target(),scrollY,innerHeight:windowHeight??900,ResizeObserver:Observer,MutationObserver:Observer,
  matchMedia:query=>query.includes('prefers-reduced')?media.reduced:media.desktop,
  getComputedStyle:()=>({getPropertyValue:()=>'',top:'80px'}),requestAnimationFrame:fn=>{pending.add(fn);return fn;},cancelAnimationFrame:fn=>pending.delete(fn),
  scrollTo(options){scrolls.push(options);this.scrollY=options.top;},scrollBy(options){scrolls.push(options);this.scrollY+=options.top;}
 };doc.defaultView=win;
 const root={...target(),ownerDocument:doc};
 const lane={...target(),dataset:{},style:style(),offsetTop:1000,offsetParent:null,contains:()=>true};
 if(mountScrollShift){let height='',shifted=false;Object.defineProperty(lane.style,'height',{get:()=>height,set(value){height=value;if(!shifted&&value){win.scrollY+=mountScrollShift;shifted=true;}}});}
 const sticky={prepend(node){node.parentNode=this;},get offsetHeight(){return parseFloat(lane.style.values.get('--workflow-stage-height'))||720;}};Object.defineProperty(lane,'offsetHeight',{get:()=>parseFloat(lane.style.height)||sticky.offsetHeight});
 const viewport={...target(),clientWidth:1000,clientHeight:viewportHeight,scrollLeft:0,scrollTo(options){horizontal.push(options);this.scrollLeft=options.left;}};
 const track={querySelector:()=>({setAttribute(){}}),closest:()=>null,querySelectorAll:()=>[],style:style(),scrollWidth:2600,offsetHeight:480};
 const stops=Array.from({length:6},(_,index)=>({offsetLeft:index*440,offsetWidth:400}));
 const controls=stops.map((stop,index)=>({index,dataset:{},matches:selector=>selector==='[data-workflow-step]',closest:()=>stop,focus(){doc.activeElement=this;viewport.emit('focusin',{target:this});}}));
 stops.forEach((stop,index)=>{stop.querySelector=()=>controls[index];stop.querySelectorAll=()=>[controls[index]];});
 const previous={dataset:{workflowBrowse:'previous'},closest(){return this;}},next={dataset:{workflowBrowse:'next'},closest(){return this;}},position={textContent:''};
 const gallery=projectGallery?{offsetHeight:170,offsetTop:1000,parentNode:{id:'chapter'},before(marker){marker.parentNode=this.parentNode;marker.replaceWith=node=>{node.parentNode=marker.parentNode;marker.parentNode=null;};},style:style()}:null;
 if(projectGallery)lane.dataset.workflowLayout='projects';
 const scenes=[1,2,4,3].map(id=>({id,parentNode:{id:'home-'+id},before(marker){marker.parentNode=this.parentNode;marker.replaceWith=node=>{node.parentNode=marker.parentNode;marker.parentNode=null;};}}));
 const homes=scenes.map(scene=>scene.parentNode);
 const slots=scenes.map(scene=>({dataset:{workflowMediaSlot:String(scene.id)},append(node){node.parentNode=this;}}));
 doc.createComment=()=>({parentNode:null});
 const following={get offsetTop(){return 1000+lane.offsetHeight+280;},getBoundingClientRect(){return{top:this.offsetTop-win.scrollY};}};
 const chapter={...target(),dataset:{},querySelectorAll:()=>lane.querySelectorAll('[data-workflow-media-slot]'),nextElementSibling:following,getBoundingClientRect:()=>({top:800-win.scrollY,bottom:2000-win.scrollY}),querySelector(selector){if(selector==='.workflow-gallery')return gallery;if(selector==='[data-reference-workflow]')return lane;const id=Number(selector.split('-').at(-1));return scenes.find(scene=>scene.id===id&&homes.includes(scene.parentNode));}};
 root.querySelector=selector=>selector==='#chapter-workflows'?chapter:null;
 lane.querySelector=selector=>({'.reference-workflow-sticky':sticky,'.reference-workflow-viewport':viewport,'.reference-workflow-track':track,'[data-workflow-browse="previous"]':previous,'[data-workflow-browse="next"]':next,'[data-workflow-reading-position]':position})[selector];
 lane.querySelectorAll=selector=>selector==='[data-reference-workflow-stop]'?stops:selector==='[data-workflow-media-slot]'?slots:[];
 const subscribers=new Set(),journeys=[];
 const clock={request(){},subscribe(fn){subscribers.add(fn);return()=>subscribers.delete(fn);},cancelMomentum(){},scrollTo(top,options){journeys.push({top,...options});win.scrollTo({top,behavior:'instant'});}};
 const dispose=mountReferenceWorkflowMotion(root,clock);t.after(dispose);
 const tick=()=>{for(const fn of subscribers)fn();};
 const mutate=()=>{for(const observer of observers)if(!observer.dead)observer.fn();};
 return {root,chapter,lane,sticky,gallery,viewport,track,stops,controls,scenes,homes,slots,previous,next,position,win,html,media,scrolls,horizontal,pending,subscribers,journeys,observers,following,tick,mutate,dispose};
}

const atX=(h,x)=>920+workflowScrollForX(x,+h.lane.dataset.workflowCameraViewport,1600);
const camera=h=>workflowCameraMetrics(+h.lane.dataset.workflowCameraViewport,1600);

test('only the local vertical interval moves the rail, with bounded entrance and release',t=>{
 const h=harness(t);assert.equal(h.lane.dataset.workflowScroll,'pinned');assert.ok(parseFloat(h.lane.style.height)>h.sticky.offsetHeight);
 h.win.scrollY=800;h.tick();assert.equal(h.track.style.values.get('--workflow-x'),'0.00px');
 h.win.scrollY=atX(h,300);h.tick();assert.equal(h.track.style.values.get('--workflow-x'),'-300.00px');
 h.win.scrollY=atX(h,1600);h.tick();assert.equal(h.track.style.values.get('--workflow-x'),'-1600.00px');assert.equal(h.next.disabled,true);
 h.win.scrollY=4000;h.tick();assert.equal(h.track.style.values.get('--workflow-x'),'-1600.00px');
 h.win.scrollY=920;h.tick();assert.equal(h.previous.disabled,true);assert.equal(h.next.disabled,false);
 assert.deepEqual(h.scrolls,[],'native scrolling never receives a corrective synthetic scroll per frame');
 assert.equal(h.pending.size,0,'the supplied clock is the only frame owner');assert.equal(h.subscribers.size,1);
 for(const node of [h.win,h.lane])for(const type of ['wheel','touchmove','touchstart'])assert.equal(node.listeners.has(type),false);
 let blocked=false;h.viewport.emit('wheel',{deltaX:0,deltaY:100,preventDefault(){blocked=true;}});assert.equal(blocked,false,'vertical wheel scrolling remains native');
});

test('the Photography entrance converts vertical velocity continuously into horizontal travel',()=>{
 const h=900,d=4478.4,m=workflowCameraMetrics(h,d);
 assert.equal(m.entrySpan,648);assert.equal(m.exitSpan,396);
 const sample=s=>{const p=workflowScrollPath(s,h,d);return{x:p.x,y:p.y-Math.min(0,s)};};
 const velocity=s=>{const a=sample(s-.001),b=sample(s+.001);return{x:(b.x-a.x)/.002,y:(b.y-a.y)/.002};};
 for(const at of [0,1,80,320,m.entrySpan-1,m.entrySpan,m.entrySpan+1])assert.ok(Math.abs(Math.hypot(...Object.values(velocity(at)))-1)<.001);
 assert.ok(workflowScrollPath(1,h,d).x>0);
 for(const [raw,x,y] of [[55.515625,3.73,357.18],[195.515625,45.47,224.25],[335.515625,129.08,112.80],[475.515625,245.03,35.54],[615.515625,380.08,1.28]]){const p=workflowScrollPath(raw,h,d);assert.ok(Math.abs(p.x-x)<.02);assert.ok(Math.abs(p.y-y)<.02);}
 for(const x of [0,1,40,400,1500,d-100,d-1,d])assert.ok(Math.abs(workflowScrollPath(workflowScrollForX(x,h,d),h,d).x-x)<1e-7);
});

test('the full matrix is visible before turning and the last column continues downward at its endpoint',t=>{
 const h=harness(t,{windowHeight:880}),m=camera(h),start=920;
 h.win.scrollY=start-1;h.tick();assert.equal(h.track.style.values.get('--workflow-x'),'0.00px');
 h.win.scrollY=start;h.tick();const firstTop=80+parseFloat(h.lane.style.values.get('--workflow-turn-y'));
 assert.ok(firstTop+h.sticky.offsetHeight<=880+.01);
 h.win.scrollY=start+40;h.tick();assert.ok(parseFloat(h.track.style.values.get('--workflow-x'))<0);
 h.win.scrollY=start+m.releaseAt;h.tick();assert.equal(h.track.style.values.get('--workflow-x'),'-1600.00px');
 assert.deepEqual(h.scrolls,[],'the camera never repositions the native document during scrolling');
});

test('mobile keeps native horizontal navigation and leaves document scrolling alone',t=>{
 const h=harness(t,{desktop:false});assert.equal(h.lane.dataset.workflowScroll,'native');assert.equal(h.lane.style.height,'');
 h.viewport.scrollLeft=600;h.tick();assert.equal(h.track.style.values.get('--workflow-x'),'0px');
 h.chapter.emit('click',{target:h.next});assert.equal(h.horizontal.at(-1).left,1320);assert.equal(h.horizontal.at(-1).behavior,'smooth');
 assert.deepEqual(h.scrolls,[]);assert.equal(h.journeys.length,0);
});

test('reduced motion removes the long pin while retaining the current reading position',t=>{
 const h=harness(t);h.win.scrollY=1500;h.tick();
 h.media.reduced.matches=true;h.media.reduced.emit('change');h.tick();
 assert.equal(h.lane.dataset.workflowScroll,'native');assert.equal(h.lane.style.height,'');assert.ok(h.viewport.scrollLeft>0);
 assert.equal(h.win.scrollY,920,'the now-shorter rail stays visible instead of jumping past the library');
 h.chapter.emit('click',{target:h.next});assert.equal(h.horizontal.at(-1).behavior,'instant');
});

test('enlarged content falls back to native scrolling instead of clipping controls',t=>{
 const h=harness(t,{viewportHeight:300});assert.equal(h.lane.dataset.workflowScroll,'native');assert.equal(h.lane.style.height,'');
 assert.deepEqual(h.scrolls,[]);
});

test('Tab focus and arrow/Home/End reveal real offscreen nodes without changing their identity',t=>{
 const h=harness(t);let prevented=0;
 h.win.emit('keydown',{key:'Tab'});h.controls[5].focus();h.tick();assert.equal(h.win.scrollY,920+workflowScrollForReadingX(1600,+h.lane.dataset.workflowCameraViewport,1600,0));assert.equal(h.lane.dataset.workflowPhase,'exit');
 h.viewport.emit('keydown',{target:h.controls[5],key:'Home',preventDefault(){prevented++;}});h.tick();
 assert.equal(h.win.scrollY,920);assert.equal(h.controls[0],h.root.ownerDocument.activeElement);
 h.viewport.emit('keydown',{target:h.controls[0],key:'ArrowRight',preventDefault(){prevented++;}});
 assert.equal(h.controls[1],h.root.ownerDocument.activeElement);assert.equal(prevented,2);
 h.viewport.emit('keydown',{target:{matches:()=>false},key:'End',preventDefault(){prevented++;}});
 assert.equal(prevented,2,'video controls retain their native key bindings');
});

test('an open inspector freezes the underlying rail until its lock is released',t=>{
 const h=harness(t);h.win.scrollY=1200;h.tick();const before=h.track.style.values.get('--workflow-x');
 h.html.dataset.inspectorOpen='true';h.win.scrollY=1600;h.mutate();h.tick();assert.equal(h.track.style.values.get('--workflow-x'),before);
 delete h.html.dataset.inspectorOpen;h.mutate();h.tick();assert.equal(h.track.style.values.get('--workflow-x'),(-workflowScrollPath(680,+h.lane.dataset.workflowCameraViewport,1600).x).toFixed(2)+'px');
});

test('a locked rerender restores layout and reading position without moving the document',t=>{
 const h=harness(t);h.win.scrollY=atX(h,300);h.tick();h.dispose();
 h.html.dataset.inspectorOpen='true';h.win.scrollY=990;
 const stop=mountReferenceWorkflowMotion(h.root,{request(){},subscribe(fn){h.subscribers.add(fn);return()=>h.subscribers.delete(fn);}});t.after(stop);
 assert.ok(parseFloat(h.lane.style.height)>h.sticky.offsetHeight,'the modal backdrop retains the complete chapter height');
 assert.equal(h.track.style.values.get('--workflow-x'),'-300.00px');
 assert.equal(h.win.scrollY,990);assert.deepEqual(h.scrolls,[],'a locked mount must not reposition the document');
 h.viewport.clientHeight=300;h.mutate();h.tick();
 assert.equal(h.lane.dataset.workflowScroll,'native','locked resize still measures the accessible layout');
 assert.deepEqual(h.scrolls,[]);
});

test('a drawer opened during the rounded turn preserves both axes of its backdrop',t=>{
 const h=harness(t,{windowHeight:880});h.win.scrollY=960;h.tick();
 const beforeX=h.track.style.values.get('--workflow-x'),beforeLift=h.lane.style.values.get('--workflow-turn-y');
 assert.ok(parseFloat(beforeLift)>0);h.dispose();h.html.dataset.inspectorOpen='true';h.win.scrollY=950;
 const stop=mountReferenceWorkflowMotion(h.root,{request(){},subscribe(fn){h.subscribers.add(fn);return()=>h.subscribers.delete(fn);}});t.after(stop);
 assert.equal(h.track.style.values.get('--workflow-x'),beforeX);assert.equal(h.lane.style.values.get('--workflow-turn-y'),beforeLift);
 assert.deepEqual(h.scrolls,[],'locking cannot synthesize a second scroll while the turn is in progress');
 h.win.scrollY=960;delete h.html.dataset.inspectorOpen;h.mutate();h.tick();
 assert.equal(h.track.style.values.get('--workflow-x'),beforeX);assert.equal(h.lane.style.values.get('--workflow-turn-y'),beforeLift);
 h.controls[0].focus();h.tick();assert.equal(h.win.scrollY,960,'programmatic opener focus keeps the saved scroll even when its card is slightly clipped');
});

test('native last-node reading survives drawer rerender and unlocked return',t=>{
 const h=harness(t,{desktop:false});h.viewport.id='workflow-progress-ppt';
 const remount=()=>mountReferenceWorkflowMotion(h.root,{request(){},subscribe(fn){h.subscribers.add(fn);return()=>h.subscribers.delete(fn);}});
 h.win.emit('keydown',{key:'Tab'});h.controls[5].focus();h.tick();assert.equal(h.viewport.scrollLeft,1600);h.dispose();
 h.html.dataset.inspectorOpen='true';h.viewport.scrollLeft=0;
 const closeDrawerMount=remount();t.after(closeDrawerMount);
 assert.equal(h.viewport.scrollLeft,1600,'the drawer background retains the final node');
 closeDrawerMount();delete h.html.dataset.inspectorOpen;h.viewport.scrollLeft=0;
 const closeReturnMount=remount();t.after(closeReturnMount);
 assert.equal(h.viewport.scrollLeft,1600,'Escape returns to the same native reading position after the lock is gone');
 assert.equal(h.next.disabled,true);assert.deepEqual(h.scrolls,[]);
 closeReturnMount();h.viewport.id='workflow-progress-another-project';h.viewport.scrollLeft=0;
 t.after(remount());assert.equal(h.viewport.scrollLeft,0,'another project starts at its own first node');
});

test('mounting above a library deep link preserves the downstream viewport anchor',t=>{
 const h=harness(t,{scrollY:2300});assert.equal(h.following.getBoundingClientRect().top,-300);
 assert.ok(h.win.scrollY>2300);assert.equal(h.lane.dataset.workflowScroll,'pinned');
});

test('an initial workflow deep link keeps its chapter anchor when mounting changes native anchoring',t=>{
 const h=harness(t,{scrollY:780,mountScrollShift:-182});
 assert.equal(h.chapter.getBoundingClientRect().top,20);
 assert.equal(h.win.scrollY,780,'the chapter observer must still see workflow, not the preceding artifacts');
 assert.equal(h.track.style.values.get('--workflow-x'),'0.00px');
});

test('disposal restores the exact media nodes before rerender and releases all resources',t=>{
 const h=harness(t);h.scenes.forEach((scene,index)=>assert.equal(scene.parentNode,h.slots[index]));
 h.dispose();h.dispose();h.scenes.forEach((scene,index)=>assert.equal(scene.parentNode,h.homes[index]));
 assert.equal(h.lane.style.height,'');assert.equal(h.lane.dataset.workflowScroll,undefined);
 assert.equal(h.chapter.dataset.referenceWorkflowMounted,undefined);assert.equal(h.track.style.values.has('--workflow-x'),false);
 assert.equal(h.subscribers.size,0);assert.equal(h.pending.size,0);assert.ok(h.observers.every(observer=>observer.dead));
 for(const node of [h.root,h.win,h.lane,h.viewport,h.media.desktop,h.media.reduced])for(const list of node.listeners.values())assert.equal(list.size,0);
});

test('the far-right exit follows Photography smoothstep and keeps its final X throughout continuation',()=>{
 const h=900,d=4478.4,m=workflowCameraMetrics(h,d);
 const velocity=s=>{const a=workflowScrollPath(s-.001,h,d),b=workflowScrollPath(s+.001,h,d);return{x:(b.x-a.x)/.002,y:(b.y-a.y)/.002};};
 for(const at of [m.exitStart,m.exitStart+1,m.exitStart+m.exitSpan*.5,m.releaseAt-1,m.releaseAt,m.releaseAt+1]){const v=velocity(at);assert.ok(Math.abs(v.x-v.y-1)<.001);}
 assert.ok(Math.abs(velocity(m.exitStart).x-1)<.001&&Math.abs(velocity(m.exitStart).y)<.001);
 assert.ok(Math.abs(velocity(m.releaseAt).x)<.001&&Math.abs(velocity(m.releaseAt).y+1)<.001);
 for(const raw of [m.releaseAt,m.releaseAt+1,m.releaseAt+1000])assert.equal(workflowScrollPath(raw,h,d).x,d);
 assert.equal(workflowScrollPath(m.releaseAt+100,h,d).y, -m.exitSpan*.5-100);
});
test('project title and supplied artwork share the pinned camera and return to their chapter on cleanup',t=>{
 const h=harness(t,{projectGallery:true});
 assert.equal(h.gallery.parentNode,h.sticky);
 assert.equal(h.lane.dataset.workflowScroll,'pinned');
 assert.ok(h.sticky.offsetHeight>=h.track.offsetHeight+h.gallery.offsetHeight);
 h.win.scrollY=atX(h,700);h.tick();
 assert.equal(h.gallery.parentNode,h.sticky);
 assert.equal(h.gallery.style.values.has('--workflow-heading-y'),false,'retained heading must not independently scroll away');
 h.dispose();assert.equal(h.gallery.parentNode.id,'chapter');
});
