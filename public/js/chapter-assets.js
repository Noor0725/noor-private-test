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
 library: '.editorial-film [data-chapter-src]'
};
const images = new Map();
const completed = new Set();
const revealed = new WeakSet();
const mediaSelector = '[data-chapter-src]';
let root, observer, firstPaint, playbackReady, idleReady = false, draining = false, preferred = '', revision = 0;
let lastComplete = -1, frame = 0, entryRoute = '', screenSettled = false;
let retryTimer = 0, retryDelay = 1000;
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
function fetchImage(url, priority) {
 let pending = images.get(url);
 if (!pending) {
  const image = new Image();
  image.fetchPriority = priority;
  image.decoding = 'async';
  image.src = url;
  pending = image.decode().catch(error => {images.delete(url);throw error;});
  images.set(url, pending);
 }
 return pending;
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
  if (el.tagName === 'IMG' && inView.has(el) && !el.closest('.workflow-scene-background') && matchMedia('(hover:hover) and (pointer:fine)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches && document.documentElement.dataset.reducedMotion !== 'true') {
   el.animate?.([{filter:'opacity(.65)'},{filter:'opacity(1)'}], {duration:220,composite:'add',easing:'ease-out'});
  }
 }).catch(() => revealed.delete(el));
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
  if (el.matches('.dynamic-chapter,[data-reference-settings]')) el.removeAttribute('data-chapter-deferred');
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
async function drain() {
 if (!idleReady || draining || document.hidden || !root?.isConnected) return;
 if(section('projects')?.hasAttribute('data-projects-loading')&&!root.querySelector('.stream-read-failed[data-stream-loading]'))return;
 draining = true;
 const failed = new Set();
 try {
  while (!document.hidden && root.isConnected) {
   const ids = preferred ? [preferred, ...order.filter(id => id !== preferred)] : order;
   let next;
   for (const id of ids) {
    const url = inventory(id).find(url => !completed.has(url) && !failed.has(url));
    if (url) {next = {id,url};break;}
   }
   if (!next) {
    if (!failed.size && lastComplete !== revision) {performance.mark('noor-prefetch-complete');lastComplete = revision;}
    break;
   }
   try {
    if (matchMedia('(any-pointer:coarse)').matches) {
     // Warm the same original bytes; defer bitmap decoding until the image is shown.
     const response = await fetch(next.url,{priority:'low',credentials:'same-origin'});
     if (!response.ok) throw Error('Image prefetch failed');
     await response.blob();
    } else await fetchImage(next.url,'low');
    completed.add(next.url);
   }
   catch {failed.add(next.url);}
   await idle();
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
  const done=()=>{link.removeEventListener('load',done);link.removeEventListener('error',done);resolve();};
  link.addEventListener('load',done);link.addEventListener('error',done);
  link.rel='stylesheet';link.href=link.dataset.chapterFonts;
 });
 return fontSheetReady;
}
function prioritize(id) {
 if (!section(id)) return;
 preferred = id;
 chapterFonts();
 const el = section(id).querySelector(hero[id] || mediaSelector);
 // A hovered destination may overtake an in-flight background transfer.
 if (el?.dataset.chapterSrc) void fetchImage(el.dataset.chapterSrc, 'high').catch(()=>{});
 void drain();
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
  const urls = [...(first?.querySelectorAll(hero[route()] || mediaSelector) || [])].filter(el=>revealed.has(el)).map(el=>images.get(el.dataset.chapterSrc));
  const loaded = document.readyState === 'complete' ? Promise.resolve() : new Promise(resolve=>window.addEventListener('load',resolve,{once:true}));
  firstPaint = Promise.allSettled([loaded, document.fonts?.ready,...urls]).then(nextFrame).then(nextFrame).then(()=>{
   screenSettled=true;
   performance.mark('noor-first-screen');
   scheduleScan();
  });
  const controller=nextFrame().then(visualController);
  playbackReady=Promise.all([firstPaint,controller]);
  void firstPaint.then(idle).then(async()=>{
   const worker=await controller;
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
   chapterFonts();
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
