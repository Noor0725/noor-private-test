import {filmVisibility} from './fixtures/film-visibility.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {streamMarkup,updateStreamMarkup} from '../../public/js/dynamic-stream.js';
import {emptyPersonalWorkspace} from '../../public/js/personal-workspace.js';
import {overview,renderPage} from '../../public/js/workflow-views.js';
import {assertOriginalVideo,originalVideoFiles} from './fixtures/selected-media.mjs';
let fixtureId=0;
async function mediaFixture(){
 const {mountChapterVideos}=await import(`../../public/js/chapter-video.js?lifecycle=${++fixtureId}`);
 const names=['window','document','navigator','localStorage','MutationObserver','ResizeObserver','IntersectionObserver'];
 const prior=new Map(names.map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 class Node extends EventTarget{constructor(){super();this.dataset={};this.attrs=new Map();}setAttribute(k,v){this.attrs.set(k,v);}removeAttribute(k){this.attrs.delete(k);}querySelectorAll(){return [];}matches(){return false;}emit(type){this.dispatchEvent(new Event(type));}}
 const win=new Node(),doc=new Node(),root=new Node(),frames=new Map();let frame=0;
 Object.assign(win,{innerHeight:800,requestAnimationFrame:fn=>{frames.set(++frame,fn);return frame;},cancelAnimationFrame:id=>frames.delete(id),matchMedia:()=>Object.assign(new Node(),{matches:false})});
 doc.documentElement={dataset:{},clientHeight:800};doc.hidden=false;
 const entries=['overview','projects','workflows'].map((id,index)=>{
  const figure=new Node(),video=new Node(),stage=new Node(),status=new Node();
  figure.dataset.videoId=id;let top=index*1000;
  stage.getBoundingClientRect=()=>({top,bottom:top+400,height:400});
  Object.assign(video,{paused:true,readyState:4,currentTime:0,duration:10,loads:0,plays:0,buffered:{length:0},seekable:{length:0},
   load(){this.loads++;},play(){this.plays++;this.paused=false;this.emit('playing');return Promise.resolve();},pause(){this.paused=true;this.emit('pause');}});
  figure.querySelector=s=>({'[data-chapter-video-media]':video,'[data-chapter-video-stage]':stage,'[data-chapter-video-status]':status})[s];
  return {id,figure,video,stage,setTop:v=>top=v};
 });
 root.querySelectorAll=s=>s==='[data-chapter-video]'?entries.map(x=>x.figure):[];
 const visibility=filmVisibility(entries);
 const values={IntersectionObserver:visibility.Observer,window:win,document:doc,navigator:{},localStorage:{getItem:()=>null},MutationObserver:class{observe(){}disconnect(){}},ResizeObserver:class{observe(){}disconnect(){}}};
 for(const [k,value]of Object.entries(values))Object.defineProperty(globalThis,k,{value,writable:true,configurable:true});
 const stop=mountChapterVideos(root);
 const paint=async()=>{visibility.update();const work=[...frames.values()];frames.clear();work.forEach(fn=>fn());await Promise.resolve();};
 return {root,entries,win,doc,paint,visibility:()=>visibility.update(),cleanup(){stop();for(const[k,d]of prior){if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}}};
}
test('loading markup keeps eight original films and the agents still without fabricated records or collage media',()=>{
 const html=streamMarkup(emptyPersonalWorkspace(),['overview'],new URLSearchParams(),renderPage,overview,{loading:true});
 assert.equal((html.match(/data-stream-loading/g)||[]).length,9);
 assert.equal((html.match(/data-chapter-video-media/g)||[]).length,8);
 const ids=[...html.matchAll(/data-video-id="([^"]+)"/g)].map(m=>m[1]);
 assert.deepEqual([...ids].sort(),Object.keys(originalVideoFiles).sort());
 assert.equal(new Set(ids).size,8);
 for(const id of Object.keys(originalVideoFiles))assertOriginalVideo(html,id);
 assert.equal((html.match(/class="demo-heading editorial-heading"/g)||[]).length,8);
 assert.equal((html.match(/agents-source-original-still-20261029\.png/g)||[]).length,1);
 assert.doesNotMatch(html,/assets\/study-media|workflow-gallery|workflow-scene|project-aperture/);
 assert.match(html,/<strong>—<\/strong>/);
 assert.doesNotMatch(html,/暂无符合条件|data-action="agent-register"/);
 const failed=streamMarkup(emptyPersonalWorkspace(),['overview'],new URLSearchParams(),renderPage,overview,{loading:true,readFailed:true});
 assert.match(failed,/记录暂不可读取/);assert.doesNotMatch(failed,/正在读取已保存记录/);
 assert.equal((failed.match(/data-chapter-video-media/g)||[]).length,8);
});
test('visible playback starts once and buffered video leaves offscreen clips unloaded',async()=>{
 const f=await mediaFixture();try{
  await f.paint();const first=f.entries[0].video;
  assert.equal(first.loads,1);assert.equal(first.plays,1);assert.equal(first.loop,false);
  assert.equal(f.entries[1].video.loads,0);
  first.emit('loadedmetadata');first.buffered={length:1,start:()=>0,end:()=>10};first.emit('progress');first.emit('timeupdate');
  assert.equal(f.entries[1].video.loads,0);assert.equal(f.entries[2].video.loads,0);
  f.root.emit('noor:content-update');await f.paint();
  assert.equal(first.loads,1);assert.equal(first.plays,1);
 }finally{f.cleanup();}
});
test('hiding pauses playback, and chapter jumps retain native source and position',async()=>{
 const f=await mediaFixture();try{
  await f.paint();const first=f.entries[0].video,second=f.entries[1].video;
  first.emit('loadedmetadata');first.currentTime=3.25;first.buffered={length:1,start:()=>0,end:()=>10};first.emit('progress');
  f.doc.hidden=true;f.doc.emit('visibilitychange');await f.paint();
  assert.equal(first.paused,true);assert.equal(second.loads,0);
  f.doc.hidden=false;f.doc.emit('visibilitychange');await f.paint();assert.equal(first.paused,false);assert.equal(first.currentTime,3.25);assert.equal(first.loads,1);
  f.entries[0].setTop(-1000);f.entries[1].setTop(0);f.visibility();assert.equal(first.paused,true);await f.paint();assert.equal(second.loads,1);
  f.entries[0].setTop(0);f.entries[1].setTop(1000);f.win.emit('scroll');await f.paint();assert.equal(first.loads,1);assert.equal(first.currentTime,3.25);
 }finally{f.cleanup();}
});
test('manual pause and ended clips do not restart after visibility or business updates',async()=>{
 const f=await mediaFixture();try{
  await f.paint();const video=f.entries[0].video;
  video.emit('click');await f.paint();assert.equal(video.paused,true);
  f.doc.hidden=true;f.doc.emit('visibilitychange');f.doc.hidden=false;f.doc.emit('visibilitychange');f.root.emit('noor:content-update');await f.paint();assert.equal(video.plays,1);
  video.emit('click');await f.paint();assert.equal(video.plays,2);
  video.currentTime=10;video.paused=true;video.emit('ended');await f.paint();f.root.emit('noor:content-update');await f.paint();assert.equal(video.plays,2);assert.equal(video.loop,false);
 }finally{f.cleanup();}
});
test('startup overlaps CSS/module loading while writes remain uncached and revision-bound',()=>{
 const read=p=>fs.readFileSync(new URL('../../'+p,import.meta.url),'utf8');
 assert.match(read('public/js/boot.js'),/Promise\.all\(\[presentationReady,import\('\.\/app\.js'\)\]\)/);
 assert.match(read('public/js/boot.js'),/await app\.startWorkspace\(\)/);
 assert.match(read('scripts/bundle-chapters.mjs'),/await startWorkspace\(\)/);
 const app=read('public/js/app.js');
 assert.match(app,/if\(showcaseOwnerAccess\)await readOwnerCloud\(\)/);
 assert.doesNotMatch(app,/if\(sharedCloud\)\{\s*void readOwnerCloud\(\)/);
 assert.match(read('public/js/cloud-client.js'),/cache:'no-store'/);
 assert.match(read('public/js/cloud-client.js'),/expectedRevision:revision/);
 assert.match(String(updateStreamMarkup),/body\.replaceChildren/);
 assert.doesNotMatch(String(updateStreamMarkup),/\.demo-heading.*replaceChildren|video.*removeAttribute/);
});
