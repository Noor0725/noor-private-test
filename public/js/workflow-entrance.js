// Arrival and departure for the workflow chapter only. The sticky rail keeps
// owning horizontal travel; this clock never reads wheel, touch, or scroll.
const DURATION = 1800;
const STAGGER = 48;
const BANDS = 10;
const START_PX = 129;
const clamp01 = value => value <= 0 ? 0 : value >= 1 ? 1 : value;

// Same curve as the reference entry: slow, then a fast unfurl, then a settle.
export function easeInOutExpo(amount) {
 const i = clamp01(amount);
 if (i === 0 || i === 1) return i;
 return i < 0.5 ? 2 ** (20 * i - 10) / 2 : (2 - 2 ** (-20 * i + 10)) / 2;
}

export function workflowEntrancePose(progress, height, index = 0) {
 const k = clamp01(progress);
 const full = Math.max(1, height);
 const start = Math.min(0.46, Math.max(0.12, START_PX / full));
 const curl = -4 * (k - 0.5) ** 2 + 1;
 const side = index % 2 ? 1 : -1;
 return {
  k,
  scale: start + (1 - start) * k,
  curl,
  shift: (1 - k) * Math.min(48, full * 0.07),
  tilt: curl * 8,
  yaw: curl * 4 * side,
  depth: curl * 36
 };
}

export function workflowEntranceBandAngle(curl, index, count) {
 const n = (index + 0.5) / Math.max(1, count) - 0.5;
 return curl * n * 96;
}

function visibleRatio(rect, height) {
 const top = Math.max(rect.top, 0), bottom = Math.min(rect.bottom, height);
 return rect.height > 0 ? Math.max(0, bottom - top) / rect.height : 0;
}

