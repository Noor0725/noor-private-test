// Service-worker implementation; only the generated, exact public allowlist is
// eligible. HTML, APIs, identity, customer files and writes never reach caches.
export const CORE_PREFIX='noor-visual-core-';
export const MEDIA_CACHE='noor-visual-assets-sha256-v1';
export const MEDIA_BUDGET=96*1024*1024;
const hex=buffer=>Array.from(new Uint8Array(buffer),b=>b.toString(16).padStart(2,'0')).join('');
export async function digest(bytes){return hex(await crypto.subtle.digest('SHA-256',bytes));}
export function parseRange(value,size){
 const match=/^bytes=(\d*)-(\d*)$/i.exec(value||'');
 if(!match||(!match[1]&&!match[2])||!Number.isSafeInteger(size)||size<=0)return null;
 let start,end;
 if(!match[1]){const suffix=Number(match[2]);if(!Number.isSafeInteger(suffix)||suffix<=0)return null;start=Math.max(0,size-suffix);end=size-1;}
 else {start=Number(match[1]);end=match[2]?Number(match[2]):size-1;if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>=size||start>end)return null;end=Math.min(end,size-1);}
 return {start,end};
}
export function isCompleteResponse(response,item){
 if(!response||response.type==='opaque'||response.redirected||/\b(?:private|no-store)\b/i.test(response.headers.get('cache-control')||'')||/\b(?:cookie|authorization)\b/i.test(response.headers.get('vary')||''))return false;
 if(response.status===200)return !response.headers.get('content-range');
 if(response.status!==206)return false;
 const range=/^bytes 0-(\d+)\/(\d+)$/i.exec(response.headers.get('content-range')||'');
 return Boolean(range&&Number(range[1])===item.size-1&&Number(range[2])===item.size);
}
// Keep a visible film or a large image streaming across a dropped connection.
// Byte offsets apply only to identity-encoded, immutable representations.
function resumableResponse(response,request,item,fetchImpl){
 const encoding=response.headers.get('content-encoding');
 if(!response.body||item.size<256*1024||encoding&&encoding!=='identity'||!/^(image|video)\//.test(item.type))return response;
 const etag=response.headers.get('etag');
 let reader=response.body.getReader(),offset=0,retries=0,cancelled=false;
 const stream=new ReadableStream({
  async pull(controller){
   while(!cancelled){
    try{
     const {done,value}=await reader.read();
     if(done){
      if(offset!==item.size)throw Error('incomplete_visual_stream');
      controller.close();return;
     }
     if(offset+value.byteLength>item.size)throw Error('oversized_visual_stream');
     offset+=value.byteLength;controller.enqueue(value);return;
    }catch(error){
     if(cancelled)return;
     if(request.signal.aborted||retries>=3||offset>=item.size)throw error;
     retries++;
     const headers=new Headers({Range:`bytes=${offset}-`});
     if(etag&&!etag.startsWith('W/'))headers.set('If-Range',etag);
     const next=await fetchImpl(new Request(request.url,{headers,signal:request.signal,credentials:request.credentials,mode:'same-origin',cache:'no-store',redirect:'error'}));
     const range=`bytes ${offset}-${item.size-1}/${item.size}`;
     if(next.status!==206||next.headers.get('content-range')!==range||!next.body){
      void next.body?.cancel().catch(()=>{});throw error;
     }
     reader.releaseLock();reader=next.body.getReader();
    }
   }
  },
  cancel(reason){cancelled=true;return reader.cancel(reason);}
 });
 return new Response(stream,{status:response.status,statusText:response.statusText,headers:response.headers});
}
export async function rangedResponse(response,request){
 const value=request.headers.get('range');
 if(!value)return response;
 const ifRange=request.headers.get('if-range');
 if(ifRange&&ifRange!==response.headers.get('etag'))return response;
 const size=Number(response.headers.get('content-length')),range=parseRange(value,size);
 const headers=new Headers(response.headers);headers.set('accept-ranges','bytes');
 if(!range){headers.set('content-range',`bytes */${size}`);headers.set('content-length','0');return new Response(null,{status:416,headers});}
 const bytes=await response.blob();
 if(bytes.size!==size)throw Error('incomplete_cached_visual');
 headers.set('content-range',`bytes ${range.start}-${range.end}/${size}`);headers.set('content-length',String(range.end-range.start+1));
 return new Response(bytes.slice(range.start,range.end+1),{status:206,headers});
}
export function createVisualCache({manifest,origin,cacheStorage=globalThis.caches,fetchImpl=globalThis.fetch,now=Date.now,budget=MEDIA_BUDGET}){
 const coreName=CORE_PREFIX+manifest.release,core=new Map(manifest.core.map(a=>[a.path,a])),assets=new Map(manifest.assets.map(a=>[a.path,a]));
 const readyURL=new URL('/__noor_visual_ready__/'+manifest.release,origin).href;
 const inflight=new Map(),clientJobs=new Map();
 const key=item=>new URL(item.path+(assets.has(item.path)?'?__noor_sha='+item.sha256:''),origin).href;
 const lookup=request=>{let url;try{url=new URL(request.url);}catch{return null;}if(request.method!=='GET'||url.origin!==origin||url.search)return null;return core.get(url.pathname)||assets.get(url.pathname)||null;};
 // A verified entry is already identified by URL + content hash. Most
 // insertions are below budget and need no per-response metadata reads.
 const mediaSizes=new Map(manifest.assets.map(item=>[key(item),item.size]));
 const normalized=(bytes,item)=>new Response(bytes,{status:200,headers:{'content-type':item.type,'cache-control':'public, max-age=31536000, immutable','content-length':String(item.size),'accept-ranges':'bytes','etag':'"'+item.sha256+'"','x-noor-sha256':item.sha256,'x-noor-cached-at':String(now())}});
 async function verified(response,item){
  if(!isCompleteResponse(response,item))throw Error('not_a_complete_visual');
  const declared=response.headers.get('content-length'),encoding=response.headers.get('content-encoding');if(declared&&(!encoding||encoding==='identity')&&Number(declared)!==item.size)throw Error('visual_size_mismatch');
  const bytes=await response.arrayBuffer();if(bytes.byteLength!==item.size||await digest(bytes)!==item.sha256)throw Error('visual_integrity_mismatch');
  return normalized(bytes,item);
 }
 async function read(item){
  try{const cache=await cacheStorage.open(core.has(item.path)?coreName:MEDIA_CACHE),response=await cache.match(key(item));if(response?.status===200&&response.headers.get('x-noor-sha256')===item.sha256&&Number(response.headers.get('content-length'))===item.size)return response;}catch{}
  return null;
 }
 async function trim(cache,keep){
  const requests=await cache.keys();
  let known=0;
  for(const request of requests){
   const size=mediaSizes.get(request.url);
   if(size===undefined){known=Infinity;break;}
   known+=size;
  }
  if(known<=budget)return;
  const rows=[];let bytes=0;
  for(const request of requests){const response=await cache.match(request);const size=Number(response?.headers.get('content-length'))||0;bytes+=size;rows.push({request,size,at:Number(response?.headers.get('x-noor-cached-at'))||0});}
  rows.sort((a,b)=>a.at-b.at);
  for(const row of rows){if(bytes<=budget)break;if(row.request.url===keep)continue;if(await cache.delete(row.request))bytes-=row.size;}
 }
 async function store(response,item,{required=false}={}){
  const full=await verified(response,item);let cached=false;
  if(core.has(item.path)||item.size<=budget){
   try{const cache=await cacheStorage.open(core.has(item.path)?coreName:MEDIA_CACHE);await cache.put(key(item),full.clone());cached=true;if(assets.has(item.path))await trim(cache,key(item));}
   catch(error){if(required)throw error;}
  }
  return {response:full,cached};
 }
 async function install({firstInstall=false}={}){
  let ready=false;
  try{
   const cache=await cacheStorage.open(coreName);ready=Boolean(await cache.match(readyURL));
   const needed=firstInstall&&manifest.runtimeShell?[]:manifest.core;
   let cursor=0;
   const worker=async()=>{while(cursor<needed.length){const item=needed[cursor++];if(await read(item))continue;const response=await fetchImpl(new Request(new URL(item.path,origin),{credentials:'same-origin',cache:'force-cache',redirect:'error'}));await store(response,item,{required:true});}};
   const results=await Promise.allSettled(Array.from({length:3},worker));
   const failed=results.find(result=>result.status==='rejected');if(failed)throw failed.reason;
   await cache.put(readyURL,Response.json({release:manifest.release,at:now(),firstInstall}));
  }catch(error){if(!ready)try{await cacheStorage.delete(coreName);}catch{}throw error;}
 }
 // The first shell can finish loading before or after activation. Never
 // block activation, and never claim an existing tab during an update.
 let pageLoaded=false,firstClaim;
 async function pageReady(){
  pageLoaded=true;
  if(!firstClaim)return;
  const claim=firstClaim;
  firstClaim=undefined;
  await claim();
 }
 async function activate({claim}={}){
  try{
   const marker=await (await cacheStorage.open(coreName)).match(readyURL);
   if((await marker?.json())?.firstInstall&&claim){
    if(manifest.runtimeShell&&!pageLoaded)firstClaim=claim;
    else await claim();
   }
  }catch{}
  // Browser activation occurs after old controlled pages close. Keep one prior
  // completed core as rollback insurance; never delete unrelated app caches.
  try{
   const rows=[];
   for(const name of await cacheStorage.keys()){if(!name.startsWith(CORE_PREFIX)||name===coreName)continue;const cache=await cacheStorage.open(name),marker=await cache.match(new URL('/__noor_visual_ready__/'+name.slice(CORE_PREFIX.length),origin));let at=0;try{at=(await marker?.json())?.at||0;}catch{}rows.push({name,at});}
   rows.sort((a,b)=>b.at-a.at);for(const row of rows.slice(1))await cacheStorage.delete(row.name);
  }catch{}
 }
 async function handle(request,{waitUntil=()=>{}}={}){
  const item=lookup(request);if(!item)return fetchImpl(request);
  const cached=await read(item);
  if(cached)try{return await rangedResponse(cached,request);}catch{}
  const warming=inflight.get(item.path);
  if(warming){
   // Reuse only the progressive start of a full transfer. Never make the
   // visible first frame wait for the entire file, digest, or Cache.put.
   const range=request.headers.get('range');
   if(!range||/^bytes=0-$/i.test(range)){
    try{const response=warming.response;if(response&&isCompleteResponse(response,item)){warming.claimed=true;return response.clone();}}catch{}
   }
   // A seek/probe needs an exact native Range now, not a completed warm blob.
   if(!warming.claimed)warming.controller.abort();
  }
  let response=await fetchImpl(request);
  if(isCompleteResponse(response,item)){
   response=resumableResponse(response,request,item,fetchImpl);
   // Tee the actual native response. Never issue another full GET merely to
   // cache a video, and never store a partial 206 as a complete representation.
   const capture=store(response.clone(),item).catch(()=>{});waitUntil(capture);
  }
  return response;
 }
 function cancel(client,id){
  const record=clientJobs.get(client);if(!record||record.id!==id)return;
  clientJobs.delete(client);record.job.clients.delete(client);
  if(!record.job.claimed&&!record.job.clients.size)record.job.controller.abort();
 }
 async function warm(path,client,id){
  const item=assets.get(path);if(!item||!path.endsWith('.mp4')||!client||typeof id!=='string'||id.length>100)return false;
  const prior=clientJobs.get(client);if(prior)cancel(client,prior.id);
  // Reserve synchronously, before the cache lookup yields, so an AbortSignal
  // arriving during that lookup cannot accidentally start a stale transfer.
  const pending={controller:new AbortController(),clients:new Set([client]),claimed:false,promise:null,responseReady:null};
  clientJobs.set(client,{job:pending,id});
  const cached=await read(item);
  if(pending.controller.signal.aborted)return false;
  if(cached){if(clientJobs.get(client)?.job===pending)clientJobs.delete(client);return true;}
  let job=inflight.get(path);if(job?.controller.signal.aborted){inflight.delete(path);job=null;}
  if(!job){
   job=pending;inflight.set(path,job);
   job.responseReady=fetchImpl(new Request(new URL(path,origin),{credentials:'omit',redirect:'error',signal:job.controller.signal})).then(response=>{job.response=response;return response;});
   job.promise=job.responseReady.then(response=>store(response.clone(),item)).finally(()=>{void job.responseReady.then(response=>response.body?.cancel()).catch(()=>{});});
   // Always observe rejection even when a canceled caller has already gone.
   job.promise.finally(()=>{if(inflight.get(path)===job)inflight.delete(path);for(const who of job.clients)if(clientJobs.get(who)?.job===job)clientJobs.delete(who);}).catch(()=>{});
  }
  job.clients.add(client);clientJobs.set(client,{job,id});
  try{return (await job.promise).cached;}catch{return false;}
 }

 // Fetch through the browser's immutable HTTP cache to bridge the first install.
 async function seed(paths){
  if(!Array.isArray(paths)||paths.length>64)return false;
  for(const path of new Set(paths)){
   const item=core.get(path)||assets.get(path);
   if(!item||await read(item))continue;
   const url=new URL(item.path,origin);
   if(item.type==='video/mp4'){
    // A clip may already have played before a late first installation. Only
    // copy it if the HTTP cache has the complete file, without opening a connection.
    try{
     const fromDisk=await fetchImpl(new Request(url,{mode:'same-origin',credentials:'same-origin',cache:'only-if-cached'}));
     if(isCompleteResponse(fromDisk,item))await store(fromDisk,item);
    }catch{}
    continue;
   }
   const response=await fetchImpl(new Request(url,{credentials:'same-origin',cache:'force-cache',redirect:'error',priority:'low'}));
   await store(response,item,{required:true});
  }
  return true;
 }

 return {matches:request=>Boolean(lookup(request)),install,activate,pageReady,handle,warm,cancel,seed,read,coreName};
}
