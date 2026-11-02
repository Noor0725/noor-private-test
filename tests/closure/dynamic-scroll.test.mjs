import test from 'node:test';import assert from 'node:assert/strict';
import {mountDynamicScroll,chapterEase} from '../../public/js/dynamic-scroll.js';
function harness(){
 const target=()=>({listeners:new Map(),addEventListener(k,f){const a=this.listeners.get(k)||new Set();a.add(f);this.listeners.set(k,a);},removeEventListener(k,f){this.listeners.get(k)?.delete(f);},emit(k,e={}){for(const f of this.listeners.get(k)||[])f(e);}});
 const pending=new Map(),engines=[],observers=[];let serial=0,locked=false;
 const media={reduce:{...target(),matches:false},coarse:{...target(),matches:false}};
 const html={dataset:{},style:{overflow:'auto'},scrollHeight:12000};
 const doc={...target(),hidden:false,documentElement:html,querySelector:q=>q.includes('dialog[open]')&&locked?{}:null};
 const win={...target(),innerHeight:800,scrollY:120,scrollTo(o){this.nativeScroll=o;this.scrollY=o.top;},matchMedia:q=>q.includes('reduce')?media.reduce:media.coarse,requestAnimationFrame:fn=>{const id=++serial;pending.set(id,fn);return id;},cancelAnimationFrame:id=>pending.delete(id)};doc.defaultView=win;
 const root={...target(),ownerDocument:doc};
 class Observer{constructor(fn){this.fn=fn;this.dead=false;observers.push(this);}observe(){}disconnect(){this.dead=true;}}
 globalThis.MutationObserver=Observer;globalThis.ResizeObserver=Observer;
 class Engine{constructor(options){this.options=options;this.isScrolling=false;this.calls=[];engines.push(this);}raf(t){this.calls.push(t);this.isScrolling=false;}scrollTo(y,o){this.cancel=[y,o];this.isScrolling=false;}destroy(){this.destroyed=true;}stop(){this.stopped=true;}start(){this.stopped=false;}resize(){this.resized=true;}}
 const flush=(time=16.67)=>{const batch=[...pending.values()];pending.clear();batch.forEach(fn=>fn(time));};
 return {root,doc,win,html,media,pending,engines,observers,Engine,flush,setLock:v=>locked=v};
}
test('one frame clock coalesces scroll layers, stops when settled, and fully disposes',()=>{
 const h=harness(),c=mountDynamicScroll(h.root,{Engine:h.Engine});let updates=0;c.subscribe(()=>updates++);
 h.win.emit('wheel');h.win.emit('scroll');c.request();assert.equal(h.pending.size,1);h.flush();assert.equal(updates,1);assert.equal(h.pending.size,0);
 assert.equal(h.engines.length,1);assert.equal(h.engines[0].options.autoRaf,false);assert.equal(h.engines[0].options.syncTouch,false);
 h.win.emit('wheel');c.dispose();assert.equal(h.pending.size,0);assert.ok(h.engines[0].destroyed);h.win.emit('scroll');assert.equal(h.pending.size,0);assert.ok(h.observers.every(o=>o.dead));
});
test('reduced motion and touch destroy document inertia; keyboard/route cancels pending tail',()=>{
 const h=harness(),c=mountDynamicScroll(h.root,{Engine:h.Engine});h.doc.emit('keydown',{key:'PageDown'});assert.equal(h.engines[0].cancel[0],120);
 h.media.reduce.matches=true;h.media.reduce.emit('change');assert.ok(h.engines[0].destroyed);assert.equal(h.html.dataset.scrollEngine,'native');
 h.media.reduce.matches=false;h.media.coarse.matches=true;h.media.reduce.emit('change');assert.equal(h.engines.length,1);
 h.media.coarse.matches=false;h.media.coarse.emit('change');assert.equal(h.engines.length,2);h.win.emit('popstate');assert.ok(h.engines[1].cancel);c.dispose();
});
test('menu/dialog lock restores previous overflow, and nested readers remain native',()=>{
 const h=harness(),c=mountDynamicScroll(h.root,{Engine:h.Engine});const e=h.engines[0];
 assert.equal(e.options.prevent({closest:()=>({})}),true);assert.equal(e.options.virtualScroll({event:{ctrlKey:true},deltaX:0,deltaY:80}),false);
 assert.equal(e.options.virtualScroll({event:{},deltaX:90,deltaY:2}),false);
 h.setLock(true);h.observers[1].fn();assert.equal(h.html.style.overflow,'hidden');assert.ok(e.stopped);
 h.setLock(false);h.observers[1].fn();assert.equal(h.html.style.overflow,'auto');assert.equal(e.stopped,false);
 h.setLock(true);h.observers[1].fn();c.dispose();assert.equal(h.html.style.overflow,'auto');assert.equal(h.html.dataset.scrollLocked,undefined);
});

