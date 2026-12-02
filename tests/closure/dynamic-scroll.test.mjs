import test from 'node:test';
import assert from 'node:assert/strict';
import {mountDynamicScroll,chapterEase} from '../../public/js/dynamic-scroll.js';

function harness(t){
 const target=()=>({
  listeners:new Map(),
  addEventListener(type,fn,options){const entries=this.listeners.get(type)||new Map();entries.set(fn,options);this.listeners.set(type,entries);},
  removeEventListener(type,fn){this.listeners.get(type)?.delete(fn);},
  emit(type,event={}){for(const fn of this.listeners.get(type)?.keys()||[])fn(event);}
 });
 const pending=new Map(),observers=[],scrolls=[];let serial=0,dialogOpen=false,menuOpen=false,engineCreations=0;
 const media={reduce:{...target(),matches:false},coarse:{...target(),matches:false}};
 const html={dataset:{},style:{overflow:'auto'},scrollHeight:12000},dialog={};
 const workflowDialog={open:false};
 const doc={...target(),hidden:false,documentElement:html,querySelectorAll:selector=>selector==='dialog'?[dialog]:[],querySelector(selector){
  if(selector==='#workflow-case-dialog')return workflowDialog;
  if(selector==='#detail-dialog')return dialog;
  return (selector.includes('dialog[open]')&&dialogOpen)||(selector.includes('aria-expanded=true')&&menuOpen)?{}:null;
 }};
 const win={...target(),innerHeight:800,scrollY:120,
  scrollTo(options){scrolls.push(options);this.scrollY=options.top;},
  matchMedia:q=>q.includes('reduce')?media.reduce:media.coarse,
  requestAnimationFrame:fn=>{const id=++serial;pending.set(id,fn);return id;},
  cancelAnimationFrame:id=>pending.delete(id)
 };doc.defaultView=win;
 const root={...target(),ownerDocument:doc};
 const saved={MutationObserver:globalThis.MutationObserver,ResizeObserver:globalThis.ResizeObserver};
 class Observer{constructor(fn){this.fn=fn;this.targets=[];this.dead=false;observers.push(this);}observe(node,options){this.targets.push({node,options});}disconnect(){this.dead=true;}}
 globalThis.MutationObserver=Observer;globalThis.ResizeObserver=Observer;
 // A former engine injection point must remain unused even on a fine pointer.
 class ForbiddenEngine{constructor(){engineCreations++;throw new Error('Native scrolling must not create an inertia engine');}}
 const c=mountDynamicScroll(root,{Engine:ForbiddenEngine});
 t.after(()=>{c.dispose();for(const [key,value] of Object.entries(saved)){if(value===undefined)delete globalThis[key];else globalThis[key]=value;}});
 const flush=(time=16.67)=>{const batch=[...pending.values()];pending.clear();batch.forEach(fn=>fn(time));};
 const mutate=node=>{for(const o of observers)if(!o.dead&&o.targets.some(x=>x.node===node))o.fn();};
 return {root,doc,win,html,dialog,workflowDialog,media,pending,observers,scrolls,c,flush,mutate,
  engineCreations:()=>engineCreations,
  setDialog:v=>{dialogOpen=v;mutate(dialog);},setMenu:v=>{menuOpen=v;mutate(root);}
 };
}

test('wheel and touch remain passive and native, without an inertia engine or synthetic scrolling',t=>{
 const h=harness(t);let prevented=0;
 const event={deltaX:0,deltaY:80,preventDefault(){prevented++;}};
 h.win.emit('wheel',event);h.win.emit('touchstart',event);h.flush();
 assert.equal(h.html.dataset.scrollEngine,'native');assert.equal(h.engineCreations(),0);
 assert.equal(prevented,0);assert.deepEqual(h.scrolls,[]);assert.equal(h.win.scrollY,120);
 for(const type of ['wheel','touchstart','scroll'])assert.ok([...h.win.listeners.get(type).values()].every(options=>options?.passive===true));
 h.media.coarse.matches=true;h.media.coarse.emit('change');h.flush();
 h.media.coarse.matches=false;h.media.coarse.emit('change');h.flush();
 assert.equal(h.engineCreations(),0);assert.deepEqual(h.scrolls,[]);
});

