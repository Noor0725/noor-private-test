import gsap from "gsap";
import { MT_FX, MT_PHYSICS, MT_SLIDES, timelineStickLabels } from "./data";

export type TimelineHandle = {
  destroy: () => void;
  setEnabled: (on: boolean) => void;
  resize: () => void;
};

type SlideRec = {
  el: HTMLElement;
  content: HTMLElement;
  start: number;
  end: number;
  left: number;
  out: boolean;
  firstYear?: string;
  video: HTMLVideoElement | null;
};

function damp(current: number, target: number, lambda: number, dt: number) {
  return current + (target - current) * (1 - Math.pow(1 - lambda, dt * 60));
}

function wrap(min: number, max: number, value: number) {
  return gsap.utils.wrap(min, max, value);
}

export function createTimelineCarousel(
  root: HTMLElement,
  options: { onYear?: (year: number) => void } = {},
): TimelineHandle {
  const p = MT_PHYSICS;
  const carousel = root.querySelector<HTMLElement>(".timeline-carousel");
  const slidesEl = root.querySelector<HTMLElement>(".timeline-slides");
  const canvas = root.querySelector<HTMLCanvasElement>(".timeline-sticks__canvas");
  const labelsTrack = root.querySelector<HTMLElement>(".timeline-sticks__track");
  if (!carousel || !slidesEl || !canvas) {
    return { destroy() {}, setEnabled() {}, resize() {} };
  }
  const stage = carousel;
  const cv = canvas;
  const slides = slidesEl;

  const slideEls = [...root.querySelectorAll<HTMLElement>(".timeline-slide")];
  const contentEls = [...root.querySelectorAll<HTMLElement>(".timeline-slide__content")];
  const setCount = MT_SLIDES.length;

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
  let recs: SlideRec[] = [];
  let year = -1;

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
    audios: [] as HTMLAudioElement[],
    audioI: 0,
  };

  {
    const labels = timelineStickLabels();
    const pat: number[] = [];
    const totalTicks = MT_SLIDES.length * p.stickImagesPerBeat;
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
    a.play().catch(() => {});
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
    stick.ctx.strokeStyle = "#000";
    stick.ctx.lineWidth = p.stickLw;
    const n = Math.ceil(stick.w / stick.step) + 4;
    if (n !== stick.heights.length) stick.heights = new Float32Array(n);
    if (labelsTrack) {
      const width = stick.pattern.length * p.stickLabelStep;
      labelsTrack.style.width = `${width * 2}px`;
    }
  }

  function shiftHeights(from: number, to: number) {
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

  function tickSticks(dt: number) {
    const ctx = stick.ctx;
    if (!ctx || stick.w <= 0) return;
    ctx.clearRect(0, 0, stick.w, stick.h);
    const b = stick.step;
    let v = stick.U % b;
    if (v < 0) v += b;
    const q = Math.floor((stick.U - v) / b);
    const baseY = stick.h - 1;
    const center = stick.w * 0.5;
    const near = p.stickNear * b;
    const n = Math.ceil(stick.w / b) + 4;
    if (n !== stick.heights.length) {
      const next = new Float32Array(n);
      next.set(stick.heights.subarray(0, Math.min(n, stick.heights.length)));
      stick.heights = next;
    }
    const prevQ = (tickSticks as { q?: number }).q ?? q;
    shiftHeights(prevQ, q);
    (tickSticks as { q?: number }).q = q;
    const X = Math.round((stick.U + center) / b);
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
          const fall = 1 / Math.max(0.001, p.stickFall);
          extra = p.stickBoost * Math.pow(1 - dist / near, fall);
        }
      }
      const prev = stick.heights[e] || 0;
      const k = t === X ? centerEase : ease;
      stick.heights[e] = prev + (extra - prev) * Math.min(1, k);
      const h = baseH + stick.heights[e];
      let a: number = p.stickAlpha;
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
        video: el.querySelector("video"),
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
    resizeSticks();
  }

  function apply(dt: number) {
    if (!enabled) {
      tickSticks(dt);
      return;
    }
    const prev = sx;
    sx = damp(sx, x, p.lerp, dt);
    vel = sx - x;
    const scale = recs.length
      ? (stick.pattern.length * p.stickLabelStep) / total
      : 1;
    stick.U = sx * scale;
    const offset = wrap(0, total, sx);
    slides.style.transform = `translate3d(${-offset}px, 0, 0)`;
    recs.forEach((rec) => {
      if (rec.content && window.innerWidth >= 650) {
        rec.content.style.transform = `rotateY(${vel * p.rotateY}deg)`;
      }
      const box = rec.el.getBoundingClientRect();
      const vis = box.right > 0 && box.left < window.innerWidth;
      if (vis && rec.out) {
        rec.out = false;
        rec.el.classList.add("is-active");
        rec.video?.play().catch(() => {});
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

  function point(e: MouseEvent | TouchEvent) {
    const t = "changedTouches" in e ? e.changedTouches[0] : e;
    return { x: t.clientX, y: t.clientY };
  }

  function onDown(e: MouseEvent | TouchEvent) {
    if (!enabled) return;
    const { x: px, y: py } = point(e);
    dragging = true;
    downX = px;
    downY = py;
    originX = px;
    startX = x + px * gain;
    stage.classList.add("is-grabbing");
  }

  function onMove(e: MouseEvent | TouchEvent) {
    if (!dragging || !enabled) return;
    const { x: px, y: py } = point(e);
    if (Math.abs(px - downX) > Math.abs(py - downY) && e.cancelable) {
      e.preventDefault();
      e.stopPropagation();
    }
    x = startX - px * gain;
  }

  function onUp(e: MouseEvent | TouchEvent) {
    if (!dragging) return;
    dragging = false;
    stage.classList.remove("is-grabbing");
    const { x: px } = point(e);
    if (Math.abs(px - originX) < p.clickSlop) {
      const target = (e.target as HTMLElement | null)?.closest("[data-url]");
      if (target instanceof HTMLElement && target.dataset.url) {
        /* article Flip is out of scope */
      }
    }
  }

  function onWheel(e: WheelEvent) {
    if (!enabled) return;
    e.preventDefault();
    x += e.deltaY + e.deltaX;
  }

  function onKey(e: KeyboardEvent) {
    if (!enabled || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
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

  const small = window.matchMedia("(max-width: 649px)");
  const downEv = () => (small.matches ? "touchstart" : "mousedown");
  const moveEv = () => (small.matches ? "touchmove" : "mousemove");
  const upEv = () => (small.matches ? "touchend" : "mouseup");

  function bind() {
    stage.addEventListener(downEv(), onDown, { passive: false });
    stage.addEventListener(moveEv(), onMove, { passive: false });
    window.addEventListener(upEv(), onUp);
  }
  function unbind() {
    stage.removeEventListener("mousedown", onDown);
    stage.removeEventListener("touchstart", onDown);
    stage.removeEventListener("mousemove", onMove);
    stage.removeEventListener("touchmove", onMove);
    window.removeEventListener("mouseup", onUp);
    window.removeEventListener("touchend", onUp);
  }

  cv.addEventListener("mouseenter", () => {
    stick.hover = true;
  });
  cv.addEventListener("mouseleave", () => {
    stick.hover = false;
    stick.mx = -1;
  });
  cv.addEventListener("mousemove", (e) => {
    stick.mx = e.offsetX;
  });
  stage.addEventListener("wheel", onWheel, { passive: false });
  window.addEventListener("keydown", onKey);
  window.addEventListener("resize", onResize);
  bind();
  small.addEventListener("change", () => {
    unbind();
    bind();
    onResize();
  });

  for (let i = 0; i < 4; i++) {
    const a = new Audio(MT_FX);
    a.preload = "auto";
    stick.audios.push(a);
  }

  measure();
  x = 0;
  sx = 0;

  const loop = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    apply(dt);
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);

  return {
    destroy() {
      cancelAnimationFrame(raf);
      unbind();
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
    resize: onResize,
  };
}
