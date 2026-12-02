import {filmVisibility} from './fixtures/film-visibility.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
let sequence=0;
async function fixture({reduced=false,deferred=false}={}){
 const {mountChapterVideos}=await import(`../../public/js/chapter-video.js?overlay=${++sequence}`);
 const keys=['window','document','navigator','localStorage','MutationObserver','ResizeObserver','IntersectionObserver'];
 const prior=new Map(keys.map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
 class Element extends EventTarget{
  constructor(){super();this.dataset={};this.attributes=new Map();this.isConnected=true;this.blocked=false;}
  setAttribute(key,value){this.attributes.set(key,value);}removeAttribute(key){this.attributes.delete(key);}
  querySelectorAll(){return [];}matches(){return false;}closest(){return this.blocked?this:null;}
  emit(type){this.dispatchEvent(new Event(type));}
 }
 const win=new Element(),doc=new Element(),root=new Element(),frames=new Map(),warmed=[];let frame=0,resolvePlay;
 Object.assign(win,{innerHeight:800,requestAnimationFrame:fn=>{frames.set(++frame,fn);return frame;},cancelAnimationFrame:id=>frames.delete(id),matchMedia:()=>Object.assign(new Element(),{matches:reduced})});
 doc.documentElement={dataset:{},clientHeight:800};doc.hidden=false;
 const entries=['credit','settings'].map(id=>{
  const figure=new Element(),video=new Element(),stage=new Element(),status=new Element();figure.dataset.videoId=id;
  // Both rectangles deliberately remain in view: modal eligibility must win.
  stage.getBoundingClientRect=()=>({top:100,bottom:700,height:600});
  figure.blocked=id==='settings';
  Object.assign(video,{paused:true,currentTime:0,duration:10,readyState:4,loads:0,plays:0,buffered:{length:0},seekable:{length:0},
   load(){this.loads++;},pause(){this.paused=true;this.emit('pause');},play(){this.plays++;if(deferred&&id==='credit')return new Promise(resolve=>{resolvePlay=()=>{this.paused=false;this.emit('playing');resolve();};});this.paused=false;this.emit('playing');return Promise.resolve();}});
  figure.querySelector=selector=>({'[data-chapter-video-media]':video,'[data-chapter-video-stage]':stage,'[data-chapter-video-status]':status})[selector];
  return {figure,video,stage};
 });
 root.querySelectorAll=selector=>selector==='[data-chapter-video]'?entries.map(entry=>entry.figure):[];
 const visibility=filmVisibility(entries);
 const globals={IntersectionObserver:visibility.Observer,window:win,document:doc,navigator:{},localStorage:{getItem:()=>null},MutationObserver:class{observe(){}disconnect(){}},ResizeObserver:class{observe(){}disconnect(){}}};
 for(const [key,value]of Object.entries(globals))Object.defineProperty(globalThis,key,{value,writable:true,configurable:true});
 const stop=mountChapterVideos(root,{warmAsset:path=>{warmed.push(path);return false;}});
 const paint=async()=>{visibility.update();const pending=[...frames.values()];frames.clear();pending.forEach(fn=>fn());await Promise.resolve();await Promise.resolve();};
 return {root,entries,frames,warmed,paint,resolvePlay:()=>resolvePlay?.(),cleanup(){stop();for(const[key,descriptor]of prior){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];}}};
}

test('settings events pause inert backgrounds, select the modal film, and restore native buffers and time',async()=>{
 const h=await fixture();try{
  const [background,settings]=h.entries;
  await h.paint();assert.equal(background.video.plays,1);assert.equal(settings.video.loads,0);
  background.video.emit('loadedmetadata');background.video.currentTime=3.25;
  // A closed settings surface must not be prefetched from the background.
  background.video.buffered={length:1,start:()=>0,end:()=>10};background.video.emit('progress');assert.equal(h.warmed.length,0);
  background.figure.blocked=true;settings.figure.blocked=false;settings.stage.blocked=true;
  h.root.emit('noor:settings-opening');await h.paint();
  assert.equal(background.video.paused,true);assert.equal(settings.video.loads,0);
  settings.stage.blocked=false;h.root.emit('noor:settings-opened');await h.paint();
  assert.equal(settings.video.plays,1);assert.equal(background.figure.dataset.videoActive,'false');
  settings.figure.blocked=true;background.figure.blocked=false;h.root.emit('noor:settings-closed');await h.paint();
  assert.equal(settings.video.paused,true);assert.equal(background.video.plays,2);
  assert.equal(background.video.loads,1);assert.equal(settings.video.loads,1);assert.equal(background.video.currentTime,3.25);
 }finally{h.cleanup();}
});

test('a play promise resolving after its ancestor becomes inert cannot restart the background',async()=>{
 const h=await fixture({deferred:true});try{
  await h.paint();const background=h.entries[0];
  background.figure.blocked=true;h.resolvePlay();await Promise.resolve();await Promise.resolve();
  assert.equal(background.video.paused,true);
  h.root.emit('noor:settings-opening');await h.paint();assert.equal(background.figure.dataset.videoActive,'false');
 }finally{h.cleanup();}
});

test('hidden manual focus is cleared, reduced motion is respected, and disposed overlay events do nothing',async()=>{
 const h=await fixture({reduced:true});try{
  await h.paint();const [background,settings]=h.entries;
  background.video.emit('click');await h.paint();assert.equal(background.video.plays,1);
  background.figure.blocked=true;settings.figure.blocked=false;
  h.root.emit('noor:settings-opened');await h.paint();
  assert.equal(background.video.paused,true);assert.equal(settings.video.plays,0);
  assert.equal(background.figure.dataset.videoActive,'false');
 }finally{h.cleanup();}
 h.root.emit('noor:settings-opened');h.root.emit('noor:settings-closed');assert.equal(h.frames.size,0);
});