test('native scroll, wheel and resize share one demand-driven frame; unsubscribe stops updates',t=>{
 const h=harness(t);let updates=0;const unsubscribe=h.c.subscribe(()=>updates++);
 h.win.emit('wheel');h.win.emit('scroll');h.win.emit('resize');h.c.request();
 assert.equal(h.pending.size,1);h.flush();assert.equal(updates,1);assert.equal(h.pending.size,0);
 h.win.emit('scroll');h.flush();assert.equal(updates,2);
 unsubscribe();h.win.emit('scroll');h.flush();assert.equal(updates,2);assert.equal(h.pending.size,0);
});

test('explicit navigation interpolates on the shared clock and arrives exactly once',t=>{
 const h=harness(t);let arrived=0;
 h.c.scrollTo(4000,{duration:.9,onComplete:()=>arrived++});
 assert.deepEqual(h.scrolls,[]);assert.equal(h.html.dataset.chapterJump,'true');
 h.flush(0);assert.equal(h.win.scrollY,120);
 h.flush(450);assert.ok(h.win.scrollY>120&&h.win.scrollY<4000);assert.equal(arrived,0);
 h.flush(900);assert.deepEqual(h.scrolls.at(-1),{top:4000,behavior:'instant'});
 assert.equal(arrived,1);assert.equal(h.html.dataset.chapterJump,undefined);assert.equal(h.pending.size,0);
 h.c.request();h.flush(1000);assert.equal(arrived,1);assert.equal(h.scrolls.length,3);
});

test('navigation destinations are bounded to the document scroll range',t=>{
 const h=harness(t);
 h.c.scrollTo(20000,{duration:.1});h.flush(0);h.flush(100);assert.equal(h.win.scrollY,11200);
 h.c.scrollTo(-200,{duration:.1});h.flush(200);h.flush(300);assert.equal(h.win.scrollY,0);
});

for(const [surface,type,event] of [
 ['win','wheel',{}],['win','touchstart',{}],['doc','pointerdown',{}],
 ['doc','focusin',{}],['doc','keydown',{key:'PageDown'}],
 ['win','hashchange',{}],['win','popstate',{}]
])test(`${type} cancels explicit navigation without moving again or firing arrival`,t=>{
 const h=harness(t);let arrived=0;
 h.c.scrollTo(5000,{onComplete:()=>arrived++});h.flush(0);h.flush(100);
 const position=h.win.scrollY,count=h.scrolls.length;
 h[surface].emit(type,event);assert.equal(h.html.dataset.chapterJump,undefined);h.flush(1000);
 assert.equal(h.win.scrollY,position);assert.equal(h.scrolls.length,count);assert.equal(arrived,0);assert.equal(h.pending.size,0);
});

test('dialog locks restore overflow while navigation keeps the sticky scroll ancestor unchanged',t=>{
 const h=harness(t);h.html.style.overflow='clip';
 let arrived=0;h.c.scrollTo(5000,{onComplete:()=>arrived++});h.flush(0);
 h.setDialog(true);assert.equal(h.html.style.overflow,'hidden');assert.equal(h.html.dataset.scrollLocked,'true');
 assert.equal(h.html.dataset.chapterJump,undefined);h.flush(1000);assert.equal(arrived,0);
 h.setMenu(true);h.setDialog(false);assert.equal(h.html.style.overflow,'clip');
 h.setMenu(false);assert.equal(h.html.style.overflow,'clip');assert.equal(h.html.dataset.scrollLocked,undefined);
 h.setDialog(true);h.c.dispose();assert.equal(h.html.style.overflow,'clip');assert.equal(h.html.dataset.scrollLocked,undefined);
});

test('a file preview nested in the workflow modal preserves the sticky rail and releases wheel input on exit',t=>{
 const h=harness(t);
 h.workflowDialog.open=true;h.c.syncLock();
 h.setDialog(true);h.setDialog(false);
 assert.equal(h.html.style.overflow,'auto');
 h.workflowDialog.open=false;h.c.syncLock();
 assert.equal(h.html.dataset.scrollLocked,undefined);
 h.setDialog(true);assert.equal(h.html.dataset.scrollLocked,'true');
});

