import {MT_PHYSICS as physics, damp} from './activity-timeline-physics.js';
export {MT_PHYSICS, scrambleTo} from './activity-timeline-physics.js';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const inset = 10;

export function createTimelineCarousel(root, {count, initialIndex = 0, quiet = false, onSelect}) {
  const rail = root.querySelector('.timeline-carousel');
  const ruler = root.querySelector('.timeline-sticks');
  const canvas = ruler.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const readout = ruler.querySelector('time');
  const thumb = ruler.querySelector('.timeline-thumb');
  const last = count - 1;
  const centeredRuler = matchMedia('(min-width: 1024px)');
  const listeners = new AbortController();
  let width = 0, height = 0, span = 0, scaleWidth = 0, limit = 0, ink, cursorInk;
  let progress = last ? clamp(initialIndex / last, 0, 1) : 0.5;
  let selected = -1, paintFrame = 0, motionFrame = 0, destination = null;
  let drag = null, dragged = false;

  function scaleStart(position) {
    return centeredRuler.matches ? position * scaleWidth - span / 2 : position * (scaleWidth - span);
  }

  function paint() {
    const cursorProgress = centeredRuler.matches ? 0.5 : progress;
    const cursor = inset + cursorProgress * span;
    thumb.style.left = cursor + 'px';
    readout.style.left = (cursorProgress * 100) + '%';
    readout.style.transform = 'translateX(' + (-cursorProgress * 100) + '%)';
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);
    ctx.strokeStyle = ink;
    if (last) {
      // Marks belong to events in the same order as the cards. Draw only the
      // visible part of the scale as it passes through the viewport.
      const divisions = physics.stickImagesPerBeat;
      const step = scaleWidth / (last * divisions);
      const start = scaleStart(progress);
      const first = Math.ceil(start / step), end = Math.floor((start + span) / step);
      for (const major of [false, true]) {
        ctx.beginPath();
        for (let tick = first; tick <= end; tick++) {
          const eventTick = tick >= 0 && tick <= last * divisions && tick % divisions === 0;
          if (eventTick !== major) continue;
          const x = Math.round(inset + tick * step - start) + 0.5;
          ctx.moveTo(x, height - 1);
          ctx.lineTo(x, height - 1 - (major ? physics.stickMjh : physics.stickMh));
        }
        ctx.globalAlpha = major ? 0.52 : physics.stickAlpha;
        ctx.lineWidth = physics.stickLw;
        ctx.stroke();
      }
    }
    ctx.beginPath();
    ctx.strokeStyle = cursorInk;
    ctx.globalAlpha = 1;
    ctx.lineWidth = 1.5;
    const x = Math.round(cursor) + 0.5;
    ctx.moveTo(x, height - 1);
    ctx.lineTo(x, 3);
    ctx.stroke();
  }

  function sync(force = false) {
    const next = limit ? clamp(rail.scrollLeft / limit, 0, 1) : 0.5;
    if (!force && next === progress) return;
    progress = next;
    const index = Math.round(progress * last);
    if (index !== selected) {
      selected = index;
      ruler.setAttribute('aria-valuenow', String(index + 1));
      onSelect(index);
    }
    paint();
  }

  function schedule() {
    if (!paintFrame) paintFrame = requestAnimationFrame(() => { paintFrame = 0; sync(); });
  }

  function measure() {
    const viewport = rail.clientWidth;
    if (!viewport) return;
    if (viewport !== width) rail.style.setProperty('--timeline-view', viewport + 'px');
    const nextLimit = Math.max(0, rail.scrollWidth - viewport);
    if (nextLimit !== limit) {
      limit = nextLimit;
      stopMotion();
      rail.scrollLeft = progress * limit;
    }
    width = viewport;
    height = canvas.clientHeight;
    span = Math.max(1, width - 2 * inset);
    scaleWidth = Math.max(span, last * physics.stickImagesPerBeat * (physics.stickGap + physics.stickLw));
    const ratio = Math.min(2, devicePixelRatio || 1);
    const w = Math.round(width * ratio), h = Math.round(height * ratio);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      ctx?.setTransform(ratio, 0, 0, ratio, 0, 0);
    }
    ink = getComputedStyle(root).color;
    cursorInk = getComputedStyle(readout).color;
    sync(true);
  }

  function stopMotion() {
    cancelAnimationFrame(motionFrame);
    motionFrame = 0;
    destination = null;
  }

  function animateTo(offset) {
    destination = clamp(offset, 0, limit);
    if (motionFrame) return;
    let previous = performance.now(), position = rail.scrollLeft;
    function step(now) {
      position = quiet ? destination : damp(position, destination, physics.lerp, Math.min(0.05, (now - previous) / 1000));
      previous = now;
      if (Math.abs(position - destination) < 0.5) {
        rail.scrollLeft = destination;
        stopMotion();
        sync();
        return;
      }
      rail.scrollLeft = position;
      sync();
      motionFrame = requestAnimationFrame(step);
    }
    motionFrame = requestAnimationFrame(step);
  }

  function select(index) {
    if (last) animateTo(clamp(index, 0, last) * limit / last);
  }

  function wheel(event) {
    if (event.ctrlKey || !limit || drag) return;
    if (event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY) || matchMedia('(pointer:coarse)').matches) {
      stopMotion(); // The browser handles horizontal momentum, two-axis touch and zoom.
      return;
    }
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? width : 1;
    const delta = event.deltaY * unit;
    const current = rail.scrollLeft;
    const pending = destination ?? current;
    const base = (pending - current) * delta < 0 ? current : pending;
    const next = clamp(base + delta, 0, limit);
    if (next === base) {
      if (Math.abs(current - next) > 1) event.preventDefault();
      return;
    }
    event.preventDefault();
    animateTo(next);
  }

  function key(event) {
    const base = limit ? Math.round((destination ?? rail.scrollLeft) / limit * last) : 0;
    const target = {ArrowLeft:base-1, ArrowRight:base+1, Home:0, End:last, PageUp:base-5, PageDown:base+5}[event.key];
    if (target === undefined || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    select(target);
  }

  function down(event) {
    if (!event.isPrimary || event.button !== 0) return;
    stopMotion();
    dragged = false;
    const onThumb = event.target === thumb;
    if (!limit || (!onThumb && event.pointerType !== 'mouse')) return;
    drag = {id:event.pointerId, x:event.clientX, y:event.clientY, offset:rail.scrollLeft, onThumb};
  }

  function move(event) {
    if (!drag || event.pointerId !== drag.id) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (!dragged) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 5) return;
      if (Math.abs(dy) > Math.abs(dx)) { drag = null; return; }
      dragged = true;
      rail.setPointerCapture(event.pointerId);
      root.classList.add('is-grabbing');
    }
    // A thumb follows the full date range. Everywhere else, grab the content
    // at its current position, including the first few pixels of a drag.
    const gain = drag.onThumb ? limit / span : -physics.dragGainDesktop;
    rail.scrollLeft = clamp(drag.offset + dx * gain, 0, limit);
    schedule();
  }

  function finish(event) {
    if (!drag || event.pointerId !== drag.id) return;
    drag = null;
    root.classList.remove('is-grabbing');
    if (rail.hasPointerCapture(event.pointerId)) rail.releasePointerCapture(event.pointerId);
    schedule();
  }

  function click(event) {
    if (dragged && event.detail) {
      dragged = false;
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    const card = event.target.closest('[data-select-node]');
    if (card) { select(Number(card.dataset.selectNode)); return; }
    if (!last || !ruler.contains(event.target) || event.target === thumb || !event.detail) return;
    const x = clamp(event.clientX - ruler.getBoundingClientRect().left - inset, 0, span);
    const start = scaleStart(rail.scrollLeft / limit);
    select(Math.round((start + x) / scaleWidth * last));
    ruler.focus({preventScroll:true});
  }

  const options = {signal:listeners.signal}, passive = {...options, passive:true};
  rail.addEventListener('scroll', schedule, passive);
  rail.addEventListener('wheel', wheel, {...options, passive:false});
  rail.addEventListener('pointerdown', down, passive);
  // Native panning cancels pointer events before the finger is lifted.
  const touchContact = event => root.toggleAttribute('data-audit-touching', event.targetTouches.length > 0);
  for (const type of ['touchstart','touchend','touchcancel']) rail.addEventListener(type, touchContact, passive);
  // Focusing an off-centre button on mousedown can scroll the rail before a drag.
  rail.addEventListener('mousedown', event => {
    if (event.button === 0) { event.preventDefault(); (event.target.closest('button,[role=slider]') || root).focus({preventScroll:true}); }
  }, options);
  window.addEventListener('pointermove', move, passive);
  window.addEventListener('pointerup', finish, passive);
  window.addEventListener('pointercancel', finish, passive);
  rail.addEventListener('click', click, {...options, capture:true});
  root.addEventListener('keydown', key, options);
  const observer = new ResizeObserver(measure);
  observer.observe(rail);
  observer.observe(canvas);
  root.classList.add('has-entered');
  measure();
  return {select, cardPosition:() => limit ? clamp(rail.scrollLeft / limit, 0, 1) * last : 0, destroy() {
    listeners.abort();
    observer.disconnect();
    cancelAnimationFrame(paintFrame);
    stopMotion();
  }};
}
