const modulo = (value, period) => ((value % period) + period) % period;
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
let lastCategory = '';

export function mountCategoryLoop(stage, openCategory) {
  if (!stage) return () => {};
  const list = stage.querySelector('.category-loop-list');
  const originals = Array.from(list.children);
  const pictures = Array.from(stage.querySelectorAll('.category-loop-art img'));
  const count = originals.length;
  if (!count) return () => {};

  const win = stage.ownerDocument.defaultView;
  const quiet = () => win.matchMedia('(prefers-reduced-motion: reduce)').matches ||
    stage.ownerDocument.documentElement.dataset.reducedMotion === 'true';
  let position = Math.max(0, originals.findIndex(row => row.dataset.category === lastCategory));
  let target = position, step = 1, rows = [], current = null;
  let frame = 0, lastFrame = 0, wheelTimer = 0, wheelTravel = 0;
  let drag = null, suppressClick = false;
  const controller = new AbortController();
  const listen = (type, handler, options) =>
    list.addEventListener(type, handler, {...options, signal: controller.signal});

  function paint() {
    const period = rows.length;
    const activeSlot = modulo(Math.round(position), period);
    rows.forEach((row, slot) => {
      // Wrap only after the row has left the clipped viewport.
      const distance = modulo(slot - position + period / 2, period) - period / 2;
      const depth = Math.abs(distance);
      row.style.transform = `translateY(${(distance - .5) * step}px)`;
      row.style.opacity = String(Math.max(.05, Math.exp(-.78 * depth * depth)));
      row.style.filter = depth < .01 ? 'none' : `blur(${Math.min(4, .92 * depth ** 1.6)}px)`;
      // Expose one option per category, even when visual copies fill the list.
      const index = slot % count;
      const closestCopy = modulo(index + count * Math.round((position - index) / count), period);
      row.setAttribute('aria-hidden', String(slot !== closestCopy));
    });
    const next = rows[activeSlot];
    if (next === current) return;
    current?.setAttribute('aria-selected', 'false');
    current = next;
    current.setAttribute('aria-selected', 'true');
    list.setAttribute('aria-activedescendant', current.id);
    pictures.forEach((img, index) => img.classList.toggle('is-current', index === activeSlot % count));
    lastCategory = current.dataset.category;
  }

  function measure() {
    step = originals[0].getBoundingClientRect().height;
    if (!step) return;
    const copies = Math.max(1, Math.ceil((list.clientHeight / step + 3) / count));
    const total = copies * count;
    if (rows.length !== total) {
      rows = Array.from({length: total}, (_, slot) => {
        const row = slot < count ? originals[slot] : originals[slot % count].cloneNode(true);
        row.id = 'library-category-slot-' + slot;
        row.tabIndex = -1;
        row.setAttribute('role', 'option');
        row.setAttribute('aria-selected', 'false');
        return row;
      });
      list.replaceChildren(...rows);
      current = null;
    }
    paint();
  }

  function tick(time) {
    const dt = lastFrame ? Math.min(time - lastFrame, 50) : 16;
    lastFrame = time;
    const remaining = target - position;
    if (quiet() || Math.abs(remaining) < .001) {
      position = target;
      frame = lastFrame = 0;
    } else {
      position += remaining * (1 - Math.exp(-dt / (wheelTimer ? 30 : 67)));
      frame = win.requestAnimationFrame(tick);
    }
    paint();
  }
  function animate(to) {
    target = to;
    if (!frame) frame = win.requestAnimationFrame(tick);
  }
  function interrupt() {
    win.clearTimeout(wheelTimer);
    win.cancelAnimationFrame(frame);
    wheelTimer = frame = lastFrame = 0;
    wheelTravel = 0;
    target = position;
  }
  function wheel(event) {
    if (event.ctrlKey || event.metaKey || event.shiftKey || !event.deltaY ||
        Math.abs(event.deltaX) > Math.abs(event.deltaY) || drag || !event.cancelable) return;
    event.preventDefault();
    if (!wheelTimer || Math.sign(event.deltaY) !== Math.sign(wheelTravel)) {
      wheelTravel = 0;
      target = position;
    }
    // The OS already supplies trackpad momentum. Compress its tail instead of
    // adding a second fling. One wheel burst asymptotically approaches two rows.
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? list.clientHeight : 1;
    const input = Math.min(Math.abs(event.deltaY * unit) / step, .8);
    const delta = Math.sign(event.deltaY) * (2 - Math.abs(wheelTravel)) * -Math.expm1(-input / 2);
    wheelTravel += delta;
    win.clearTimeout(wheelTimer);
    wheelTimer = win.setTimeout(() => {
      wheelTimer = 0;
      wheelTravel = 0;
      animate(Math.round(target));
    }, 115);
    animate(target + delta);
  }

  function down(event) {
    suppressClick = false;
    if (!event.isPrimary || event.button !== 0 || (event.pointerType === 'touch' &&
        (event.clientX < 24 || event.clientX > win.innerWidth - 24))) return;
    interrupt();
    drag = {id: event.pointerId, x: event.clientX, y: event.clientY, origin: position,
      lastY: event.clientY, time: event.timeStamp, speed: 0, moving: false};
  }
  function move(event) {
    if (!drag || event.pointerId !== drag.id) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (!drag.moving) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 7) return;
      suppressClick = true;
      if (Math.abs(dx) > Math.abs(dy)) { drag = null; animate(Math.round(position)); return; }
      drag.moving = true;
      list.setPointerCapture(event.pointerId);
    }
    const dt = Math.max(1, event.timeStamp - drag.time);
    const speed = (drag.lastY - event.clientY) / (step * dt);
    drag.speed += (speed - drag.speed) * (1 - Math.exp(-dt / 32));
    drag.lastY = event.clientY;
    drag.time = event.timeStamp;
    position = target = drag.origin - dy / step;
    paint();
  }
  function release(event, cancelled = false) {
    if (!drag || drag.id !== event.pointerId) return;
    const recent = event.timeStamp - drag.time < 75;
    const coast = !cancelled && recent && drag.moving && !quiet() ? clamp(drag.speed * 55, -.42, .42) : 0;
    drag = null;
    if (list.hasPointerCapture(event.pointerId)) list.releasePointerCapture(event.pointerId);
    animate(Math.round(position + coast));
  }
  listen('wheel', wheel, {passive: false});
  listen('pointerdown', down);
  listen('pointermove', move);
  listen('pointerup', event => release(event));
  listen('pointercancel', event => release(event, true));
  listen('lostpointercapture', event => release(event, true));
  listen('pointerleave', event => {
    if (drag && !drag.moving && event.pointerType === 'mouse') release(event, true);
  });
  listen('dragstart', event => event.preventDefault());
  listen('click', event => {
    if (suppressClick && event.detail !== 0) {
      event.preventDefault();
      event.stopPropagation();
      suppressClick = false;
    } else {
      const row = event.target.closest('[data-category]');
      if (row) {
        lastCategory = row.dataset.category;
        openCategory(row.dataset.categoryUrl);
      }
    }
  }, {capture: true});
  listen('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || !current) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      current.click();
      return;
    }
    const nearest = Math.round(target);
    const index = modulo(nearest, count);
    const offsets = {ArrowUp: -1, ArrowDown: 1, Home: -index, End: count - 1 - index};
    if (!Object.hasOwn(offsets, event.key)) return;
    event.preventDefault();
    interrupt();
    animate(nearest + offsets[event.key]);
  });
  measure();
  const resize = new ResizeObserver(measure);
  resize.observe(list);
  return () => {
    interrupt();
    controller.abort();
    resize.disconnect();
  };
}
