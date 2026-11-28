const wrap = (value, count) => ((value % count) + count) % count;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function createVerticalLoop({container, content, items, initialIndex = 0, onActive}) {
  const doc = container.ownerDocument;
  const win = doc.defaultView;
  const count = items.length;
  const motion = win.matchMedia('(prefers-reduced-motion: reduce)');
  const controller = new AbortController();
  const listen = (node, type, handler, options) =>
    node.addEventListener(type, handler, {...options, signal: controller.signal});
  const rows = [];
  let current = initialIndex;
  let target = current;
  let activeIndex = -1;
  let restoreIndex = null;
  let rowHeight = 0;
  let frame = 0, lastFrame = 0, idleTimer = 0;
  let wheelSign = 0, wheelTravel = 0;
  let drag = null, dragged = false;

  function makeRow(slot) {
    const link = doc.createElement('a');
    link.className = 'vloop__row';
    link.id = 'library-loop-row-' + slot;
    link.tabIndex = -1;
    link.draggable = false;
    link.setAttribute('role', 'option');
    const title = doc.createElement('span');
    title.className = 'vloop__title';
    const name = doc.createElement('span');
    name.className = 'vloop__basename';
    const extension = doc.createElement('span');
    extension.className = 'vloop__extension';
    title.append(name, extension);
    link.append(title);
    return {link, name, extension, index: -1};
  }

  function paint() {
    if (!rowHeight) return;
    const center = Math.round(current);
    const halfPool = Math.floor(rows.length / 2);
    const viewportRadius = container.clientHeight / (2 * rowHeight);
    for (let position = center - halfPool; position <= center + halfPool; position++) {
      const row = rows[wrap(position, rows.length)];
      const index = wrap(position, count);
      const {link, name, extension} = row;
      if (row.index !== index) {
        row.index = index;
        const item = items[index];
        const suffix = /\.[a-z\d]{1,12}$/i.exec(item.text);
        name.textContent = suffix ? item.text.slice(0, -suffix[0].length) : item.text;
        extension.textContent = suffix?.[0] ?? '';
        link.href = item.link;
        link.title = item.text;
        link.dataset.index = String(index);
        link.setAttribute('aria-label', item.text);
        link.setAttribute('aria-posinset', String(index + 1));
        link.setAttribute('aria-setsize', String(count));
      }
      const offset = position - current;
      const distance = Math.abs(offset);
      const selected = position === center;
      const closestCopy = index + count * Math.round((current - index) / count);
      link.style.transform = `translateY(${(offset - .5) * rowHeight}px)`;
      link.style.opacity = String(Math.exp(-.62 * distance * distance));
      link.style.filter = distance < .01 ? 'none' : `blur(${Math.min(4.5, .95 * distance ** 1.45)}px)`;
      link.setAttribute('aria-hidden', String(position !== closestCopy || distance >= viewportRadius));
      link.setAttribute('aria-selected', String(selected));
      if (selected) container.setAttribute('aria-activedescendant', link.id);
    }
    const index = wrap(center, count);
    if (index !== activeIndex) {
      activeIndex = index;
      onActive(items[index]);
    }
  }

  function measure() {
    if (!rows.length) {
      rows.push(makeRow(0));
      content.append(rows[0].link);
    }
    rowHeight = parseFloat(win.getComputedStyle(rows[0].link).height);
    if (!rowHeight) return;
    const radius = Math.ceil(container.clientHeight / (2 * rowHeight)) + 1;
    const size = radius * 2 + 1;
    while (rows.length > size) rows.pop().link.remove();
    while (rows.length < size) {
      const row = makeRow(rows.length);
      rows.push(row);
      content.append(row.link);
    }
    paint();
  }

  function draw(time) {
    const elapsed = lastFrame ? Math.min(time - lastFrame, 48) : 16;
    const remaining = target - current;
    if (Math.abs(remaining) < .002 || (!idleTimer && motion.matches)) {
      current = target;
      frame = lastFrame = 0;
    } else {
      current += remaining * (1 - Math.exp(-elapsed / (idleTimer ? 29 : 62)));
      lastFrame = time;
      frame = win.requestAnimationFrame(draw);
    }
    paint();
  }

  function moveTo(position) {
    target = position;
    if (!frame) frame = win.requestAnimationFrame(draw);
  }

  function stopMotion() {
    win.clearTimeout(idleTimer);
    win.cancelAnimationFrame(frame);
    idleTimer = frame = lastFrame = wheelTravel = wheelSign = 0;
    target = current;
  }

  function wheel(event) {
    if (drag || !event.cancelable || !event.deltaY || event.ctrlKey || event.metaKey ||
        event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY) || !rowHeight) return;
    event.preventDefault();
    const direction = Math.sign(event.deltaY);
    if (!idleTimer || direction !== wheelSign) {
      wheelTravel = 0;
      if (direction !== wheelSign) target = current;
    }
    wheelSign = direction;
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? container.clientHeight : 1;
    const input = Math.min(Math.abs(event.deltaY * unit) / rowHeight, .9);
    // A trackpad sends its own momentum. Bound the whole burst instead of adding a fling.
    const distance = (2 - wheelTravel) * -Math.expm1(-input / 2);
    wheelTravel += distance;
    win.clearTimeout(idleTimer);
    idleTimer = win.setTimeout(() => {
      idleTimer = wheelTravel = 0;
      moveTo(Math.round(target));
    }, 110);
    moveTo(target + direction * distance);
  }

  function pointerDown(event) {
    if (!event.isPrimary || event.button !== 0 || !rowHeight) return;
    dragged = false;
    if (event.pointerType === 'touch' &&
        (event.clientX < 24 || event.clientX > win.innerWidth - 24)) return;
    stopMotion();
    drag = {id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp,
      lastY: event.clientY, speed: 0, origin: current, moving: false};
  }

  function pointerMove(event) {
    if (!drag || event.pointerId !== drag.id) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.moving) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 7) return;
      dragged = true;
      if (Math.abs(dx) > Math.abs(dy)) {
        drag = null;
        moveTo(Math.round(current));
        return;
      }
      drag.moving = true;
      container.setPointerCapture(event.pointerId);
    }
    const elapsed = Math.max(1, event.timeStamp - drag.time);
    const velocity = (drag.lastY - event.clientY) / (rowHeight * elapsed);
    drag.speed += (velocity - drag.speed) * (1 - Math.exp(-elapsed / 32));
    drag.lastY = event.clientY;
    drag.time = event.timeStamp;
    const travel = -dy / rowHeight;
    const distance = Math.abs(travel);
    // One-to-one for normal drags, with resistance at the end of a large swipe.
    const softened = Math.min(distance, 1.6) + .95 * -Math.expm1(-Math.max(0, distance - 1.6) / .95);
    current = target = drag.origin + Math.sign(travel) * softened;
    paint();
  }

  function release(event, cancelled = false) {
    if (!drag || event.pointerId !== drag.id) return;
    const gliding = drag.moving && !cancelled && event.timeStamp - drag.time < 75 && !motion.matches;
    const coast = gliding ? clamp(drag.speed * 48, -.38, .38) : 0;
    drag = null;
    if (container.hasPointerCapture(event.pointerId)) container.releasePointerCapture(event.pointerId);
    moveTo(Math.round(current + coast));
  }

  listen(container, 'wheel', wheel, {passive: false});
  listen(container, 'pointerdown', pointerDown);
  listen(container, 'pointermove', pointerMove);
  listen(container, 'pointerup', release);
  listen(container, 'pointercancel', event => release(event, true));
  listen(container, 'lostpointercapture', event => release(event, true));
  listen(container, 'pointerleave', event => {
    if (drag && !drag.moving && event.pointerType === 'mouse') release(event, true);
  });
  listen(container, 'dragstart', event => event.preventDefault());
  // The app reads detail route clicks in capture phase on document.
  listen(win, 'click', event => {
    if (!container.contains(event.target)) return;
    if (dragged && event.detail !== 0) {
      event.preventDefault();
      event.stopImmediatePropagation();
      dragged = false;
      return;
    }
    const link = event.target.closest('.vloop__row');
    if (!link || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    restoreIndex = Number(link.dataset.index);
    container.focus({preventScroll: true});
  }, {capture: true});

  listen(container, 'keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || activeIndex < 0) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      doc.getElementById(container.getAttribute('aria-activedescendant'))?.click();
      return;
    }
    const center = Math.round(target);
    const index = wrap(center, count);
    const steps = {ArrowUp: -1, ArrowDown: 1, PageUp: -3, PageDown: 3, Home: -index, End: count - 1 - index};
    if (!Object.hasOwn(steps, event.key)) return;
    event.preventDefault();
    stopMotion();
    moveTo(center + steps[event.key]);
  });

  measure();
  const resize = new win.ResizeObserver(measure);
  resize.observe(container);
  return {
    index: () => restoreIndex ?? wrap(Math.round(current), count),
    destroy() {
      stopMotion();
      resize.disconnect();
      controller.abort();
      content.replaceChildren();
    }
  };
}