export function mountWorkflowEntrance(root) {
 const doc = root?.ownerDocument, win = doc?.defaultView;
 const chapter = root?.querySelector?.('#chapter-workflows');
 const stage = chapter?.querySelector('[data-workflow-pin]');
 const cards = [...chapter?.querySelectorAll('[data-workflow-journey] [data-workflow-card]') || []];
 if (!doc || !win || !chapter || !stage || !cards.length) return () => {};
 const html = doc.documentElement;
 const reduced = win.matchMedia('(prefers-reduced-motion: reduce)');
 const quiet = () => reduced.matches || html.dataset.reducedMotion === 'true';
 const records = new Map(cards.map(card => [card, {k: chapter.dataset.workflowEntrance === 'settled' ? 1 : 0, height: 0}]));
 let frame = 0, target = null, started = 0, origins = [], dead = false, pinnedSeen = false;
 const ensureCss = () => {
  if (doc.getElementById('workflow-entrance-css')) return;
  const link = doc.createElement('link');
  link.id = 'workflow-entrance-css'; link.rel = 'stylesheet';
  link.href = new URL('../css/workflow-entrance.css', import.meta.url).href;
  doc.head.append(link);
 };
 function measure(card) {
  const record = records.get(card), height = card.offsetHeight;
  if (height > 40) record.height = height;
  return record.height || card.getBoundingClientRect().height || 480;
 }
 function clearCard(card) {
  const surface = card.querySelector('.workflow-journey-card-surface');
  card.querySelector(':scope > .workflow-entrance-sheet')?.remove();
  for (const name of ['transform', 'transform-origin', 'transform-style', 'will-change']) card.style.removeProperty(name);
  surface?.style.removeProperty('opacity');
 }
 function sheetFor(card) {
  let sheet = card.querySelector(':scope > .workflow-entrance-sheet');
  if (sheet) return sheet;
  const surface = card.querySelector('.workflow-journey-card-surface');
  if (!surface) return null;
  sheet = doc.createElement('div');
  sheet.className = 'workflow-entrance-sheet';
  sheet.inert = true;
  sheet.setAttribute('aria-hidden', 'true');
  sheet.style.cssText = 'position:absolute;inset:0;z-index:4;pointer-events:none';
  for (let i = 0; i < BANDS; i++) {
   const band = doc.createElement('div');
   band.className = 'workflow-entrance-band';
   band.style.cssText = 'position:absolute;left:0;right:0;overflow:hidden;pointer-events:none';
   const clone = surface.cloneNode(true);
   clone.querySelectorAll('[id]').forEach(node => node.removeAttribute('id'));
   clone.removeAttribute('id');
   clone.style.position = 'absolute';
   clone.style.left = '0';
   clone.style.width = '100%';
   band.append(clone);
   sheet.append(band);
  }
  card.append(sheet);
  return sheet;
 }
 function paintBands(card, curl) {
  const record = records.get(card);
  const show = curl > (record.bent ? 0.045 : 0.09);
  record.bent = show;
  const surface = card.querySelector('.workflow-journey-card-surface');
  if (!show) {
   card.querySelector(':scope > .workflow-entrance-sheet')?.remove();
   surface?.style.removeProperty('opacity');
   return;
  }
  const sheet = sheetFor(card);
  if (!sheet || !surface) return;
  surface.style.opacity = '0';
  const height = measure(card);
  const bands = [...sheet.children];
  bands.forEach((band, index) => {
   const y0 = Math.round(index * height / bands.length);
   const y1 = Math.round((index + 1) * height / bands.length);
   const angle = workflowEntranceBandAngle(curl, index, bands.length);
   const hinge = (index + 0.5) / bands.length < 0.5 ? '100%' : '0%';
   band.style.transformOrigin = `50% ${hinge}`;
   band.style.transform = `perspective(820px) rotateX(${angle.toFixed(2)}deg)`;
   band.style.top = `${y0}px`;
   band.style.height = `${Math.max(1, y1 - y0)}px`;
   const clone = band.firstElementChild;
   clone.style.top = `${-y0}px`;
   clone.style.height = `${height}px`;
  });
 }
 function paint(card, k, index) {
  const record = records.get(card);
  record.k = clamp01(k);
  if (record.k >= 0.999 && target === 1) { clearCard(card); record.k = 1; record.bent = false; return; }
  const pose = workflowEntrancePose(record.k, measure(card), index);
  card.style.willChange = 'transform';
  card.style.transformStyle = 'preserve-3d';
  card.style.transformOrigin = '50% 42%';
  card.style.transform = `perspective(1500px) translate3d(0, ${pose.shift.toFixed(2)}px, ${pose.depth.toFixed(2)}px) rotateX(${pose.tilt.toFixed(2)}deg) rotateY(${pose.yaw.toFixed(2)}deg) scale(${pose.scale.toFixed(4)})`;
  paintBands(card, pose.curl);
 }
 function finish() {
  frame = 0;
  if (target === 1) {
   cards.forEach(card => { clearCard(card); const record = records.get(card); record.k = 1; record.bent = false; });
   chapter.dataset.workflowEntrance = 'settled';
  } else {
   chapter.dataset.workflowEntrance = 'away';
   if (gone()) cards.forEach(card => { clearCard(card); records.get(card).bent = false; });
  }
  target = null;
 }
 function tick(now) {
  frame = 0;
  if (dead) return;
  if (quiet()) { settle(); return; }
  const elapsed = now - started;
  const entering = target === 1;
  let done = true;
  cards.forEach((card, index) => {
   const lead = entering ? index : cards.length - 1 - index;
   const local = clamp01((elapsed - lead * STAGGER) / DURATION);
   if (local < 1) done = false;
   const next = origins[index] + (target - origins[index]) * easeInOutExpo(local);
   paint(card, next, index);
  });
  if (done || elapsed > DURATION + cards.length * STAGGER + 40) finish();
  else frame = win.requestAnimationFrame(tick);
 }
 function go(next) {
  if (dead) return;
  if (quiet()) { settle(); return; }
  const current = cards.map(card => records.get(card).k);
  if (next === 1 && current.every(k => k >= 0.999)) { settle(); return; }
  if (next === 0 && current.every(k => k <= 0.001) && gone()) { chapter.dataset.workflowEntrance = 'away'; cards.forEach(clearCard); target = null; win.cancelAnimationFrame(frame); frame = 0; return; }
  if (target === next && frame) return;
  origins = current;
  target = next;
  started = win.performance.now();
  chapter.dataset.workflowEntrance = 'play';
  cards.forEach(measure);
  win.cancelAnimationFrame(frame);
  tick(started);
 }
 function settle() {
  win.cancelAnimationFrame(frame); frame = 0; target = null;
  cards.forEach(card => { clearCard(card); const record = records.get(card); record.k = 1; record.bent = false; });
  chapter.dataset.workflowEntrance = 'settled';
 }
 function gone() {
  const rect = stage.getBoundingClientRect();
  return rect.bottom <= 8 || rect.top >= win.innerHeight - 8;
 }
 function place() {
  const rect = stage.getBoundingClientRect(), vh = win.innerHeight || 1;
  return {rect, amount: visibleRatio(rect, vh)};
 }
 function sync() {
  if (dead) return;
  if (quiet()) { settle(); return; }
  const {rect, amount} = place();
  if (rect.top <= 24 && rect.top >= -24 && amount > 0.7) pinnedSeen = true;
  const active = chapter.dataset.workflowEntrance === 'settled' || chapter.dataset.workflowEntrance === 'play' || target === 1;
  // Sideways reading keeps the stage pinned. Leaving is a real vertical exit.
  const away = active && (amount <= 0.18 || rect.top < -70 || (pinnedSeen && rect.top > 110));
  if (amount >= 0.4 && !away) go(1);
  else if (away) go(0);
  else if (amount <= 0.02 && chapter.dataset.workflowEntrance === 'away') cards.forEach(clearCard);
 }
 ensureCss();
 if (chapter.dataset.workflowEntrance !== 'settled') cards.forEach(card => records.get(card).k = 0);
 const observer = new win.IntersectionObserver(sync, {threshold: [0, 0.12, 0.4, 0.75, 1]});
 observer.observe(stage);
 const onReduce = () => sync();
 reduced.addEventListener?.('change', onReduce);
 const prefs = new win.MutationObserver(onReduce);
 prefs.observe(html, {attributes: true, attributeFilter: ['data-reduced-motion']});
 const resized = new win.ResizeObserver(() => { if (!dead && target != null) cards.forEach(measure); });
 resized.observe(stage);
 sync();
 return () => {
  if (dead) return;
  dead = true;
  win.cancelAnimationFrame(frame);
  observer.disconnect();
  prefs.disconnect();
  resized.disconnect();
  reduced.removeEventListener?.('change', onReduce);
  const seen = cards.some(card => records.get(card).k > 0.5);
  cards.forEach(clearCard);
  if (seen) chapter.dataset.workflowEntrance = 'settled';
  else delete chapter.dataset.workflowEntrance;
 };
}