// A supplied animation ticker is the only frame driver. Route and view tests
// use native RAF; the real dynamic entry supplies GSAP's ticker.
test('GSAP ticker drives one Lenis clock, converts seconds and detaches on dispose',()=>{
 const h=harness(),callbacks=new Set();
 const ticker={add:fn=>callbacks.add(fn),remove:fn=>callbacks.delete(fn)};
 const c=mountDynamicScroll(h.root,{Engine:h.Engine,ticker});let count=0;c.subscribe(()=>count++);
 assert.equal(h.pending.size,0);assert.equal(callbacks.size,1);
 for(const fn of callbacks)fn(1.25);
 assert.deepEqual(h.engines[0].calls,[1250]);assert.equal(count,1);
 for(const fn of callbacks)fn(1.3);assert.equal(count,1);
 h.win.emit('scroll');for(const fn of callbacks)fn(1.4);assert.equal(count,2);
 c.dispose();assert.equal(callbacks.size,0);assert.ok(h.engines[0].destroyed);
});


test('a layout resize cannot reset an active inertia target; it is applied once settled',()=>{
 const h=harness(),c=mountDynamicScroll(h.root,{Engine:h.Engine}),e=h.engines[0];
 e.isScrolling='smooth';h.observers[2].fn();assert.equal(e.resized,undefined);
 h.flush();assert.equal(e.resized,true);c.dispose();
});
test('intentional smooth jumps have one owner; reduced motion remains instant',()=>{
 const h=harness(),c=mountDynamicScroll(h.root,{Engine:h.Engine}),e=h.engines[0];
 let arrived=0;c.scrollTo(4000,{onComplete:()=>arrived++});assert.equal(e.cancel[0],4000);assert.equal(e.cancel[1].duration,.9);assert.equal(e.cancel[1].easing,chapterEase);assert.equal(h.win.nativeScroll,undefined);assert.equal(h.html.dataset.chapterJump,'true');e.cancel[1].onComplete();assert.equal(arrived,1);assert.equal(h.html.dataset.chapterJump,undefined);
 h.media.coarse.matches=true;h.media.coarse.emit('change');c.scrollTo(2000);h.flush(0);h.flush(450);assert.ok(h.win.scrollY>120&&h.win.scrollY<2000);h.flush(900);assert.deepEqual(h.win.nativeScroll,{top:2000,behavior:'instant'});assert.equal(h.html.dataset.chapterJump,undefined);
 h.media.reduce.matches=true;h.media.reduce.emit('change');c.scrollTo(1000);assert.deepEqual(h.win.nativeScroll,{top:1000,behavior:'instant'});c.dispose();
});

test('jump can be interrupted without firing arrival and uses the same bounded clock',()=>{const h=harness(),c=mountDynamicScroll(h.root,{Engine:h.Engine});let done=0;c.scrollTo(5000,{onComplete:()=>done++});h.win.emit('wheel');assert.equal(h.html.dataset.chapterJump,undefined);assert.equal(done,0);h.flush();assert.equal(h.pending.size,0);c.dispose();});
test('chapter easing is monotonic with exact endpoints',()=>{assert.equal(chapterEase(0),0);assert.equal(chapterEase(1),1);let last=0;for(let i=1;i<=100;i++){const value=chapterEase(i/100);assert.ok(value>=last&&value<=1);last=value;}});
