// The accessible source text stays in place. Only aria-hidden glyphs move;
// their copies are CSS content, so textContent and delegated actions stay intact.
const mounts = new WeakMap();
const HOSTS = 'button,a[href],[role="button"],summary,.night-file-ledger-row';
const EXCLUDED = 'svg,math,img,canvas,video,audio,input,textarea,select,option,script,style,template,p,small,time,pre,code,[aria-hidden="true"],[hidden],[inert],[contenteditable]:not([contenteditable="false"]),[data-reference-text-motion="off"],.sr-only,.visually-hidden,.nav-icon,.nav-count,.badge,.status,.file-icon,[data-stream-current],.library-type-count,.agent-state,.agent-desc,.artifact-meta,.artifact-state';
const LABELS = [
  ['.reference-record-trigger', '.reference-record-caption>strong'],
  ['.night-project-row', '.night-project-name strong,.night-row-action'],
  ['.night-review-row', '.night-review-title strong,.night-row-action'],
  ['.night-file-ledger-row', '[data-label="文件名称"]'],
  ['.night-file-row', 'strong'],
  ['.night-event-trigger', 'strong,.night-event-toggle'],
  ['.night-library-portal', '.night-portal-copy>strong'],
  ['.artifact-button', '.artifact-name'],
  ['.agent', '.agent-name'],
  ['.library-atlas-entry', 'strong:not(.library-atlas-count strong)'],
];
const movingGlyph = glyph => /[\p{L}\p{N}]/u.test(glyph)
  && !/[\p{Extended_Pictographic}\uFE0F\u200D\u20E3]/u.test(glyph);

