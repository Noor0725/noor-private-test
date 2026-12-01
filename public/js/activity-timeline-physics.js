// Generated from vendor/magazine-timeline by scripts/build-activity-timeline.mjs.
const MT_PHYSICS = {
  dragGainDesktop: 2,
  dragGainMobile: 3.5,
  lerp: 0.1,
  rotateY: 0.05,
  clickSlop: 10,
  stickGap: 10,
  stickLw: 1,
  stickMh: 12,
  stickMjh: 22,
  stickAlpha: 0.25,
  stickNear: 10,
  stickBoost: 18,
  stickFall: 0.55,
  stickEase: 0.1,
  stickLabelStep: 11,
  stickImagesPerBeat: 9
};
function damp(current, target, lambda, dt) {
  return current + (target - current) * (1 - Math.pow(1 - lambda, dt * 60));
}
const CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
function scrambleTo(el, next, duration = 0.45) {
  let raf = 0;
  let stopped = false;
  const from = el.textContent || "";
  const len = Math.max(from.length, next.length);
  const start = performance.now();
  const tick = (now) => {
    if (stopped) return;
    const t = Math.min(1, (now - start) / (duration * 1e3));
    let out = "";
    for (let i = 0; i < len; i++) {
      if (t > i / len) out += next[i] ?? "";
      else out += CHARS[Math.random() * CHARS.length | 0];
    }
    el.textContent = out;
    if (t < 1) raf = requestAnimationFrame(tick);
    else el.textContent = next;
  };
  raf = requestAnimationFrame(tick);
  return () => {
    stopped = true;
    cancelAnimationFrame(raf);
  };
}
export {
  MT_PHYSICS,
  damp,
  scrambleTo
};
