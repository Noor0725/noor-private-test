// A visual curtain around the existing route commit. History, scrolling and
// focus remain owned by detail-navigation; no business content is cloned.
const clamp = n => Math.max(0, Math.min(1, n));
const out = n => 1 - (1 - n) ** 3;
let serial = 0;

export function mountReferencePageTransition(host) {
 const doc = host.ownerDocument, win = doc.defaultView, html = doc.documentElement;
 const layer = doc.createElement('div'), id = `reference-page-mask-${++serial}`;
 layer.className = 'reference-page-transition'; layer.hidden = true;
 layer.setAttribute('aria-hidden', 'true'); layer.dataset.pageTransition = 'idle';
 layer.innerHTML = `<svg width="0" height="0" aria-hidden="true"><defs><clipPath id="${id}" clipPathUnits="objectBoundingBox"><path d="M0 0H1V0H0Z"/></clipPath></defs></svg><div class="reference-page-transition-sheet"></div>`;
 host.append(layer);
 const path = layer.querySelector('path'), sheet = layer.querySelector('.reference-page-transition-sheet');
 const media = win.matchMedia('(prefers-reduced-motion: reduce)');
 const quiet = () => media.matches || html.dataset.reducedMotion === 'true';
 const touched = new Map();
 let job = null, frame = 0, progress = 0, disposed = false;
 const active = token => !disposed && job === token;
 function mask(value) {
  progress = clamp(value); sheet.style.visibility = '';
  sheet.style.clipPath = progress >= 1 ? 'none' : `url(#${id})`;
  const edge = progress * 1.06 - .03, bow = Math.sin(Math.PI * progress) * .075;
  path.setAttribute('d', `M0 0H1V${edge}Q.5 ${edge + 2 * bow} 0 ${edge}Z`);
 }
 function groups(root) {
  if (!root || root.hidden) return [];
  const body = root.querySelector('.noor-detail-body');
  const content = body?.firstElementChild;
  const parts = content && body.children.length === 1 && content.children.length > 1 ? [...content.children] : [...(body?.children || [])];
  const nodes = [root.querySelector('.noor-detail-nav'), ...parts].filter(node => node && node.getClientRects().length);
  // Keep a few meaningful reading groups, never animate every table row.
  const visible = nodes.filter(node => { const r = node.getBoundingClientRect(); return r.bottom >= 0 && r.top < win.innerHeight; }).slice(0, 5);
  return (visible.length ? visible : nodes.slice(0, 2)).map(node => {
   if (!touched.has(node)) touched.set(node, {node, progress:1, clip:node.style.getPropertyValue('clip-path'), translate:node.style.getPropertyValue('translate'), willChange:node.style.getPropertyValue('will-change')});
   return touched.get(node);
  });
 }
 function paintGroup(group, value) {
  group.progress = clamp(value);
  const edge = group.progress * 102 - 2, bow = Math.sin(Math.PI * group.progress) * 5;
  group.node.style.clipPath = group.progress === 1 ? group.clip : `polygon(0 0,100% 0,100% ${edge}%,75% ${edge + bow * .75}%,50% ${edge + bow}%,25% ${edge + bow * .75}%,0 ${edge}%)`;
  group.node.style.translate = group.progress === 1 ? group.translate : `0 ${(1 - group.progress) * 12}px`;
  group.node.style.willChange = 'clip-path,translate';
 }
 function restoreGroups() {
  for (const group of touched.values()) {
   for (const [name,value] of [['clip-path',group.clip],['translate',group.translate],['will-change',group.willChange]]) {
    if (value) group.node.style.setProperty(name,value); else group.node.style.removeProperty(name);
   }
  }
  touched.clear();
 }
 function phase(name) { layer.dataset.pageTransition = name; }
 function tween(token, duration, render) {
  return new Promise(resolve => {
   const start = win.performance.now();
   token.stopStep = () => resolve(false);
   const tick = now => {
    if (!active(token)) { resolve(false); return; }
    const t = token.immediate || quiet() ? 1 : clamp((now - start) / Math.max(1,duration));
    render(t);
    if (t === 1) { token.stopStep = null; frame = 0; resolve(true); }
    else frame = win.requestAnimationFrame(tick);
   };
   tick(start);
  });
 }
 function stop({preserve = false} = {}) {
  if (job) { const previous = job; job = null; win.cancelAnimationFrame(frame); frame = 0; previous.stopStep?.(); previous.resolve(false); }
  if (!preserve) { restoreGroups(); layer.hidden = true; phase('idle'); delete html.dataset.pageTransition; progress = 0; }
 }
 function finish(token) {
  if (!active(token)) return;
  job = null; restoreGroups(); layer.hidden = true; phase('idle'); delete html.dataset.pageTransition; progress = 0;
  token.resolve(true);
 }
 async function perform(token, options) {
  const returning = options.direction === 'return';
  const currentGroups = returning ? groups(options.source) : [];
  if (returning && currentGroups.length && sheet.style.visibility === 'hidden') progress = 0;
  if (returning && currentGroups.length && progress === 0) {
   sheet.style.visibility = 'hidden'; phase('content-out');
   const starts = currentGroups.map(group => group.progress), end = 220 + (currentGroups.length - 1) * 55;
   if (!await tween(token,end,t=>{
    const time=t*end;
    currentGroups.forEach((group,i)=>{const p=clamp((time-(currentGroups.length-1-i)*55)/220);paintGroup(group,starts[i]*(1-p*p));});
   })) return;
   mask(1);
  } else {
   phase('cover');
   const start=progress;
   if (!await tween(token,340*(1-start),t=>mask(start+(1-start)*out(t)))) return;
  }
  if (!active(token)) return;
  phase('commit');
  // commit must resolve after the existing navigation restored scroll/focus.
  const committed = await options.commit();
  if (!active(token)) return;
  if (committed === false) { stop(); return; }
  if (returning) {
   phase('uncover');
   if (!await tween(token,240,t=>mask(1-t*t))) return;
  } else {
   const incoming = groups(options.resolveTarget?.());
   incoming.forEach(group=>paintGroup(group,0));
   sheet.style.visibility='hidden'; progress=0; phase('content-in');
   const end=400+Math.max(0,incoming.length-1)*75;
   if (!await tween(token,end,t=>{
    const time=t*end;incoming.forEach((group,i)=>paintGroup(group,out(clamp((time-i*75)/400))));
   })) return;
  }
  finish(token);
 }
 function run(options) {
  if (disposed) return Promise.resolve(false);
  const wasVisible = !layer.hidden && sheet.style.visibility !== 'hidden';
  stop({preserve:true});
  if (!wasVisible) progress=0;
  const colorNode = options.source || options.resolveTarget?.();
  const color = options.background || (colorNode && win.getComputedStyle(colorNode).getPropertyValue('--reading-ground')) || '#0c0d0e';
  sheet.style.background=color; layer.hidden=false; html.dataset.pageTransition='true';
  let resolve;
  const promise = new Promise(done=>{resolve=done;});
  const token={key:options.key,resolve,promise,immediate:Boolean(options.immediate),stopStep:null};job=token;
  void perform(token,options).catch(error=>{if(active(token)){stop();options.onError?.(error);}});
  return promise;
 }
 // Block only user scrolling during the short curtain. Programmatic history
 // restoration remains free to run; no overflow or scroll-lock state is saved.
 const wheel = event => { if(job) event.preventDefault(); };
 const key = event => { if(job&&['ArrowDown','ArrowUp','PageDown','PageUp','Home','End',' '].includes(event.key)&&!event.altKey&&!event.metaKey&&!event.ctrlKey)event.preventDefault(); };
 layer.addEventListener('wheel',wheel,{passive:false});layer.addEventListener('touchmove',wheel,{passive:false});doc.addEventListener('keydown',key,true);
 const reduce=()=>{if(quiet()&&job)job.immediate=true;};
 media.addEventListener?.('change',reduce);
 const observer=new win.MutationObserver(reduce);observer.observe(html,{attributes:true,attributeFilter:['data-reduced-motion']});
 return {run,cancel:()=>stop(),get busy(){return Boolean(job);},dispose(){if(disposed)return;stop();disposed=true;observer.disconnect();media.removeEventListener?.('change',reduce);doc.removeEventListener('keydown',key,true);layer.remove();}};
}
