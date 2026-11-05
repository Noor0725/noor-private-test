// The business renderer owns the supplied HTML and its delegated events. This
// module owns only the independent settings surface, its mask and accessibility.
let markupId = 0;
const sessions = new WeakMap();
const clamp = value => Math.max(0, Math.min(1, value));
const easeOut = value => 1 - (1 - value) ** 3;
const focusSelector = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),summary,[tabindex]:not([tabindex="-1"])';

export function settingsOverlayMarkup(content, artwork = '') {
 const id = `reference-settings-mask-${++markupId}`;
 return `<section id="chapter-settings" class="reference-settings stream-layout-settings" data-reference-settings data-chapter-theme="rose" data-stream-palette="rose" data-settings-open="false" data-settings-phase="closed" role="dialog" aria-modal="true" aria-labelledby="reference-settings-label" aria-hidden="true" hidden>
  <svg class="reference-settings-defs" width="0" height="0" aria-hidden="true" focusable="false"><defs><clipPath id="${id}" clipPathUnits="objectBoundingBox"><path data-settings-mask d="M0 0H1V0H0Z"/></clipPath></defs></svg>
  <div class="reference-settings-sheet" data-settings-sheet style="clip-path:url(#${id})">
   <div class="reference-settings-scroll" data-settings-scroll tabindex="-1">
    <div class="reference-settings-layout">
     ${artwork ? `<div class="reference-settings-art" data-settings-art>${artwork}</div>` : ''}
     <div class="stream-chapter-body reference-settings-body" id="settings-content">${content}</div>
    </div>
   </div>
  </div>
  <header class="reference-settings-chrome"><div><span>NOOR / PREFERENCES</span><h2 id="reference-settings-label" tabindex="-1">设置</h2></div><button type="button" class="reference-settings-close" data-reference-settings-close aria-label="关闭设置，返回原页面"><span>返回</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button></header>
 </section>`;
}

/**
 * open({trigger, immediate}) / close({restoreFocus, notify, immediate}) return a
 * promise resolving true when completed, false when superseded or disposed.
 * onClose runs after the exit, so a caller can restore its route without a flash.
 * manageScroll:false lets an existing application scroll lock own overflow.
 * dispose() preserves an open DOM surface for the app's body-only refresh cycle.
 */
