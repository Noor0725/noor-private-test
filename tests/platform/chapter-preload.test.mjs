import test from 'node:test';
import assert from 'node:assert/strict';

const tick=()=>new Promise(resolve=>setImmediate(resolve));
async function until(check){
 for(let i=0;i<100;i++){
  if(check())return;
  await tick();
 }
 assert.fail('chapter loading did not settle');
}

let fixture=0;
async function setup(t,{coarse=true,saveData=false,effectiveType='4g',stallWorker=false,resources=[]}={}){
 const calls=[],decoded=[],marks=[],pending=new Map();
 const connection=Object.assign(new EventTarget(),{saveData,effectiveType});
 const window=Object.assign(new EventTarget(),{requestIdleCallback:setImmediate});
 const sheet=Object.assign(new EventTarget(),{dataset:{chapterFonts:'/fonts.css'}});
 const document=Object.assign(new EventTarget(),{
  hidden:false,readyState:'complete',fonts:{ready:Promise.resolve()},documentElement:{dataset:{}},
  querySelector:()=>sheet
 });
 const images={},chapters={};
 for(const id of ['overview','workflows','projects','artifacts','activity','library','agents']){
  const image=images[id]={
   isConnected:true,tagName:'IMG',dataset:{chapterSrc:'/assets/'+id+'.webp',chapterAttr:'src'},
   setAttribute(attr,url){this[attr]=url;},
   matches:selector=>!selector.includes('data-bg-project')&&!selector.includes('dynamic-chapter'),closest:()=>null
  };
  chapters[id]={
   id:'chapter-'+id,querySelector:()=>image,querySelectorAll:()=>[image],hasAttribute:()=>false,removeAttribute(){},
   matches:selector=>selector.includes('dynamic-chapter')
  };
 }
 const root={isConnected:true,querySelector:selector=>chapters[selector.replace('#chapter-','')],querySelectorAll:()=>[]};
 let observe;
 const navigator={connection,onLine:true};
 if(stallWorker)navigator.serviceWorker=Object.assign(new EventTarget(),{register:()=>new Promise(()=>{})});
 const mocks={
  navigator,window,document,isSecureContext:true,CSS:{escape:id=>id},
  location:new URL('https://noor.test/#/overview'),
  requestAnimationFrame:setImmediate,matchMedia:q=>({matches:q.includes('coarse')===coarse}),
  performance:{mark:name=>marks.push(name),getEntriesByType:()=>resources},
  IntersectionObserver:class{constructor(handler){observe=handler;}observe(){}disconnect(){}},
  Image:class{decode(){decoded.push(this);return Promise.resolve();}},
  fetch:(url,{signal})=>{
   assert.ok(!pending.has(url),'duplicated warmup');
   calls.push(url);
   return new Promise((resolve,reject)=>{
    const finish=ok=>{pending.delete(url);resolve({ok,blob:async()=>new Blob()});};
    pending.set(url,finish);
    signal.addEventListener('abort',()=>{pending.delete(url);reject(signal.reason);},{once:true});
   });
  }
 };
 for(const [key,value] of Object.entries(mocks)){
  const prior=Object.getOwnPropertyDescriptor(globalThis,key);
  Object.defineProperty(globalThis,key,{configurable:true,value});
  t.after(()=>{if(prior)Object.defineProperty(globalThis,key,prior);else delete globalThis[key];});
 }
 const api=await import('../../public/js/chapter-assets.js?fixture='+ ++fixture);
 const intent=id=>{
  const event=new Event('touchstart');
  const handler=()=>({dataset:{streamJump:id}});
  document.closest=handler;
  document.dispatchEvent(event);
  delete document.closest;
 };
 async function finishAll(limit=2){
  await until(()=>{
   assert.ok(pending.size<=limit);
   for(const finish of pending.values())finish(true);
   return marks.includes('noor-prefetch-complete');
  });
  await tick();
 }
 api.refreshChapterAssets(root);
 return {api,root,marks,images,chapters,calls,decoded,pending,finishAll,connection,sheet,intent,observe};
}