export function mountReferenceTextMotion(root = document) {
  mounts.get(root)?.();
  const doc = root.ownerDocument || root;
  const win = doc.defaultView;
  if (!win || !root.addEventListener) return () => {};
  const scope = root.nodeType === 9 ? doc.documentElement : root;
  const hadScopeClass = scope.classList.contains('reference-text-motion-root');
  scope.classList.add('reference-text-motion-root');
  const media = win.matchMedia?.('(prefers-reduced-motion: reduce)');
  const segmenter = win.Intl?.Segmenter ? new win.Intl.Segmenter(undefined, {granularity: 'grapheme'}) : null;
  const states = new Map();
  let dead = false, resizeFrame = 0;
  const quiet = () => Boolean(media?.matches || doc.documentElement.dataset.reducedMotion === 'true'
    || scope.closest?.('[data-reduced-motion="true"]'));
  const inside = node => node && (node === root || root.contains(node));
  const hostsOf = node => {
    const element = node?.nodeType === 1 ? node : node?.parentElement;
    const hosts = [];
    for (let host = element?.closest(HOSTS); inside(host); host = host.parentElement?.closest(HOSTS)) hosts.push(host);
    return hosts;
  };
  const disabled = host => host.matches(':disabled,[aria-disabled="true"]')
    || Boolean(host.closest('[inert],[hidden],[data-reference-text-motion="off"],[contenteditable]:not([contenteditable="false"])'));
  const keyboardFocused = host => Boolean(doc.activeElement && host.contains(doc.activeElement)
    && doc.activeElement.matches?.(':focus-visible'));

  function segments(text) {
    if (segmenter) return [...segmenter.segment(text)].map(({segment, index}) => ({glyph: segment, index}));
    // An older browser may leave a mixed emoji label static; never split a
    // joined emoji or regional flag into visually different symbols.
    if (/[\p{Extended_Pictographic}\p{Regional_Indicator}\u200D\uFE0F\u20E3]/u.test(text)) return [];
    const result = [];
    let offset = 0;
    for (const glyph of text) {
      if (/\p{M}/u.test(glyph) && result.length) result.at(-1).glyph += glyph;
      else result.push({glyph, index: offset});
      offset += glyph.length;
    }
    return result;
  }

  function textNodes(host) {
    const match = LABELS.find(([selector]) => host.matches(selector));
    const labels = match ? [...host.querySelectorAll(match[1])] : null;
    // These controls are large scenes or numeric dashboards, not text buttons.
    if (host.matches('.stat,.night-step,.workflow-scene,[data-copy-identifier]')) return [];
    const nodes = [];
    const walker = doc.createTreeWalker(host, win.NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (!node.data.trim() || node.data.trim().length > 80 || !/[\p{L}\p{N}]/u.test(node.data)) continue;
      if (labels && !labels.some(label => label.contains(node))) continue;
      if (node.parentElement.closest(HOSTS) !== host) continue;
      let excluded = false;
      for (let parent = node.parentElement; parent && parent !== host; parent = parent.parentElement) {
        if (parent.matches(EXCLUDED) || /(?:^|[-_\s])(icon|glyph|arrow)(?:$|[-_\s])/.test(parent.className || '')) {
          excluded = true;
          break;
        }
      }
      if (!excluded) nodes.push(node);
    }
    return nodes;
  }

  function unwrap(state) {
    for (const slot of state.slots) {
      if (!slot.wrapper.parentNode || !slot.wrapper.contains(slot.source)) continue;
      // Preserve an external characterData update instead of restoring stale copy.
      slot.original.data = slot.source.textContent;
      slot.wrapper.replaceWith(slot.original);
    }
    state.slots.length = 0;
    state.host.classList.remove('reference-text-motion-host');
    state.host.removeAttribute('data-reference-text-active');
  }

  function prepare(state) {
    const {host} = state;
    if (state.slots.length || disabled(host) || quiet()) return;
    const plans = [];
    for (const original of textNodes(host)) {
      const range = doc.createRange();
      range.selectNodeContents(original);
      const rects = [...range.getClientRects()].filter(rect => rect.width > .1 && rect.height > .1);
      // Do not turn naturally wrapping prose or titles into an unbreakable label.
      if (rects.length !== 1) continue;
      const bounds = range.getBoundingClientRect();
      const glyphs = segments(original.data).map(({glyph, index}) => {
        range.setStart(original, index);
        range.setEnd(original, index + glyph.length);
        const rect = range.getBoundingClientRect();
        return {glyph, left: rect.left - bounds.left, width: rect.width, moving: movingGlyph(glyph)};
      }).filter(glyph => glyph.width > .1);
      if (glyphs.some(glyph => glyph.moving)) plans.push({original, width: bounds.width, glyphs});
    }
    for (const {original, width, glyphs} of plans) {
      const wrapper = doc.createElement('noor-text-motion');
      const source = doc.createElement('noor-text-source');
      const visual = doc.createElement('noor-text-visual');
      wrapper.className = 'reference-text-motion-label';
      wrapper.style.width = `${width}px`;
      source.className = 'reference-text-motion-source';
      visual.className = 'reference-text-motion-visual';
      visual.setAttribute('aria-hidden', 'true');
      let order = 0;
      for (const {glyph, left, width: glyphWidth, moving} of glyphs) {
        const character = doc.createElement('noor-text-glyph');
        character.className = 'reference-text-motion-glyph';
        character.dataset.referenceGlyph = glyph;
        character.style.left = `${left}px`;
        character.style.width = `${glyphWidth}px`;
        if (moving) character.style.setProperty('--reference-text-delay', `${order++ * 20}ms`);
        else character.classList.add('reference-text-motion-symbol');
        visual.append(character);
      }
      original.replaceWith(wrapper);
      source.append(original);
      wrapper.append(source, visual);
      state.slots.push({wrapper, source, original, text: original.data});
    }
    if (state.slots.length) {
      host.classList.add('reference-text-motion-host');
      host.setAttribute('data-reference-text-active', 'false');
      // Establish the original position before applying the first hover target.
      void state.slots[0].wrapper.offsetHeight;
    }
  }

  function update(state) {
    const active = (state.hovered || state.focused) && !quiet() && !disabled(state.host);
    if (active) prepare(state);
    if (state.slots.length) state.host.setAttribute('data-reference-text-active', String(active));
  }

  function getState(host) {
    if (!states.has(host)) states.set(host, {host, hovered: false, focused: keyboardFocused(host), slots: []});
    return states.get(host);
  }

  function over(event) {
    if (event.pointerType === 'touch') return;
    for (const host of hostsOf(event.target)) {
      if (host.contains(event.relatedTarget) || disabled(host)) continue;
      const state = getState(host);
      state.hovered = true;
      update(state);
    }
  }
  function out(event) {
    for (const host of hostsOf(event.target)) {
      if (host.contains(event.relatedTarget)) continue;
      const state = states.get(host);
      if (state) { state.hovered = false; update(state); }
    }
  }
  function focusIn(event) {
    for (const host of hostsOf(event.target)) {
      if (disabled(host)) continue;
      const state = getState(host);
      state.focused = keyboardFocused(host);
      update(state);
    }
  }
  function focusOut(event) {
    for (const host of hostsOf(event.target)) {
      if (host.contains(event.relatedTarget)) continue;
      const state = states.get(host);
      if (state) { state.focused = false; update(state); }
    }
  }

  const mutations = win.MutationObserver ? new win.MutationObserver(() => {
    for (const [host, state] of states) {
      if (!inside(host)) { unwrap(state); states.delete(host); continue; }
      if (state.slots.some(slot => !host.contains(slot.wrapper) || !slot.source.contains(slot.original)
        || slot.source.textContent !== slot.text)) {
        unwrap(state);
        update(state);
      }
    }
  }) : null;
  mutations?.observe(root, {subtree: true, childList: true, characterData: true});
  function preferenceChanged() {
    for (const state of states.values()) {
      if (quiet()) unwrap(state);
      else update(state);
    }
  }
  const preferences = win.MutationObserver ? new win.MutationObserver(preferenceChanged) : null;
  preferences?.observe(doc.documentElement, {attributes: true, attributeFilter: ['data-reduced-motion']});
  if (scope !== doc.documentElement) preferences?.observe(scope, {attributes: true, attributeFilter: ['data-reduced-motion']});
  function resized() {
    if (resizeFrame || dead) return;
    resizeFrame = win.requestAnimationFrame(() => {
      resizeFrame = 0;
      for (const state of states.values()) { unwrap(state); update(state); }
    });
  }
  root.addEventListener('pointerover', over);
  root.addEventListener('pointerout', out);
  root.addEventListener('focusin', focusIn);
  root.addEventListener('focusout', focusOut);
  win.addEventListener('resize', resized, {passive: true});
  media?.addEventListener?.('change', preferenceChanged);
  doc.fonts?.ready.then(() => { if (!dead) resized(); });

  const dispose = () => {
    if (dead) return;
    dead = true;
    mutations?.disconnect();
    preferences?.disconnect();
    win.cancelAnimationFrame(resizeFrame);
    root.removeEventListener('pointerover', over);
    root.removeEventListener('pointerout', out);
    root.removeEventListener('focusin', focusIn);
    root.removeEventListener('focusout', focusOut);
    win.removeEventListener('resize', resized);
    media?.removeEventListener?.('change', preferenceChanged);
    for (const state of states.values()) unwrap(state);
    states.clear();
    if (!hadScopeClass) scope.classList.remove('reference-text-motion-root');
    if (mounts.get(root) === dispose) mounts.delete(root);
  };
  mounts.set(root, dispose);
  return dispose;
}