export function mountReferenceSettings(root, {onOpen, onClose, manageScroll = true} = {}) {
 const section = root?.matches?.('[data-reference-settings]') ? root : root?.querySelector('[data-reference-settings]');
 if (!section) return {open:async()=>false, close:async()=>false, refresh:()=>{}, dispose:()=>{}, get isOpen(){return false;}};
 const doc = section.ownerDocument, win = doc.defaultView, html = doc.documentElement;
 const sheet = section.querySelector('[data-settings-sheet]');
 const mask = section.querySelector('[data-settings-mask]');
 const scroller = section.querySelector('[data-settings-scroll]');
 const closeButton = section.querySelector('[data-reference-settings-close]');
 const title = section.querySelector('#reference-settings-label');
 const reduced = win.matchMedia('(prefers-reduced-motion: reduce)');
 const quiet = () => reduced.matches || html.dataset.reducedMotion === 'true';
 const oldSession = sessions.get(section);
 let returnFocus = oldSession?.returnFocus || null;
 let phase = section.dataset.settingsOpen === 'true' && !section.hidden ? 'open' : 'closed';
 const wasOpen = phase === 'open';
 let disposed = false, frame = 0, job = null, maskProgress = wasOpen ? 1 : 0;
 let lock = null, inerted = [], groups = [], focusGuard = false;
 let desiredOpen = wasOpen;
 const originalMask = `url(#${mask.parentElement.id})`;

 const visible = node => Boolean(node?.isConnected && !node.closest('[hidden],[inert]') && node.getClientRects().length && win.getComputedStyle(node).visibility !== 'hidden');
 const externalDialog = () => [...doc.querySelectorAll('dialog[open]')].some(node => !section.contains(node));
 const focus = node => { if (visible(node)) node.focus({preventScroll:true}); };
 function setMask(progress) {
  maskProgress = clamp(progress);
  if (maskProgress >= 1) { sheet.style.clipPath = 'none'; return; }
  sheet.style.clipPath = originalMask;
  const edge = maskProgress * 1.06 - .03;
  const bow = Math.sin(Math.PI * maskProgress) * .075;
  mask.setAttribute('d', `M0 0H1V${edge}Q.5 ${edge + bow * 2} 0 ${edge}Z`);
 }
 function setGroup(group, progress) {
  group.progress = clamp(progress);
  if (group.progress >= 1) {
   group.node.style.removeProperty('clip-path');
   group.node.style.removeProperty('translate');
   return;
  }
  const edge = group.progress * 102 - 2;
  const bow = Math.sin(Math.PI * group.progress) * 5;
  group.node.style.clipPath = `polygon(0 0,100% 0,100% ${edge}%,75% ${edge + bow * .75}%,50% ${edge + bow}%,25% ${edge + bow * .75}%,0 ${edge}%)`;
  group.node.style.translate = `0 ${(1 - group.progress) * 12}px`;
 }
 function refresh() {
  const nodes = [section.querySelector('[data-settings-art]'), section.querySelector('.settings-nav'), section.querySelector('.settings-split > .page-panel')].filter(Boolean);
  if (!nodes.length) nodes.push(section.querySelector('.reference-settings-body'));
  const previous = new Map(groups.map(group => [group.node, group]));
  groups = nodes.filter(Boolean).map(node => previous.get(node) || {node, progress:phase === 'closed' ? 0 : 1});
  for (const group of groups) group.node.classList.add('reference-settings-reveal');
  // Retain the original heading/video nodes without enrolling them in the old
  // water-journey or scroll-driven demo-heading animations.
  for (const node of section.querySelectorAll('[data-settings-art] [data-water-journey],[data-settings-art] [data-demo-heading]')) {
   node.removeAttribute('data-water-journey'); node.removeAttribute('data-demo-heading');
  }
 }
 function protectBackground() {
  if (inerted.length) return;
  let branch = section;
  while (branch.parentElement && branch !== doc.body) {
   for (const sibling of branch.parentElement.children) {
    if (sibling === branch || sibling.matches('script,style,link,dialog,.toast,[aria-live],[role="status"]')) continue;
    inerted.push([sibling, sibling.inert]); sibling.inert = true;
   }
   branch = branch.parentElement;
  }
 }
 function lockScroll() {
  if (lock || !manageScroll) return;
  lock = {x:win.scrollX, y:win.scrollY, htmlOverflow:html.style.overflow, bodyOverflow:doc.body.style.overflow};
  html.style.overflow = 'hidden'; doc.body.style.overflow = 'hidden';
 }
 function release() {
  for (const [node, value] of inerted) node.inert = value;
  inerted = [];
  if (lock) {
   const saved = lock; lock = null;
   html.style.overflow = saved.htmlOverflow; doc.body.style.overflow = saved.bodyOverflow;
   win.scrollTo({left:saved.x, top:saved.y, behavior:'instant'});
  }
 }
 function stopJob() {
  win.cancelAnimationFrame(frame); frame = 0;
  if (job) { const old = job; job = null; old.resolve(false); }
 }
 function updatePhase(value) { phase = value; section.dataset.settingsPhase = value; }
 function finishOpen(resolve, takeFocus = true) {
  setMask(1); groups.forEach(group => setGroup(group, 1));
  scroller.inert = false; updatePhase('open'); job = null;
  if (takeFocus && !externalDialog()) focus(title);
  section.dispatchEvent(new win.CustomEvent('noor:settings-opened', {bubbles:true}));
  onOpen?.(); resolve(true);
 }
 function finishClose(resolve, options) {
  groups.forEach(group => setGroup(group, 0)); setMask(0);
  section.hidden = true; section.setAttribute('aria-hidden', 'true');
  section.dataset.settingsOpen = 'false'; scroller.inert = false;
  updatePhase('closed'); job = null; release();
  section.dispatchEvent(new win.CustomEvent('noor:settings-closed', {bubbles:true}));
  if (options.notify) onClose?.();
  if (options.restoreFocus && !externalDialog()) {
   const target = visible(returnFocus) ? returnFocus : doc.querySelector('[data-stream-menu]');
   focus(target);
  }
  resolve(true);
 }
 function animateOpening(resolve, immediate, takeFocus) {
  const fromMask = maskProgress, starts = groups.map(group => group.progress);
  const total = 150 + Math.max(0, groups.length - 1) * 75 + 400;
  const start = win.performance.now();
  const render = now => {
   if (disposed || !desiredOpen) return;
   const time = immediate || quiet() ? total : now - start;
   setMask(fromMask + (1 - fromMask) * easeOut(clamp(time / 340)));
   groups.forEach((group, i) => setGroup(group, starts[i] + (1 - starts[i]) * easeOut(clamp((time - 150 - i * 75) / 400))));
   if (time >= total) finishOpen(resolve, takeFocus); else frame = win.requestAnimationFrame(render);
  };
  render(start);
 }
 function animateClosing(resolve, options) {
  const starts = groups.map(group => group.progress), fromMask = maskProgress;
  const contentEnd = 220 + Math.max(0, groups.length - 1) * 55;
  const total = contentEnd + 240, start = win.performance.now();
  const render = now => {
   if (disposed || desiredOpen) return;
   const time = options.immediate || quiet() ? total : now - start;
   groups.forEach((group, i) => {
    const t = clamp((time - (groups.length - 1 - i) * 55) / 220);
    setGroup(group, starts[i] * (1 - t * t));
   });
   const t = clamp((time - contentEnd) / 240);
   setMask(fromMask * (1 - t * t));
   if (time >= total) finishClose(resolve, options); else frame = win.requestAnimationFrame(render);
  };
  render(start);
 }
 function open({trigger, immediate = false, focus:takeFocus = true} = {}) {
  if (disposed) return Promise.resolve(false);
  if (desiredOpen && (phase === 'opening' || phase === 'open')) return job?.promise || Promise.resolve(true);
  stopJob(); refresh(); desiredOpen = true;
  if (phase === 'closed') {
   returnFocus = trigger || (section.contains(doc.activeElement) ? returnFocus : doc.activeElement);
   groups.forEach(group => setGroup(group, 0)); setMask(0);
  }
  section.hidden = false; section.setAttribute('aria-hidden', 'false'); section.dataset.settingsOpen = 'true';
  lockScroll(); protectBackground(); scroller.inert = true; updatePhase('opening');
  section.dispatchEvent(new win.CustomEvent('noor:settings-opening', {bubbles:true}));
  if (takeFocus) focus(closeButton);
  const promise = new Promise(resolve => { job = {resolve}; });
  job.promise = promise;
  job.takeFocus = takeFocus;
  animateOpening(job.resolve, immediate, takeFocus);
  return promise;
 }
 function close({restoreFocus = true, notify = true, immediate = false} = {}) {
  if (disposed) return Promise.resolve(false);
  if (!desiredOpen && phase === 'closed') return Promise.resolve(true);
  if (!desiredOpen && phase === 'closing') return job?.promise || Promise.resolve(true);
  stopJob(); desiredOpen = false; updatePhase('closing'); scroller.inert = true;
  if (section.contains(doc.activeElement) && doc.activeElement !== closeButton) focus(closeButton);
  const promise = new Promise(resolve => { job = {resolve}; });
  job.promise = promise;
  job.closeOptions = {restoreFocus, notify, immediate};
  animateClosing(job.resolve, {restoreFocus, notify, immediate});
  return promise;
 }
 function keydown(event) {
  if (!desiredOpen || externalDialog()) return;
  if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); void close(); return; }
  if (event.key !== 'Tab') return;
  const nodes = [...section.querySelectorAll(focusSelector)].filter(visible);
  const first = nodes[0] || closeButton, last = nodes.at(-1) || closeButton;
  if (event.shiftKey && (doc.activeElement === first || !nodes.includes(doc.activeElement))) { event.preventDefault(); focus(last); }
  else if (!event.shiftKey && (doc.activeElement === last || !nodes.includes(doc.activeElement))) { event.preventDefault(); focus(first); }
 }
 function containFocus(event) {
  if (!desiredOpen || focusGuard || section.contains(event.target) || externalDialog()) return;
  focusGuard = true; focus(closeButton); focusGuard = false;
 }
 const click = event => { if (event.target.closest('[data-reference-settings-close]')) { event.preventDefault(); void close(); } };
 const preference = () => {
  if (!quiet() || !job) return;
  if (desiredOpen) { const {resolve,takeFocus} = job; win.cancelAnimationFrame(frame); finishOpen(resolve, takeFocus); }
  else { const resolve = job.resolve; win.cancelAnimationFrame(frame); finishClose(resolve, job.closeOptions || {notify:true, restoreFocus:true}); }
 };
 const mutation = new win.MutationObserver(preference);
 mutation.observe(html, {attributes:true, attributeFilter:['data-reduced-motion']});
 reduced.addEventListener?.('change', preference);
 section.addEventListener('click', click);
 doc.addEventListener('keydown', keydown, true); doc.addEventListener('focusin', containFocus, true);
 root.addEventListener('noor:settings-synced', refresh);
 refresh();
 if (wasOpen) {
  desiredOpen = false; updatePhase('closed');
  void open({trigger:returnFocus, immediate:true, focus:false});
 }
 return {
  open, close, refresh,
  get isOpen() { return desiredOpen; },
  dispose() {
   if (disposed) return;
   stopJob(); disposed = true;
   sessions.set(section, {returnFocus});
   if (desiredOpen) { setMask(1); groups.forEach(group => setGroup(group, 1)); updatePhase('open'); scroller.inert = false; }
   else if (phase === 'closing') { section.hidden = true; section.dataset.settingsOpen = 'false'; section.setAttribute('aria-hidden', 'true'); updatePhase('closed'); }
   release(); mutation.disconnect(); reduced.removeEventListener?.('change', preference);
   section.removeEventListener('click', click); root.removeEventListener('noor:settings-synced', refresh);
   doc.removeEventListener('keydown', keydown, true); doc.removeEventListener('focusin', containFocus, true);
  }
 };
}
