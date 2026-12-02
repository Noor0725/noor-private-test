import {createScrollGeometry} from './scroll-geometry.js';

// A layer with 8% bleed above and below is 116% of the aperture height.
// 5% translation of that layer consumes at most 5.8% of the aperture.
export function photoShift(top, height, viewport) {
 if (!Number.isFinite(top) || !(height > 0) || !(viewport > 0)) return 0;
 const progress = (viewport - top) / (viewport + height);
 return Math.max(-5, Math.min(5, (progress - .5) * 10));
}

export function mountChapterParallax(root, clock) {
 const layers = [...root.querySelectorAll('.workflow-intro-desert,.demo-media > .demo-parallax-media')];
 if (!layers.length) return () => {};
 const win = root.ownerDocument.defaultView;
 const motion = win.matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)');
 const touch = win.matchMedia('(any-pointer:coarse)');
 const hosts = layers.map(layer => layer.parentElement);
 const geometry = createScrollGeometry([...hosts, root], {win, request:clock.request});
 const ios = /iP(?:ad|hone|od)/.test(win.navigator.userAgent) ||
  (win.navigator.platform === 'MacIntel' && win.navigator.maxTouchPoints > 1);
 let stop;
 function update() {
  const y = win.scrollY, viewport = win.innerHeight;
  geometry.measure(y);
  layers.forEach((layer, i) => {
   const rect = geometry.rect(hosts[i], y);
   if (rect.bottom < 0 || rect.top > viewport) return;
   const shift = photoShift(rect.top, rect.height, viewport).toFixed(3) + '%';
   if (layer.style.getPropertyValue('--photo-shift') !== shift) layer.style.setProperty('--photo-shift', shift);
  });
 }
 function configure() {
  stop?.();stop = null;
  if (motion.matches && !touch.matches && !ios && root.ownerDocument.documentElement.dataset.reducedMotion !== 'true') {
   stop = clock.subscribe(update);
  } else {
   for (const layer of layers) layer.style.removeProperty('--photo-shift');
  }
 }
 const prefs = new win.MutationObserver(configure);
 prefs.observe(root.ownerDocument.documentElement, {attributes:true, attributeFilter:['data-reduced-motion']});
 motion.addEventListener('change', configure);
 touch.addEventListener('change', configure);
 configure();
 return () => {
  stop?.();geometry.dispose();prefs.disconnect();
  motion.removeEventListener('change', configure);touch.removeEventListener('change', configure);
  for (const layer of layers) layer.style.removeProperty('--photo-shift');
 };
}
