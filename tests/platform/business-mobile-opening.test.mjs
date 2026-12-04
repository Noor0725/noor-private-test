import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {openingKineticValues} from '../../public/js/opening-kinetic.js';
import {mountNarrativeMotion} from '../../public/js/narrative-motion.js';

const target=()=>({listeners:new Map(),addEventListener(type,fn){const list=this.listeners.get(type)||new Set();list.add(fn);this.listeners.set(type,list);},removeEventListener(type,fn){this.listeners.get(type)?.delete(fn);},emit(type,event={}){for(const fn of this.listeners.get(type)||[])fn(event);}});
const node=(height)=>({...target(),dataset:{},offsetTop:0,offsetHeight:height,offsetParent:null,style:{values:new Map(),setProperty(key,value){this.values.set(key,value);}},querySelector:()=>null});

test('compact opening retains a small native-scroll scale and uncropped film',()=>{
 const start=openingKineticValues(0,{compact:true}),mid=openingKineticValues(.5,{compact:true}),end=openingKineticValues(1,{compact:true});
 assert.equal(start['--opening-scale'],'1.0000');assert.equal(mid['--opening-scale'],'0.9600');assert.equal(end['--opening-scale'],'0.9200');
 assert.equal(end['--opening-inner-zoom'],'1.0000');assert.notEqual(start['--opening-control-x'],end['--opening-control-x']);
 assert.equal(openingKineticValues(1)['--opening-scale'],'0.5800','desktop art direction is unchanged');
});

test('touch scroll moves the opening, toolbar height changes do not reset it, and reduced motion still stops it',t=>{
 const originals=new Map(['window','document','MutationObserver','cancelAnimationFrame'].map(key=>[key,globalThis[key]]));
 class Observer{observe(){}disconnect(){}}
 const coarse={...target(),matches:true},reduced={...target(),matches:false},compact={...target(),matches:true};
 const win={...target(),scrollY:0,innerHeight:844,ResizeObserver:Observer,matchMedia:q=>q.includes('max-width')?compact:q.includes('prefers-reduced')?reduced:coarse};
 const doc={...target(),hidden:false,documentElement:{dataset:{}}};
 Object.assign(globalThis,{window:win,document:doc,MutationObserver:Observer,cancelAnimationFrame(){}});
 let stop; t.after(()=>{stop?.();for(const [key,value] of originals){if(value===undefined)delete globalThis[key];else globalThis[key]=value;}});
 const opening=node(1104),stage=node(844),chapter=node(1104),root={...target(),querySelectorAll:q=>q==='.dynamic-chapter'?[chapter]:[],querySelector:q=>q==='[data-narrative-opening]'?opening:null};
 chapter.dataset.chapter='overview';opening.querySelector=q=>q==='.narrative-opening-sticky'?stage:null;
 let tick;stop=mountNarrativeMotion(root,()=>{},{request(){},subscribe(fn){tick=fn;return()=>{};}});
 assert.equal(opening.style.values.get('--overview-loop-state'),'running','start the signature and type sequence without a scroll gesture');
 win.scrollY=130;tick();
 const before=opening.style.values.get('--opening-progress');assert.equal(before,'0.5000');
 assert.equal(opening.dataset.signatureComplete,undefined);
 assert.equal(opening.style.values.get('--overview-loop-state'),'running','partial scroll leaves the same timeline running');
 win.innerHeight=644;win.emit('resize');tick();assert.equal(opening.style.values.get('--opening-progress'),before);
 root.emit('pointerdown',{pointerType:'touch',target:{closest:()=>({})}});win.scrollY=200;tick();
 assert.ok(Number(opening.style.values.get('--opening-progress'))>.5,'a touch on the film must not hold a scroll gesture');
 assert.equal(opening.dataset.signatureComplete,'true');
 assert.equal(opening.style.values.get('--overview-loop-state'),'running');
 win.scrollY=0;tick();
 assert.equal(opening.dataset.signatureComplete,'true','scrolling back preserves the completed signature');
 assert.equal(opening.style.values.get('--overview-loop-state'),'running','scrolling back does not restart the loop');
 win.scrollY=1200;tick();assert.equal(opening.style.values.get('--overview-loop-state'),'paused','offscreen animation pauses without losing completion');
 win.scrollY=0;
 reduced.matches=true;tick();assert.equal(opening.style.values.get('--opening-progress'),'0.0000');
 assert.equal(opening.style.values.get('--overview-loop-state'),'running','overview marquee remains active under reduced motion');
 reduced.matches=false;doc.documentElement.dataset.reducedMotion='true';tick();assert.equal(opening.style.values.get('--opening-scale'),'1.0000');
});

test('compact opening has stable viewport units, readable summary flow and a short-window escape',()=>{
 const css=fs.readFileSync(new URL('../../public/css/business-mobile-opening.css',import.meta.url),'utf8');
 assert.match(css,/height:100svh/);assert.doesNotMatch(css,/\b100dvh\b/);
 assert.match(css,/narrative-now\s*\{\s*position:relative/);
 assert.match(css,/@media \(max-height:620px\) and \(pointer:coarse\)/);
 assert.match(css,/narrative-opening-sticky \{position:relative;height:auto;min-height:0/);
 assert.match(css,/prefers-reduced-motion:reduce/);
});
