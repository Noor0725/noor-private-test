// Generated from vendor/magazine-timeline by scripts/build-activity-timeline.mjs. Do not hand-edit.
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
function wrap(min, max, value) {
  const range = max - min;
  return (range + (value - min) % range) % range + min;
}
function createTimelineCarousel(root, options) {
  const p = MT_PHYSICS;
  const carousel = root.querySelector(".timeline-carousel");
  const slidesEl = root.querySelector(".timeline-slides");
  const canvas = root.querySelector(".timeline-sticks__canvas");
  const labelsTrack = root.querySelector(".timeline-sticks__track");
  if (!carousel || !slidesEl || !canvas) {
    return { destroy() {
    }, setEnabled() {
    }, resize() {
    } };
  }
  const stage = root;
  const cv = canvas;
  const slides = slidesEl;
  const slideEls = [...root.querySelectorAll(".timeline-slide")];
  const contentEls = [...root.querySelectorAll(".timeline-slide__content")];
  const setCount = options.count;
  let enabled = false;
  let dragging = false;
  let raf = 0;
  let last = performance.now();
  let x = 0;
  let sx = 0;
  let vel = 0;
  let downX = 0;
  let downY = 0;
  let originX = 0;
  let startX = 0;
  let total = 1;
  let margin = 0;
  let gain = window.innerWidth < 650 ? p.dragGainMobile : p.dragGainDesktop;
  let recs = [];
  let year = -1;
  let moved = false;
  let activePointer = null;
  let downTarget = null;
  const stick = {
    ctx: canvas.getContext("2d"),
    w: 0,
    h: 0,
    dpr: 1,
    step: p.stickLw + p.stickGap,
    U: 0,
    pattern: new Uint8Array(0),
    heights: new Float32Array(0),
    hover: false,
    mx: -1,
    lastBeat: -1,
    audios: [],
    audioI: 0
  };
  {
    const labels = options.labels;
    const pat = [];
    const totalTicks = options.count * p.stickImagesPerBeat;
    for (let i = 0; i < labels.length; i++) {
      const span = Math.max(1, (labels[i + 1]?.index ?? totalTicks) - labels[i].index);
      pat.push(1);
      for (let j = 1; j < span; j++) pat.push(0);
    }
    stick.pattern = Uint8Array.from(pat);
  }
  function playBeat() {
    if (!stick.audios.length) return;
    const a = stick.audios[stick.audioI++ % stick.audios.length];
    a.currentTime = 0;
    a.play().catch(() => {
    });
  }
  function resizeSticks() {
    const host = cv.parentElement;
    if (!host || !stick.ctx) return;
    stick.w = host.clientWidth;
    stick.h = host.clientHeight;
    stick.dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.floor(stick.w * stick.dpr);
    cv.height = Math.floor(stick.h * stick.dpr);
    stick.ctx.setTransform(stick.dpr, 0, 0, stick.dpr, 0, 0);
    stick.ctx.strokeStyle = getComputedStyle(root).color;
    stick.ctx.lineWidth = p.stickLw;
    const n = Math.ceil(stick.w / stick.step) + 4;
    if (n !== stick.heights.length) stick.heights = new Float32Array(n);
    if (labelsTrack) {
      const width = stick.pattern.length * p.stickLabelStep;
      labelsTrack.style.width = `${width * 2}px`;
    }
  }
  function shiftHeights(from, to) {
    const n = stick.heights.length;
    if (!n) return;
    const d = to - from;
    if (Math.abs(d) >= n) {
      stick.heights.fill(0);
      return;
    }
    if (d > 0) {
      stick.heights.copyWithin(0, d, n);
      stick.heights.fill(0, n - d, n);
    } else if (d < 0) {
      const v = -d;
      stick.heights.copyWithin(v, 0, n + d);
      stick.heights.fill(0, 0, v);
    }
  }
  function tickSticks(dt) {
    const ctx = stick.ctx;
    if (!ctx || stick.w <= 0) return;
    ctx.clearRect(0, 0, stick.w, stick.h);
    const b = stick.step;
    let v = stick.U % b;
    if (v < 0) v += b;
    const q = Math.floor((stick.U - v) / b);
    const baseY = stick.h - 1;
    const center2 = stick.w * 0.5;
    const near = p.stickNear * b;
    const n = Math.ceil(stick.w / b) + 4;
    if (n !== stick.heights.length) {
      const next = new Float32Array(n);
      next.set(stick.heights.subarray(0, Math.min(n, stick.heights.length)));
      stick.heights = next;
    }
    const prevQ = tickSticks.q ?? q;
    shiftHeights(prevQ, q);
    tickSticks.q = q;
    const X = Math.round((stick.U + center2) / b);
    if (stick.pattern.length && X !== stick.lastBeat) {
      let i = X % stick.pattern.length;
      if (i < 0) i += stick.pattern.length;
      if (stick.pattern[i] === 1) playBeat();
      stick.lastBeat = X;
    }
    const ease = p.stickEase * dt * 60;
    const centerEase = 0.2 * dt * 60;
    for (let O = -v, e = 0; O <= stick.w + b; O += b, e++) {
      const t = q + e;
      let tall = false;
      if (stick.pattern.length) {
        let i = t % stick.pattern.length;
        if (i < 0) i += stick.pattern.length;
        tall = stick.pattern[i] === 1;
      }
      const baseH = tall ? p.stickMjh : p.stickMh;
      let extra = 0;
      if (t === X) extra += 50 - baseH;
      else if (stick.hover && stick.mx >= 0) {
        const dist = Math.abs(O - stick.mx);
        if (dist < near) {
          const fall = 1 / Math.max(1e-3, p.stickFall);
          extra = p.stickBoost * Math.pow(1 - dist / near, fall);
        }
      }
      const prev = stick.heights[e] || 0;
      const k = t === X ? centerEase : ease;
      stick.heights[e] = prev + (extra - prev) * Math.min(1, k);
      const h = baseH + stick.heights[e];
      let a = p.stickAlpha;
      if (t === X) {
        const u = Math.max(0, Math.min(1, (h - baseH) / Math.max(1, 50 - baseH)));
        a = p.stickAlpha + u * (1 - p.stickAlpha);
      }
      ctx.globalAlpha = a;
      const px = Math.round(O) + 0.5;
      ctx.beginPath();
      ctx.moveTo(px, baseY);
      ctx.lineTo(px, baseY - h);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    if (labelsTrack) {
      const width = stick.pattern.length * p.stickLabelStep;
      if (width) {
        let c = stick.U % width;
        if (c < 0) c += width;
        labelsTrack.style.transform = `translate3d(${-c}px, 0, 0)`;
      }
    }
  }
  function measure() {
    gain = window.innerWidth < 650 ? p.dragGainMobile : p.dragGainDesktop;
    slides.style.transform = "translate3d(0,0,0)";
    slideEls.forEach((el) => {
      el.style.transform = "translate3d(0,0,0)";
    });
    recs = slideEls.map((el, i) => {
      const box = el.getBoundingClientRect();
      const mr = parseFloat(getComputedStyle(el).marginRight) || 0;
      if (i === (setCount || slideEls.length) - 1) margin = mr;
      return {
        el,
        content: contentEls[i],
        start: box.left - window.innerWidth,
        end: box.right,
        left: box.left,
        out: true,
        firstYear: el.dataset.firstYear,
        video: el.querySelector("video")
      };
    });
    const first = recs[0];
    const loopAt = recs[setCount];
    const lastOfSet = recs[setCount - 1];
    if (loopAt && first) {
      total = Math.max(1, loopAt.left - first.left);
    } else {
      total = Math.max(1, (lastOfSet?.end ?? 0) + margin - (first?.left ?? 0));
    }
    center = centerOffset();
    resizeSticks();
  }
  function centerOffset() {
    const first = recs[0], bounds = root.getBoundingClientRect();
    return first ? (first.left + first.end) / 2 - bounds.left - bounds.width / 2 : 0;
  }
  let activeIndex = -1, center = 0;
  function apply(dt) {
    if (!enabled) {
      tickSticks(dt);
      return;
    }
    const prev = sx;
    sx = options.quiet ? x : damp(sx, x, p.lerp, dt);
    vel = sx - x;
    const scale = recs.length ? stick.pattern.length * p.stickLabelStep / total : 1;
    stick.U = (sx - center) * scale - stick.w / 2;
    const index = wrap(0, setCount, Math.round((sx - center) * setCount / total));
    if (index !== activeIndex) {
      activeIndex = index;
      options.onSelect?.(index);
    }
    const offset = wrap(0, total, sx);
    slides.style.transform = `translate3d(${-offset}px, 0, 0)`;
    recs.forEach((rec) => {
      if (rec.content && window.innerWidth >= 650 && !options.quiet) {
        rec.content.style.transform = `rotateY(${vel * p.rotateY}deg)`;
      }
      const box = rec.el.getBoundingClientRect();
      const vis = box.right > 0 && box.left < window.innerWidth;
      if (vis && rec.out) {
        rec.out = false;
        rec.el.classList.add("is-active");
        rec.video?.play().catch(() => {
        });
        if (rec.firstYear != null) {
          const y = parseInt(rec.firstYear, 10);
          if (y !== year) {
            year = y;
            options.onYear?.(y);
          }
        }
      } else if (!vis && !rec.out) {
        rec.out = true;
        rec.el.classList.remove("is-active");
        rec.video?.pause();
      }
    });
    if (Math.abs(sx - prev) > 0.01 || dragging) tickSticks(dt);
    else tickSticks(dt);
  }
  function onDown(e) {
    if (!enabled || !e.isPrimary || e.button !== 0 || e.target.closest(".night-tools")) return;
    dragging = true;
    moved = false;
    activePointer = e.pointerId;
    downTarget = e.target;
    downX = originX = e.clientX;
    downY = e.clientY;
    startX = x + e.clientX * gain;
    stage.classList.add("is-grabbing");
  }
  function onMove(e) {
    if (!dragging || !enabled || e.pointerId !== activePointer) return;
    const dx = e.clientX - downX, dy = e.clientY - downY;
    if (!moved && Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > p.clickSlop) {
      onUp(e);
      return;
    }
    if (Math.abs(dx) > p.clickSlop) {
      moved = true;
      stage.setPointerCapture?.(e.pointerId);
    }
    if (!moved) return;
    if (e.cancelable) e.preventDefault();
    x = startX - e.clientX * gain;
  }
  function onUp(e) {
    if (e.pointerId !== activePointer) return;
    dragging = false;
    stage.classList.remove("is-grabbing");
    if (stage.hasPointerCapture?.(e.pointerId)) stage.releasePointerCapture(e.pointerId);
    activePointer = null;
  }
  function onClick(e) {
    if (moved && stage.contains(e.target)) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
    moved = false;
  }
  function onWheel(e) {
    if (!enabled || e.ctrlKey || e.target.closest(".night-tools")) return;
    e.preventDefault();
    e.stopPropagation();
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? root.clientWidth : 1;
    x += (e.deltaY + e.deltaX) * unit;
  }
  function onKey(e) {
    if (!root.contains(document.activeElement) || e.target.matches("input,select,textarea") || !enabled || e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    if (!recs.length) return;
    e.preventDefault();
    const step = (recs[0]?.end ?? 0) - (recs[0]?.left ?? 0) + margin;
    x += e.key === "ArrowRight" ? step : -step;
  }
  function onResize() {
    const keep = total ? sx / total : 0;
    measure();
    x = keep * total;
    sx = x;
  }
  const listeners = [];
  function listen(el, type, fn, options2) {
    el.addEventListener(type, fn, options2);
    listeners.push(() => el.removeEventListener(type, fn, options2));
  }
  listen(stage, "pointerdown", onDown);
  listen(window, "pointermove", onMove, { passive: false });
  listen(window, "pointerup", onUp);
  listen(window, "pointercancel", onUp);
  listen(window, "click", onClick, true);
  listen(stage, "wheel", onWheel, { passive: false });
  listen(stage, "keydown", onKey);
  listen(cv, "mouseenter", () => {
    stick.hover = true;
  });
  listen(cv, "mouseleave", () => {
    stick.hover = false;
    stick.mx = -1;
  });
  listen(cv, "mousemove", (e) => {
    stick.mx = e.offsetX;
  });
  listen(window, "resize", onResize);
  const observer = new ResizeObserver(onResize);
  observer.observe(root);
  measure();
  x = options.initialIndex == null ? options.initial || 0 : center + total * options.initialIndex / setCount;
  sx = x;
  const loop = (now) => {
    const dt = Math.min(0.05, (now - last) / 1e3);
    last = now;
    apply(dt);
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  return {
    position: () => sx,
    select(index) {
      const target = center + total * index / setCount;
      x = target + Math.round((sx - target) / total) * total;
    },
    destroy() {
      cancelAnimationFrame(raf);
      observer.disconnect();
      listeners.forEach((stop) => stop());
      stage.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
      stick.audios = [];
    },
    setEnabled(on) {
      const was = enabled;
      enabled = on;
      if (on && !was) {
        const keep = total ? sx / total : 0;
        measure();
        x = keep * total;
        sx = x;
      }
    },
    resize: onResize
  };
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
  createTimelineCarousel,
  scrambleTo
};
