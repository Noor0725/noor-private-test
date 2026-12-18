// Optional visual cache only. No business state, auth or private files enter it.
export const workerRequest=['/noor-visual-sw.js',{scope:'/',type:'module',updateViaCache:'imports'}];
export const earlyWorkerKey='noor.visual.firstRegistration';
let registrationPromise;
async function registerVisualWorker(){
 const key=Symbol.for(earlyWorkerKey);
 const early=globalThis[key];
 if(early){
  delete globalThis[key];
  const worker=await early;
  if(worker)return worker;
 }
 for(const delay of [0,1000,4000,12000]){
  if(delay)await new Promise(resolve=>setTimeout(resolve,delay));
  if(document.hidden)await new Promise(resolve=>{
   const visible=()=>{if(!document.hidden){document.removeEventListener('visibilitychange',visible);resolve();}};
   document.addEventListener('visibilitychange',visible);visible();
  });
  try{return await navigator.serviceWorker.register(...workerRequest);}
  catch(error){if(error?.name==='SecurityError')break;}
 }
 registrationPromise=undefined;
 return null;
}
// WebKit can discard in-flight preloads if the first worker takes over
// before load. Register in parallel, then signal the active worker once.
function notifyPageLoaded(registration){
 const sw=navigator.serviceWorker;
 if(sw.controller||!sw.ready)return;
 const loaded=document.readyState==='complete'?Promise.resolve():new Promise(resolve=>window.addEventListener('load',resolve,{once:true}));
 void Promise.all([loaded,sw.ready]).then(([,ready])=>{
  if(!sw.controller&&ready===registration)ready.active?.postMessage({type:'NOOR_VISUAL_READY'});
 }).catch(()=>{});
}
export function startVisualCache(){
 if(typeof navigator==='undefined'||!navigator.serviceWorker||!globalThis.isSecureContext)return Promise.resolve(null);
 if(!registrationPromise)registrationPromise=registerVisualWorker().then(registration=>{
  if(!registration)return null;
  notifyPageLoaded(registration);
  // Browser lifecycle keeps a completed update waiting while old pages are open.
  // Updates never skipWaiting, claim a page, reload it or ask for persistent storage.
  let lastCheck=Date.now();
  const check=()=>{const now=Date.now();if(document.hidden||now-lastCheck<5*60_000)return;lastCheck=now;void registration.update().catch(()=>{});};
  document.addEventListener('visibilitychange',check);
  // Long visible sessions prepare updates too, without relying on a new visit.
  // Hidden pages do no periodic network work; checks are at least 5 min apart.
  setInterval(check,15*60_000);
  return registration;
 }).catch(()=>null);
 return registrationPromise;
}
function controllerReady({signal}={}){
 if(navigator.serviceWorker?.controller)return Promise.resolve(navigator.serviceWorker.controller);
 return new Promise(resolve=>{
  let done=false;
  const finish=value=>{if(done)return;done=true;clearTimeout(timer);navigator.serviceWorker?.removeEventListener('controllerchange',check);document.removeEventListener('visibilitychange',visibility);signal?.removeEventListener('abort',abort);resolve(value);};
  const check=()=>{if(navigator.serviceWorker?.controller)finish(navigator.serviceWorker.controller);};
  const abort=()=>finish(null),visibility=()=>{if(document.hidden)abort();};
  const timer=setTimeout(abort,15000);
  navigator.serviceWorker?.addEventListener('controllerchange',check);
  document.addEventListener('visibilitychange',visibility);signal?.addEventListener('abort',abort,{once:true});
  void startVisualCache().then(registration=>{if(!registration)abort();else check();});
  if(signal?.aborted||document.hidden)abort();else check();
 });
}
export async function warmVisualAsset(path,{signal}={}){
 if(signal?.aborted||typeof document==='undefined'||document.hidden)return false;
 const worker=await controllerReady({signal});
 if(!worker||signal?.aborted||document.hidden)return false;
 const url=new URL(path,location.href);
 if(url.origin!==location.origin||url.search||!url.pathname.startsWith('/assets/')||!url.pathname.endsWith('.mp4'))return false;
 return new Promise(resolve=>{
  const channel=new MessageChannel(),id=crypto.randomUUID();let done=false;
  const finish=value=>{if(done)return;done=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);channel.port1.close();resolve(value);};
  const abort=()=>{worker.postMessage({type:'NOOR_VISUAL_CANCEL',id});finish(false);};
  const timer=setTimeout(abort,90000);
  channel.port1.onmessage=event=>finish(event.data?.ok===true);
  signal?.addEventListener('abort',abort,{once:true});
  try{worker.postMessage({type:'NOOR_VISUAL_WARM',id,path:url.pathname},[channel.port2]);}catch{finish(false);}
 });
}

// Populate the active release with first-paint files fetched before it claimed this tab.
export async function seedVisibleAssets(worker, paths) {
 if (!worker || !paths.length) return false;
 return new Promise(resolve=>{
  const channel=new MessageChannel();
  const finish=ok=>{clearTimeout(timer);channel.port1.close();resolve(ok);};
  const timer=setTimeout(()=>finish(false),8000);
  channel.port1.onmessage=e=>finish(e.data?.ok===true);
  try {worker.postMessage({type:'NOOR_VISUAL_SEED',paths},[channel.port2]);} catch {finish(false);}
 });
}
export function visualController(options) {
 if(typeof navigator==='undefined'||!navigator.serviceWorker)return Promise.resolve(null);
 if(navigator.serviceWorker.controller){void startVisualCache();return Promise.resolve(navigator.serviceWorker.controller);}
 return controllerReady(options);
}