test('bounded touch prefetch shares an in-flight image, honors intent and skips the decoded poster',async t=>{
 const {api,root,marks,images,calls,decoded,pending,finishAll,intent}=await setup(t);
 await until(()=>pending.size===2);
 assert.deepEqual(marks,['noor-first-screen','noor-prefetch-start']);
 assert.ok(!calls.includes(images.overview.src));
 assert.equal(calls[1],images.workflows.dataset.chapterSrc);
 intent('workflows');
 api.revealChapterImage(images.workflows);
 assert.equal(decoded.length,1);
 pending.get(calls[1])(true);
 await until(()=>!!images.workflows.src);
 assert.equal(decoded[1].fetchPriority,'high');
 assert.equal(calls.filter(url=>url===images.workflows.src).length,1);
 intent('agents');
 assert.equal(decoded.at(-1).src,images.agents.dataset.chapterSrc);
 await finishAll();
 assert.equal(new Set(calls).size,calls.length);
 const count=calls.length;
 api.refreshChapterAssets(root);
 await until(()=>marks.filter(name=>name==='noor-prefetch-complete').length===2);
 assert.equal(calls.length,count);
});

test('3g runs a single speculative transfer and a failed warmup still reveals the full image',async t=>{
 const {api,images,calls,pending,finishAll}=await setup(t,{effectiveType:'3g'});
 await until(()=>pending.size===1);
 pending.get(calls[0])(true);
 await until(()=>calls.length===2);
 api.revealChapterImage(images.workflows);
 pending.get(calls[1])(false);
 await until(()=>!!images.workflows.src);
 assert.equal(images.workflows.src,images.workflows.dataset.chapterSrc);
 await finishAll(1);
});

test('3g over a high-latency link can use two lanes after a measured fast shell transfer',async t=>{
 const resource={name:'/noor-visual/release/workspace.js',startTime:100,responseEnd:1100,transferSize:512300,encodedBodySize:512000};
 const {pending,finishAll}=await setup(t,{effectiveType:'3g',resources:[resource]});
 await until(()=>pending.size===2);
 await finishAll();
});

test('cache hits, slow loads and unrelated transfers never promote a slow connection',async t=>{
 const shell={name:'/assets/first.webp',startTime:100,responseEnd:2100,transferSize:220300,encodedBodySize:220000};
 const resources=[shell,{...shell,transferSize:0,encodedBodySize:9000000},{...shell,deliveryType:'cache',transferSize:8000000,encodedBodySize:8000000},
  {...shell,name:'https://elsewhere.test/assets/image.png',transferSize:5000300,encodedBodySize:5000000},
  {...shell,name:'/api/files',transferSize:5000300,encodedBodySize:5000000}];
 const {finishAll}=await setup(t,{effectiveType:'3g',resources});
 await finishAll(1);
});

test('visible priority can escape a hung mobile transfer without restarting a healthy one',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const {api,images,calls,pending,finishAll}=await setup(t);
 await until(()=>pending.size===2);
 api.revealChapterImage(images.workflows);
 t.mock.timers.tick(1499);
 assert.equal(pending.size,2);
 t.mock.timers.tick(1);
 await until(()=>!!images.workflows.src);
 assert.equal(images.workflows.src,calls[1]);
 assert.ok(pending.has(calls[0]));
 await finishAll();
});

test('data saver defers optional assets, then loads visible chapters and resumes on connection change',async t=>{
 const {marks,calls,connection,chapters,observe,sheet,finishAll}=await setup(t,{saveData:true});
 await until(()=>marks.includes('noor-prefetch-start'));
 assert.deepEqual(calls,[]);
 assert.equal(sheet.href,undefined);
 observe([{isIntersecting:true,target:chapters.library}]);
 await until(()=>sheet.href==='/fonts.css');
 sheet.dispatchEvent(new Event('error'));
 sheet.href='';
 connection.saveData=false;
 connection.dispatchEvent(new Event('change'));
 await finishAll();
 assert.equal(sheet.href,'/fonts.css');
});

test('a fine pointer reuses decoded assets across repeated intent, including the agents chapter',async t=>{
 const {images,calls,decoded,intent,finishAll}=await setup(t,{coarse:false});
 await finishAll();
 assert.deepEqual(calls,[]);
 assert.ok(!decoded.some(image=>image.src===images.agents.dataset.chapterSrc));
 intent('agents');intent('agents');
 await tick();await tick();
 assert.equal(new Set(decoded.map(image=>image.src)).size,decoded.length);
 assert.equal(decoded.at(-1).src,images.agents.dataset.chapterSrc);
});

test('a stalled optional worker never holds video playback past the first-screen grace period',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const {api,marks,finishAll}=await setup(t,{stallWorker:true});
 await api.afterFirstScreen();
 await tick();
 assert.deepEqual(marks,['noor-first-screen']);
 t.mock.timers.tick(1200);
 await until(()=>marks.includes('noor-prefetch-start'));
 await api.afterPosterAndCache();
 await finishAll();
});