test('system and in-app reduced motion make navigation immediate and complete synchronously',t=>{
 const h=harness(t);let arrived=0;
 h.media.reduce.matches=true;h.media.reduce.emit('change');
 h.c.scrollTo(3000,{onComplete:()=>arrived++});assert.deepEqual(h.scrolls.at(-1),{top:3000,behavior:'instant'});assert.equal(arrived,1);
 assert.equal(h.html.dataset.chapterJump,undefined);h.flush();assert.equal(arrived,1);
 h.media.reduce.matches=false;h.media.reduce.emit('change');
 h.html.dataset.reducedMotion='true';h.mutate(h.html);
 h.c.scrollTo(1000,{onComplete:()=>arrived++});assert.deepEqual(h.scrolls.at(-1),{top:1000,behavior:'instant'});assert.equal(arrived,2);
 assert.equal(h.html.dataset.chapterJump,undefined);assert.equal(h.engineCreations(),0);
});

test('disposal cancels navigation and removes observers, listeners, frames and subscriptions',t=>{
 const h=harness(t);let updates=0,arrived=0;h.c.subscribe(()=>updates++);
 h.c.scrollTo(4000,{onComplete:()=>arrived++});h.flush(0);const count=updates,scrollCount=h.scrolls.length;
 h.c.dispose();h.c.dispose();assert.equal(h.pending.size,0);assert.ok(h.observers.every(o=>o.dead));
 for(const node of [h.win,h.doc,h.root,h.media.reduce,h.media.coarse])for(const entries of node.listeners.values())assert.equal(entries.size,0);
 h.win.emit('scroll');h.c.request();h.flush(1000);
 assert.equal(updates,count);assert.equal(arrived,0);assert.equal(h.scrolls.length,scrollCount);
 assert.equal(h.html.dataset.scrollEngine,undefined);assert.equal(h.html.dataset.chapterJump,undefined);
});

test('a supplied ticker owns the frame clock, uses seconds for navigation, and detaches on disposal',t=>{
 const h=harness(t);h.c.dispose();const callbacks=new Set();let updates=0,arrived=0;
 const ticker={add:fn=>callbacks.add(fn),remove:fn=>callbacks.delete(fn)};
 const c=mountDynamicScroll(h.root,{ticker});t.after(()=>c.dispose());c.subscribe(()=>updates++);
 const tick=seconds=>{for(const fn of callbacks)fn(seconds);};
 assert.equal(h.pending.size,0);assert.equal(callbacks.size,1);
 tick(1);assert.equal(updates,1);tick(1.1);assert.equal(updates,1);
 h.win.emit('scroll');tick(1.2);assert.equal(updates,2);
 c.scrollTo(2000,{duration:1,onComplete:()=>arrived++});tick(2);tick(2.5);
 assert.ok(h.win.scrollY>120&&h.win.scrollY<2000);tick(3);
 assert.equal(h.win.scrollY,2000);assert.equal(arrived,1);assert.equal(h.pending.size,0);
 const count=updates;tick(3.1);assert.equal(updates,count);
 c.dispose();assert.equal(callbacks.size,0);
});

test('chapter easing is monotonic with exact endpoints',()=>{
 assert.equal(chapterEase(0),0);assert.equal(chapterEase(1),1);let last=0;
 for(let i=1;i<=100;i++){const value=chapterEase(i/100);assert.ok(value>=last&&value<=1);last=value;}
});

test('navigation blocks page wheel, touch and scrolling keys while allowing its own panel to scroll',t=>{
 const h=harness(t);let blocked=0;const outside={cancelable:true,target:{closest:()=>null},preventDefault(){blocked++;}};
 h.setMenu(true);assert.equal(h.html.style.overflow,'auto');
 for(const type of ['wheel','touchmove','keydown'])h.doc.emit(type,{...outside,type,key:'PageDown'});
 assert.equal(blocked,3);assert.equal(h.win.scrollY,120);
 h.doc.emit('wheel',{...outside,type:'wheel',target:{closest:()=>({})}});assert.equal(blocked,3);
 h.setMenu(false);h.doc.emit('wheel',{...outside,type:'wheel'});assert.equal(blocked,3);
});
