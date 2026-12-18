import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createVisualCache,parseRange,isCompleteResponse,CORE_PREFIX,MEDIA_CACHE} from '../../public/js/visual-cache-sw-runtime.js';
import {buildVisualRelease} from '../../scripts/build-visual-cache.mjs';
const origin='https://noor.test',hash=s=>createHash('sha256').update(s).digest('hex');
const asset=(name,body)=>({path:'/assets/'+name,size:Buffer.byteLength(body),sha256:hash(body),type:name.endsWith('.mp4')?'video/mp4':'image/png'});
const full=(body,headers={})=>new Response(body,{headers:{'content-length':String(Buffer.byteLength(body)),...headers}});
const req=(pathname,range)=>new Request(origin+pathname,{headers:range?{Range:range}:{}});
const tick=()=>new Promise(resolve=>setImmediate(resolve));
class MemoryCache{
 constructor(owner){this.owner=owner;this.rows=new Map();}
 key(value){return typeof value==='string'?value:value.url;}
 async match(value){return this.rows.get(this.key(value))?.clone();}
 async put(value,response){if(this.owner.failPut)throw new DOMException('full','QuotaExceededError');const bytes=await response.arrayBuffer();this.rows.set(this.key(value),new Response(bytes,{status:response.status,headers:response.headers}));}
 async keys(){return [...this.rows.keys()].map(url=>new Request(url));}
 async delete(value){return this.rows.delete(this.key(value));}
}
class MemoryStorage{
 constructor(){this.rows=new Map();this.failPut=false;this.failOpen=false;}
 async open(name){if(this.failOpen)throw Error('storage unavailable');if(!this.rows.has(name))this.rows.set(name,new MemoryCache(this));return this.rows.get(name);}
 async keys(){return [...this.rows.keys()];}
 async delete(name){return this.rows.delete(name);}
}
function setup({assets=[asset('movie.mp4','0123456789')],core=[],runtimeShell=false,release='release-a',storage=new MemoryStorage(),fetchImpl,budget}={}){
 const calls=[],waits=[];
 const runtime=createVisualCache({manifest:{release,assets,core,runtimeShell},origin,cacheStorage:storage,budget,fetchImpl:async request=>{calls.push(request);return fetchImpl?fetchImpl(request):full('0123456789');}});
 return {runtime,storage,calls,waits,handle:request=>runtime.handle(request,{waitUntil:p=>waits.push(p)}),flush:()=>Promise.all(waits)};
}
test('single byte ranges include open, bounded, suffix and unsatisfiable forms',()=>{
 assert.deepEqual(parseRange('bytes=0-',10),{start:0,end:9});assert.deepEqual(parseRange('bytes=2-999',10),{start:2,end:9});assert.deepEqual(parseRange('bytes=-3',10),{start:7,end:9});assert.deepEqual(parseRange('bytes=-100',10),{start:0,end:9});
 for(const value of ['bytes=10-','bytes=5-4','bytes=-0','bytes=-','bytes=0-1,3-4','items=1-2','bytes=x-4'])assert.equal(parseRange(value,10),null);
});
test('exact public GET allowlist excludes API, identity, files, HTML, writes, queries and cross-origin',()=>{
 const {runtime}=setup();
 assert.equal(runtime.matches(req('/assets/movie.mp4')),true);
 for(const request of [req('/api/noor/state'),req('/api/noor/files/a'),req('/signin-with-chatgpt'),req('/'),req('/assets/unknown.mp4'),req('/assets/movie.mp4?anything=1'),new Request('https://other.test/assets/movie.mp4'),new Request(origin+'/assets/movie.mp4',{method:'POST'})])assert.equal(runtime.matches(request),false);
});
test('partial 206 is passed through once but never promoted to full cache',async()=>{
 const h=setup({fetchImpl:()=>new Response('01234',{status:206,headers:{'Content-Range':'bytes 0-4/10','Content-Length':'5'}})});
 assert.equal(await (await h.handle(req('/assets/movie.mp4','bytes=0-4'))).text(),'01234');await h.flush();assert.equal(h.calls.length,1);assert.equal(await h.runtime.read(asset('movie.mp4','0123456789')),null);
});
test('a complete native full-span 206 is cached without a second network request; hot ranges are exact',async()=>{
 const h=setup({fetchImpl:()=>new Response('0123456789',{status:206,headers:{'Content-Range':'bytes 0-9/10','Content-Length':'10'}})});
 const first=await h.handle(req('/assets/movie.mp4','bytes=0-'));assert.equal(first.status,206);await h.flush();
 const part=await h.handle(req('/assets/movie.mp4','bytes=2-5'));assert.equal(part.status,206);assert.equal(part.headers.get('Content-Range'),'bytes 2-5/10');assert.equal(await part.text(),'2345');
 const suffix=await h.handle(req('/assets/movie.mp4','bytes=-2'));assert.equal(await suffix.text(),'89');
 const whole=await h.handle(req('/assets/movie.mp4'));assert.equal(whole.status,200);assert.equal(whole.headers.get('Content-Range'),null);assert.equal(await whole.text(),'0123456789');
 const invalid=await h.handle(req('/assets/movie.mp4','bytes=20-'));assert.equal(invalid.status,416);assert.equal(invalid.headers.get('Content-Range'),'bytes */10');assert.equal(await invalid.text(),'');
 const changed=await h.handle(new Request(origin+'/assets/movie.mp4',{headers:{Range:'bytes=2-3','If-Range':'"other"'}}));assert.equal(changed.status,200);assert.equal(h.calls.length,1);
});
test('wrong bytes, truncated bodies, no-store and credential-vary responses never become complete cache',async()=>{
 for(const response of [full('xxxxxxxxxx'),full('01234',{'content-length':'10'}),full('0123456789',{'cache-control':'private, no-store'}),full('0123456789',{vary:'Cookie'})]){
  const h=setup({fetchImpl:()=>response});await h.handle(req('/assets/movie.mp4'));await h.flush();assert.equal(await h.runtime.read(asset('movie.mp4','0123456789')),null);
 }
 assert.equal(isCompleteResponse(new Response('x',{status:200,headers:{'Content-Range':'bytes 0-0/10'}}),asset('movie.mp4','0123456789')),false);
});
test('decoded HTTP compression uses actual digest/length, not the compressed Content-Length',async()=>{
 const h=setup({fetchImpl:()=>full('0123456789',{'content-encoding':'gzip','content-length':'5'})});await h.handle(req('/assets/movie.mp4'));await h.flush();assert.ok(await h.runtime.read(asset('movie.mp4','0123456789')));
});
test('an interrupted, visible film resumes at the missing byte and reopens entirely from cache',async()=>{
 const bytes=Buffer.alloc(320*1024,57),cut=109731,item=asset('large.mp4',bytes);
 const h=setup({assets:[item],fetchImpl:request=>{
  const range=request.headers.get('range');
  if(range==='bytes=0-')return new Response(bytes.subarray(0,cut),{status:206,headers:{'Content-Range':`bytes 0-${bytes.length-1}/${bytes.length}`,'Content-Length':String(bytes.length)}});
  assert.equal(range,`bytes=${cut}-`);
  return new Response(bytes.subarray(cut),{status:206,headers:{'Content-Range':`bytes ${cut}-${bytes.length-1}/${bytes.length}`}});
 }});
 const response=await h.handle(req(item.path,'bytes=0-'));
 assert.deepEqual(Buffer.from(await response.arrayBuffer()),bytes);
 await h.flush();
 const repeat=await h.handle(req(item.path,'bytes=30-35'));
 assert.deepEqual(Buffer.from(await repeat.arrayBuffer()),bytes.subarray(30,36));
 assert.equal(h.calls.length,2);
});
test('a mismatched resumed byte range never enters the visual cache',async()=>{
 const bytes=Buffer.alloc(300*1024,42),item=asset('large.png',bytes);
 const h=setup({assets:[item],fetchImpl:request=>request.headers.has('range')
  ?new Response(bytes.subarray(0,16),{status:206,headers:{'Content-Range':`bytes 0-15/${bytes.length}`}})
  :full(bytes.subarray(0,128),{'Content-Length':String(bytes.length)})});
 await assert.rejects((await h.handle(req(item.path))).arrayBuffer(),/incomplete_visual_stream/);
 await h.flush();assert.equal(await h.runtime.read(item),null);
});
test('storage denial, quota failure and eviction all retain working network fallback',async()=>{
 for(const kind of ['failOpen','failPut']){const storage=new MemoryStorage();storage[kind]=true;const h=setup({storage});assert.equal(await (await h.handle(req('/assets/movie.mp4'))).text(),'0123456789');await h.flush();assert.equal(await h.runtime.read(asset('movie.mp4','0123456789')),null);}
 const h=setup();await h.handle(req('/assets/movie.mp4'));await h.flush();await h.storage.delete(MEDIA_CACHE);await h.handle(req('/assets/movie.mp4'));assert.equal(h.calls.length,2);await h.flush();
});
test('new core is atomic: failed install deletes only its incomplete cache and retains old usable version',async()=>{
 const storage=new MemoryStorage(),old=await storage.open(CORE_PREFIX+'old');await old.put(origin+'/old',full('old'));
 const core=[{...asset('one.js','one'),path:'/noor-visual/new/js/one.js',type:'text/javascript'},{...asset('two.css','two'),path:'/noor-visual/new/css/two.css',type:'text/css'}];
 const h=setup({storage,release:'new',core,fetchImpl:r=>full(r.url.endsWith('one.js')?'one':'bad')});
 await assert.rejects(h.runtime.install(),/integrity/);assert.equal(storage.rows.has(CORE_PREFIX+'new'),false);assert.equal(await (await old.match(origin+'/old')).text(),'old');
});
test('only first installation claims clients; updates keep browser waiting lifecycle and complete core cache',async()=>{
 const core=[{...asset('one.js','one'),path:'/noor-visual/a/js/one.js',type:'text/javascript'}],h=setup({core,fetchImpl:()=>full('one')});let claims=0;
 await h.runtime.install({firstInstall:true});await h.runtime.activate({claim:()=>{claims++;}});assert.equal(claims,1);
 await h.runtime.install({firstInstall:false});await h.runtime.activate({claim:()=>{claims++;}});assert.equal(claims,1);assert.equal(h.calls.length,1);
 const client=fs.readFileSync(new URL('../../public/js/visual-cache-client.js',import.meta.url),'utf8');assert.doesNotMatch(client,/\.skipWaiting\(|location\.reload\(|storage\.persist\(|Notification\.requestPermission/);
});
test('first shell claims once after both page load and activation, never on upgrade',async()=>{
 for(const pageFirst of [false,true]){
  for(const firstInstall of [true,false]){
   const {runtime}=setup({runtimeShell:true});let claims=0;
   await runtime.install({firstInstall});
   if(pageFirst)await runtime.pageReady();
   assert.equal(claims,0);
   await runtime.activate({claim:()=>{claims++;}});
   assert.equal(claims,Number(pageFirst&&firstInstall));
   await Promise.all([runtime.pageReady(),runtime.pageReady()]);
   assert.equal(claims,Number(firstInstall));
  }
 }
});
test('cache budget removes only oldest visual entries, never core or unrelated caches',async()=>{
 const assets=[asset('a.mp4','aaaa'),asset('b.mp4','bbbb')],h=setup({assets,budget:5,fetchImpl:r=>full(r.url.endsWith('a.mp4')?'aaaa':'bbbb')});
 const unrelated=await h.storage.open('customer-untouched');await unrelated.put(origin+'/saved',full('saved'));
 await h.handle(req('/assets/a.mp4'));await h.flush();await h.handle(req('/assets/b.mp4'));await h.flush();assert.equal(await h.runtime.read(assets[0]),null);assert.ok(await h.runtime.read(assets[1]));assert.equal(await (await unrelated.match(origin+'/saved')).text(),'saved');
});
test('cancel during initial cache lookup prevents an obsolete warm from starting',async()=>{
 const h=setup(),warm=h.runtime.warm('/assets/movie.mp4','client','cancel-now');h.runtime.cancel('client','cancel-now');assert.equal(await warm,false);assert.equal(h.calls.length,0);
});
test('visible start reuses a progressive warm stream before whole download/hash completes, and cancel cannot abort its clone',async()=>{
 let control,signal;const h=setup({fetchImpl:request=>{signal=request.signal;return new Response(new ReadableStream({start(c){control=c;c.enqueue(new TextEncoder().encode('012'));}}),{headers:{'content-length':'10'}});}});
 const warm=h.runtime.warm('/assets/movie.mp4','client','warm');await tick();
 const response=await h.handle(req('/assets/movie.mp4','bytes=0-'));assert.equal(response.status,200);assert.equal(h.calls.length,1);
 const reader=response.body.getReader();assert.equal(new TextDecoder().decode((await reader.read()).value),'012');h.runtime.cancel('client','warm');assert.equal(signal.aborted,false);
 control.enqueue(new TextEncoder().encode('3456789'));control.close();assert.equal(new TextDecoder().decode((await reader.read()).value),'3456789');assert.equal(await warm,true);assert.ok(await h.runtime.read(asset('movie.mp4','0123456789')));
});
test('visible request never waits for stalled speculative headers; aborts warm and forwards native Range immediately',async()=>{
 const h=setup({fetchImpl:request=>h.calls.length===1?new Promise((_resolve,reject)=>request.signal.addEventListener('abort',()=>reject(new DOMException('canceled','AbortError')),{once:true})):full('0123456789')});
 const warm=h.runtime.warm('/assets/movie.mp4','client','warm');await tick();const response=await h.handle(req('/assets/movie.mp4','bytes=0-'));assert.equal(await response.text(),'0123456789');assert.equal(h.calls.length,2);assert.equal(h.calls[1].headers.get('range'),'bytes=0-');assert.equal(await warm,false);await h.flush();
});
test('new speculative target cancels old pending warm; unlisted targets never fetch',async()=>{
 const assets=[asset('a.mp4','aaaa'),asset('b.mp4','bbbb')];let firstSignal;
 const h=setup({assets,fetchImpl:r=>r.url.endsWith('a.mp4')?new Promise((_resolve,reject)=>{firstSignal=r.signal;r.signal.addEventListener('abort',()=>reject(new DOMException('abort','AbortError')),{once:true});}):full('bbbb')});
 const a=h.runtime.warm('/assets/a.mp4','client','a');await tick();const b=h.runtime.warm('/assets/b.mp4','client','b');assert.equal(await a,false);assert.equal(firstSignal.aborted,true);assert.equal(await b,true);assert.equal(await h.runtime.warm('/api/noor/state','client','bad'),false);assert.equal(h.calls.length,2);
});
test('build emits immutable same-release JS/CSS paths without copying media, and rejects same-name media byte changes',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'noor-visual-build-'));
 for(const dir of ['public/assets','public/js','public/css','scripts'])fs.mkdirSync(path.join(root,dir),{recursive:true});
 fs.writeFileSync(path.join(root,'public/assets/scene.mp4'),'original');fs.writeFileSync(path.join(root,'public/js/app.js'),"import './other.js';const u=new URL('../assets/scene.mp4',import.meta.url);");fs.writeFileSync(path.join(root,'public/js/other.js'),'export const x=1;');fs.writeFileSync(path.join(root,'public/css/main.css'),"body{background:url('../assets/scene.mp4')}");
 const first=buildVisualRelease({root}),again=buildVisualRelease({root});assert.equal(first.release,again.release);
 assert.match(first.rewriteShell('<script src="./js/app.js"></script><meta data-dynamic-css="css/main.css">'),new RegExp('/noor-visual/'+first.release+'/js/app.js'));
 assert.equal(fs.existsSync(path.join(root,'public/noor-visual',first.release,'assets')),false);
 assert.match(fs.readFileSync(path.join(root,'public/noor-visual',first.release,'js/app.js'),'utf8'),/new URL\('\/assets/);
 fs.writeFileSync(path.join(root,'public/js/other.js'),'export const x=2;');assert.notEqual(buildVisualRelease({root}).release,first.release);
 fs.writeFileSync(path.join(root,'public/assets/scene.mp4'),'changed');assert.throws(()=>buildVisualRelease({root}),/new versioned filename/);
});
test('registration performs the initial check and later checks respect visibility throttling',async()=>{
 const names=['navigator','document','isSecureContext','setInterval'],prior=new Map(names.map(name=>[name,Object.getOwnPropertyDescriptor(globalThis,name)])),oldNow=Date.now;
 let at=1_000_000,updates=0,periodic;const listeners=new Map(),doc={hidden:false,addEventListener:(name,fn)=>listeners.set(name,fn)};
 const registration={update:()=>{updates++;return Promise.resolve();}};
 const values={navigator:{serviceWorker:{register:()=>Promise.resolve(registration)}},document:doc,isSecureContext:true,setInterval:(fn,ms)=>{assert.equal(ms,15*60_000);periodic=fn;return 1;}};
 try{
  for(const [name,value] of Object.entries(values))Object.defineProperty(globalThis,name,{value,writable:true,configurable:true});Date.now=()=>at;
  const client=await import('../../public/js/visual-cache-client.js?update-test');await client.startVisualCache();assert.equal(updates,0);
  listeners.get('visibilitychange')();assert.equal(updates,0);at+=5*60_000;doc.hidden=true;periodic();assert.equal(updates,0);
  doc.hidden=false;listeners.get('visibilitychange')();assert.equal(updates,1);at+=15*60_000;periodic();assert.equal(updates,2);
 }finally{Date.now=oldNow;for(const [name,descriptor] of prior){if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];}}
});

test('a verified asset below budget only looks up itself, then accounts for older releases before eviction',async()=>{
 const assets=Array.from({length:10},(_,i)=>asset('image-'+i+'.jpg','abc'));
 const h=setup({assets,budget:32,fetchImpl:()=>full('abc')});
 const cache=await h.storage.open(MEDIA_CACHE);
 const match=cache.match.bind(cache);
 let matches=0;
 cache.match=q=>{matches++;return match(q);};
 for(const item of assets.slice(0,9)){
  await h.handle(req(item.path));await h.flush();
 }
 assert.equal(matches,9);
 const stale=origin+'/assets/previous.jpg?__noor_sha=old';
 await cache.put(stale,full('old asset',{'x-noor-cached-at':'1'}));
 await h.handle(req(assets[9].path));await h.flush();
 assert.equal(await match(stale),undefined);
 assert.equal((await cache.keys()).length,10);
 assert.equal(h.calls.length,10);
});

test('the cache waits for page load and its own active registration before requesting a first claim',async()=>{
 const keys=['navigator','window','document','isSecureContext','setInterval'];
 const saved=new Map(keys.map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 try{
  for(const mode of ['early','late','controlled','other']){
   const events=new EventTarget(),messages=[];
   const active={postMessage:m=>messages.push(m.type)},registration={active};
   let activate;
   const serviceWorker={controller:mode==='controlled'?active:null,register:async()=>registration,ready:new Promise(r=>{activate=r;})};
   const values={window:events,navigator:{serviceWorker},document:{hidden:false,readyState:mode==='late'?'complete':'loading',addEventListener(){}},isSecureContext:true,setInterval(){}};
   for(const k of keys)Object.defineProperty(globalThis,k,{value:values[k],configurable:true});
   const client=await import('../../public/js/visual-cache-client.js?load='+mode);
   await client.startVisualCache();
   activate(mode==='other'?{active}:registration);
   await tick();
   assert.deepEqual(messages,mode==='late'?['NOOR_VISUAL_READY']:[]);
   events.dispatchEvent(new Event('load'));events.dispatchEvent(new Event('load'));await tick();
   assert.deepEqual(messages,['early','late'].includes(mode)?['NOOR_VISUAL_READY']:[]);
  }
 }finally{
  for(const [k,descriptor] of saved){if(descriptor)Object.defineProperty(globalThis,k,descriptor);else delete globalThis[k];}
 }
});
test('the opening hands its worker registration to the app exactly once, with retries on failure',async()=>{
 const names=['navigator','document','isSecureContext','setInterval'];
 const prior=new Map(names.map(name=>[name,Object.getOwnPropertyDescriptor(globalThis,name)]));
 const {earlyWorkerKey,workerRequest}=await import('../../public/js/visual-cache-client.js');
 const key=Symbol.for(earlyWorkerKey),registration={update:async()=>{}};
 let calls=0;
 const values={navigator:{serviceWorker:{register:async(...args)=>{calls++;assert.deepEqual(args,workerRequest);return registration;}}},
  document:{hidden:false,addEventListener(){}},isSecureContext:true,setInterval(){}};
 try{
  for(const [name,value] of Object.entries(values))Object.defineProperty(globalThis,name,{value,configurable:true});
  for(const early of [registration,null]){
   globalThis[key]=Promise.resolve(early);
   const client=await import('../../public/js/visual-cache-client.js?first='+Boolean(early));
   assert.equal(await client.startVisualCache(),registration);
   assert.equal(await client.startVisualCache(),registration);
   assert.equal(globalThis[key],undefined);
   assert.equal(calls,early?0:1);
  }
 }finally{
  delete globalThis[key];
  for(const [name,descriptor] of prior){if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];}
 }
});
