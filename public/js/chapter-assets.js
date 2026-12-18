import {motionQuiet} from './interaction-motion.js';
import {chapterPreviews} from './chapter-previews.js';
import {visualController,seedVisibleAssets} from './visual-cache-client.js';

const order = ['overview', 'workflows', 'projects', 'artifacts', 'activity', 'library'];
const extra = {
 overview: ['/assets/motion/overview-source-hq-20261028.jpg'],
 activity: ['/assets/magazine-timeline/noise.png','/assets/motion/activity-source-hq-web-20261028.jpg'],
 library: ['/assets/motion/library-source-hq-20261028.jpg']
};
const hero = {
 projects: '.bt-home-base', workflows: '.workflow-intro-desert',
 overview: '[data-chapter-src]', artifacts: '.study-gallery [data-chapter-src]',
 activity: '.reference-activity-heading [data-chapter-src],.activity-selected-still img',
 library: '.editorial-film [data-chapter-src]', agents: '.night-agent-film [data-chapter-src],.demo-media [data-chapter-src]'
};
const images = new Map();
const completed = new Set();
const warmingBytes = new Map();
const failedVisible = new Set();
const saveData = () => navigator.connection?.saveData || ['slow-2g','2g'].includes(navigator.connection?.effectiveType);
const revealed = new WeakSet();
const mediaSelector = '[data-chapter-src]';
let root, observer, firstPaint, playbackReady, idleReady = false, draining = false, preferred = '', revision = 0;
let lastComplete = -1, frame = 0, entryRoute = '', screenSettled = false;
let retryTimer = 0, retryDelay = 1000, fastFirstScreen = false;
const idle = () => new Promise(resolve => {
 if (window.requestIdleCallback) window.requestIdleCallback(resolve, {timeout: 650});
 else setTimeout(resolve, 32);
});
const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve));
const route = () => location.hash.replace(/^#\/?/, '').split(/[/?]/)[0] || 'overview';
const section = id => root?.querySelector('#chapter-' + CSS.escape(id));
const inView = new Set();
function visualKey(url) {
 const path = new URL(url, location.href);
 if (path.origin !== location.origin || path.search) return '';
 return path.pathname.match(/^\/assets\/(?:v-[a-f\d]+\/)?(.+)$/)?.[1] || '';
}
// Latency alone can give a fast connection a 3g rating. Count only bytes
// actually transferred for the initial public shell, never disk cache hits.
function measuredFastStart(){
 let first=Infinity,last=0,bytes=0;
 for(const r of performance.getEntriesByType('resource')){
  if(!(r.transferSize>300&&r.encodedBodySize>0&&r.responseEnd>r.startTime)||r.deliveryType==='cache')continue;
  const url=new URL(r.name,location.href);
  if(url.origin!==location.origin||!/^\/(assets|noor-visual)\//.test(url.pathname))continue;
  first=Math.min(first,r.startTime);last=Math.max(last,r.responseEnd);
  bytes+=Math.min(r.transferSize,r.encodedBodySize);
 }
 // Require a substantial sample and at least 2.5 Mbit/s including latency.
 return bytes>=128*1024&&bytes*8>=(last-first)*2500;
}
function fetchImage(url, priority) {
 const pending = images.get(url);
 if (pending) {
  if (priority==='high' && pending.image) pending.image.fetchPriority='high';
  return pending.ready;
 }
 const entry={};
 const decode=()=>{
  const image=entry.image=new Image();
  image.fetchPriority=priority;
  image.decoding='async';
  image.src=url;
  return image.decode();
 };
 // A touch prefetch may already be streaming these bytes. Decode on demand
 // after that transfer, or try the visible image directly if the warmup failed.
 const warm=warmingBytes.get(url);
 if(warm&&priority==='high')warm.promote();
 entry.ready=(warm ? warm.ready.then(decode,decode) : decode()).then(()=>{
  completed.add(url);
  entry.image=null;
 },error=>{images.delete(url);throw error;});
 images.set(url,entry);
 return entry.ready;
}
export function stageChapterImage(el, url, attr = 'src') {
 if (!url || !visualKey(url)) {if (url) el.setAttribute(attr, url);return;}
 el.dataset.chapterSrc = url;
 el.dataset.chapterAttr = attr;
 const preview = chapterPreviews[visualKey(url)];
 if (preview) {
  if (el.tagName === 'IMG' && !el.hasAttribute('width') && !el.hasAttribute('height')) el.style.aspectRatio = preview[0] + '/' + preview[1];
  el.setAttribute(attr, 'data:image/webp;base64,' + preview[2]);
 } else el.removeAttribute(attr);
}
export function stageChapterMarkup(fragment) {
 for (const chapter of fragment.querySelectorAll('.dynamic-chapter,[data-reference-settings]')) {
  chapter.setAttribute('data-chapter-deferred', '');
  const cover = chapter.id === 'chapter-projects' ? 'projects/revelation/scene-03.jpg'
   : chapter.id === 'chapter-workflows' ? 'workflow/bg-01.webp' : null;
  if (cover) chapter.style.setProperty('--chapter-cover-preview','url(data:image/webp;base64,' + chapterPreviews[cover][2] + ')');
  for (const el of chapter.querySelectorAll('img[src],video[poster],svg image[href]')) {
   // These stills use native lazy loading. Removing the source would leave
   // the three sketches without an image while the final scene scrolls in.
   if (chapter.id === 'chapter-agents' && el.closest('[data-agent-entry]')) continue;
   const attr = el.localName === 'video' ? 'poster' : el.localName === 'image' ? 'href' : 'src';
   stageChapterImage(el, el.getAttribute(attr), attr);
  }
 }
}
function reveal(el) {
 if (revealed.has(el)) return;
 const url = el.dataset.chapterSrc;
 if (!url) return;
 revealed.add(el);
 void fetchImage(url, 'high').then(() => {
  if (!el.isConnected || el.dataset.chapterSrc !== url) return;
  el.setAttribute(el.dataset.chapterAttr, url);
  if (el.tagName === 'IMG' && inView.has(el) && !el.closest('.workflow-scene-background') && matchMedia('(hover:hover) and (pointer:fine)').matches && !motionQuiet()) {
   el.animate?.([{filter:'opacity(.65)'},{filter:'opacity(1)'}], {duration:220,composite:'add',easing:'ease-out'});
  }
 }).catch(() => {revealed.delete(el);failedVisible.add(url);});
}
function activate(id, target = false) {
 const chapter = section(id);
 if (!chapter) return;
 chapter.removeAttribute('data-chapter-deferred');
 for (const el of chapter.querySelectorAll(mediaSelector)) {
  if (el.matches('[data-bg-project],[data-scene]:not(.is-active) img') || el.closest('[hidden]')) continue;
  if (inView.has(el) || (target && hero[id] && el.matches(hero[id]))) reveal(el);
 }
}
function scan() {
 frame = 0;
 if (document.hidden) return;
 if (!screenSettled){activate(entryRoute,true);return;}
 for (const el of inView) {
  if (el.matches('.dynamic-chapter,[data-reference-settings]')) {
   el.removeAttribute('data-chapter-deferred');
   if(el.id!=='chapter-overview')chapterFonts();
  }
  else if (!el.matches('[data-bg-project],[data-scene]:not(.is-active) img') && !el.closest('[hidden]')) reveal(el);
 }
}
function scheduleScan() {if (!frame && root) frame = requestAnimationFrame(scan);}
function inventory(id) {
 const chapter = section(id);
 return [...new Set([
  ...(extra[id] || []),
  ...Array.from(chapter?.querySelectorAll('[data-chapter-src],[data-workflow-bg-src]') || [], el => el.dataset.chapterSrc || el.dataset.workflowBgSrc)
 ].filter(url => url && visualKey(url) && /\.(?:png|jpe?g|webp|avif|svg|ttf)$/i.test(url)))];
}
async function warmImage(url) {
 if(images.has(url)||!matchMedia('(any-pointer:coarse)').matches)return fetchImage(url,'low');
 const controller=new AbortController();
 let timeout=setTimeout(()=>controller.abort(),30000);
 const promote=()=>{
  // Give an existing mobile transfer a chance to finish. If it stalls,
  // release the visible image to the browser's high-priority loader.
  clearTimeout(timeout);timeout=setTimeout(()=>controller.abort(),1500);
 };
 const ready=fetch(url,{priority:'low',credentials:'same-origin',signal:controller.signal}).then(async response=>{
  if(!response.ok)throw Error('Image prefetch failed');
  await response.blob();
  completed.add(url);
 });
 warmingBytes.set(url,{ready,promote});
 try{await ready;}finally{clearTimeout(timeout);warmingBytes.delete(url);}
}
async function drain() {
 if (!idleReady || draining || document.hidden || !root?.isConnected || saveData()) return;
 if(section('projects')?.hasAttribute('data-projects-loading')&&!root.querySelector('.stream-read-failed[data-stream-loading]'))return;
 draining = true;
 const failed = new Set(),taken = new Set();
 let queue=[],listRevision=-1,priority;
 const available=()=>!document.hidden&&root?.isConnected&&!saveData();
 // Re-read chapter markup only on a new render or a change in destination.
 const consume=async()=>{
  while(available()){
   if(listRevision!==revision||priority!==preferred){
    listRevision=revision;priority=preferred;
    const ids=priority?[priority,...order.filter(id=>id!==priority)]:order;
    queue=[...new Set(ids.flatMap(inventory))];
   }
   const url=queue.find(path=>!taken.has(path)&&!completed.has(path));
   if(!url)return;
   taken.add(url);
   try{
    await warmImage(url);
    if(failedVisible.delete(url))scheduleScan();
   }
   catch{failed.add(url);}
   await idle();
  }
 };
 try {
  const serial=navigator.connection?.effectiveType==='3g'&&!fastFirstScreen;
  await Promise.all(serial?[consume()]:[consume(),consume()]);
  // The visible loader may have recovered a failed speculative request.
  for(const url of failed)if(completed.has(url))failed.delete(url);
  if(available()&&!failed.size&&listRevision===revision&&lastComplete!==revision){
   performance.mark('noor-prefetch-complete');lastComplete=revision;
  }
 } finally {
  draining = false;
  if (failed.size && !retryTimer && navigator.onLine && !document.hidden) {
   retryTimer = setTimeout(() => {retryTimer = 0;void drain();}, retryDelay);
   retryDelay = Math.min(retryDelay * 2,60000);
  } else if (!failed.size) {
   clearTimeout(retryTimer);retryTimer = 0;retryDelay = 1000;
  }
 }
}
let fontSheetReady;
export function chapterFonts() {
 const link=document.querySelector('link[data-chapter-fonts]');
 if(!link||link.sheet)return Promise.resolve();
 if(!fontSheetReady)fontSheetReady=new Promise(resolve=>{
  const done=event=>{
   link.removeEventListener('load',done);link.removeEventListener('error',done);
   if(event.type==='error')fontSheetReady=undefined;
   resolve();
  };
  link.addEventListener('load',done);link.addEventListener('error',done);
  link.rel='stylesheet';link.href=link.dataset.chapterFonts;
 });
 return fontSheetReady;
}
function prioritize(id) {
 const chapter=section(id);
 if (!chapter) return;
 const changed=preferred!==id;
 preferred = id;
 chapterFonts();
 const el = chapter.querySelector(hero[id] || mediaSelector);
 // A hovered destination may overtake an in-flight background transfer.
 if (el?.dataset.chapterSrc) void fetchImage(el.dataset.chapterSrc, 'high').catch(()=>{});
 if(changed||lastComplete!==revision)void drain();
}
function bind() {
 const intent = event => {
  const button = event.target.closest?.('[data-stream-jump],[data-noor-route]');
  if (button) prioritize(button.dataset.streamJump || button.dataset.noorRoute?.split(/[/?]/)[1]);
 };
 document.addEventListener('pointerover',intent,{passive:true});
 document.addEventListener('focusin',intent);
 document.addEventListener('touchstart',intent,{passive:true});
 document.addEventListener('click',event=>{
  const button=event.target.closest?.('[data-stream-jump],[data-noor-route]');
  if(button&&!screenSettled) entryRoute=button.dataset.streamJump||button.dataset.noorRoute.split(/[/?]/)[1]||entryRoute;
 },true);
 const arrive = () => {activate(screenSettled?route():entryRoute,true);scheduleScan();};
 window.addEventListener('noor:route-context',arrive);
 window.addEventListener('hashchange',arrive);
 document.addEventListener('visibilitychange',()=>{scheduleScan();void drain();});
 window.addEventListener('online',()=>{scheduleScan();void drain();});
 navigator.connection?.addEventListener?.('change',()=>{if(idleReady&&!saveData())chapterFonts();void drain();});
 observer = new IntersectionObserver(entries => {
  for (const entry of entries) {
   if (entry.isIntersecting) inView.add(entry.target);
   else inView.delete(entry.target);
  }
  scheduleScan();
 });
}
export function refreshChapterAssets(view) {
 if (!root){entryRoute=route();bind();}
 root = view;
 revision++;
 observer.disconnect();
 inView.clear();
 for (const el of view.querySelectorAll('.dynamic-chapter,[data-reference-settings],[data-chapter-src]')) observer.observe(el);
 activate(screenSettled?route():entryRoute,true);
 if ((screenSettled?route():entryRoute)!=='overview') chapterFonts();
 if (!firstPaint) {
  const first = section(route());
  const urls = [...(first?.querySelectorAll(hero[route()] || mediaSelector) || [])].filter(el=>revealed.has(el)).map(el=>images.get(el.dataset.chapterSrc)?.ready);
  const loaded = document.readyState === 'complete' ? Promise.resolve() : new Promise(resolve=>window.addEventListener('load',resolve,{once:true}));
  firstPaint = Promise.allSettled([loaded, document.fonts?.ready,...urls]).then(nextFrame).then(nextFrame).then(()=>{
   screenSettled=true;
   performance.mark('noor-first-screen');
   if(navigator.connection?.effectiveType==='3g')fastFirstScreen=measuredFastStart();
   scheduleScan();
  });
  const waiting=new AbortController();
  const controller=nextFrame().then(()=>visualController({signal:waiting.signal}));
  // A stalled worker may finish installing later. Only bound the wait for
  // playback and the idle queue, never cancel registration or the poster.
  playbackReady=firstPaint.then(async()=>{
   const timer=setTimeout(()=>waiting.abort(),1200);
   try{return await controller;}finally{clearTimeout(timer);}
  });
  void firstPaint.then(idle).then(async()=>{
   const worker=await playbackReady;
   // Only the worker's integrity-checked public allowlist is accepted.
   const seedLoaded=active=>{
    const early=performance.getEntriesByType('resource').map(r=>new URL(r.name, location.href))
     .filter(u=>u.origin===location.origin && (/^\/noor-visual\//.test(u.pathname)||u.pathname.startsWith('/assets/')))
     .map(u=>u.pathname);
    void seedVisibleAssets(active,[...new Set(early)]);
   };
   if(worker||navigator.serviceWorker?.controller)seedLoaded(worker||navigator.serviceWorker.controller);
   else navigator.serviceWorker?.addEventListener('controllerchange',()=>seedLoaded(navigator.serviceWorker.controller),{once:true});
   performance.mark('noor-prefetch-start');
   if(!saveData())chapterFonts();
   idleReady = true;
   void drain();
  });
 } else {scheduleScan();void drain();}
}
export function afterPosterAndCache() {return playbackReady || Promise.resolve();}
export function afterFirstScreen() {return firstPaint || Promise.resolve();}
export function afterFirstScreenIdle() {return afterFirstScreen().then(idle);}
export function revealChapterImage(el) {if (el?.dataset.chapterSrc) reveal(el);}

export async function prepareProjectPhoto(image){
 const url=image.dataset.chapterSrc||image.getAttribute('src');
 await fetchImage(url,'low');
 if(!image.isConnected)return false;
 if(image.getAttribute('src')!==url)image.src=url;
 await image.decode();
 return image.isConnected&&image.naturalWidth>0;
}
