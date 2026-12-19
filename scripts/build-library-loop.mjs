// Adapt the vendor engine's rendering and lifecycle. Wheel and touch physics
// are compiled from the supplied source, including its deceleration and wrap.
import fs from 'node:fs';
import path from 'node:path';
import {build} from 'esbuild';

const dir = path.resolve('vendor/infinite-vertical-loop');
let source = fs.readFileSync(path.join(dir, 'engine.ts'), 'utf8');
function adapt(from, to) {
  if (!source.includes(from)) throw Error('Missing reference anchor: ' + from);
  source = source.replace(from, to);
}
function replaceSection(start, end, replacement = '') {
  const first = source.indexOf(start);
  const last = source.indexOf(end, first + start.length);
  if (first < 0 || last < 0) throw Error('Missing reference section: ' + start);
  source = source.slice(0, first) + replacement + source.slice(last);
}

adapt('  CADRE_MAX,\n', '');
adapt('  ORIGINAL_LINKS,\n', '');
adapt('const { container, content, cadre } = els;', 'const { container, content } = els;');
adapt('  cadre: HTMLElement;\n', '');
adapt('  items?: readonly LoopItem[];', `  items: readonly LoopItem[];
  initialIndex?: number;
  onActive?: (link: HTMLAnchorElement) => void;`);
adapt('  destroy: () => void;', `  destroy: () => void;
  select: (index: number) => void;`);
replaceSection('type CachedImage =', 'function escapeHTML');
replaceSection('function cadreMaxEdge()', 'export function createVerticalLoop');
adapt('els.items ?? ORIGINAL_LINKS', 'els.items');
replaceSection('  let isHovering = false;', '  let scrollSpeed');
replaceSection('  const hoverCleanups:', '  function updateDimensions()', `  const finite = originalLinks.length < 5;
  let copies = finite ? 1 : COPIES;
  let viewportHeight = 0;
  let geometry: {top: number; height: number}[] = [];
  let lastPaint = NaN;
  let visibleLinks = new Set<HTMLAnchorElement>();
  let destroyed = false;

  function measureRows() {
    let top = 0;
    geometry = links.map(link => {
      const height = parseFloat(link.ownerDocument?.defaultView?.getComputedStyle(link).height || '') || link.offsetHeight;
      const box = {top, height};
      top += height;
      return box;
    });
  }

`);
replaceSection('  function updateDimensions()', '  function generateContent()', `  function updateDimensions() {
    const previousHeight = viewportHeight;
    const previousCopy = singleCopyHeight;
    const selected = currentActiveLink ? links.indexOf(currentActiveLink) : -1;
    viewportHeight = container.getBoundingClientRect().height;
    lastPaint = NaN;
    requestPaint();
    measureRows();
    const count = originalLinks.length;
    const last = geometry[count - 1];
    if (!last) return;
    singleCopyHeight = last.top + last.height;
    if (!singleCopyHeight) return;
    const needed = Math.max(COPIES, Math.ceil(viewportHeight / singleCopyHeight) + 2);
    if (needed !== copies) {
      copies = needed;
      currentActiveLink = null;
      visibleLinks.clear();
      generateContent();
      measureRows();
    }
    // A breakpoint changes both the row height and the viewport. Keep the
    // selected record centered, even if regeneration replaced the active link.
    if (selected >= 0 && (previousHeight !== viewportHeight || previousCopy !== singleCopyHeight)) select(selected);
  }

  function select(index: number) {
    const count = originalLinks.length;
    const box = geometry[((index % count) + count) % count];
    if (!box) return;
    scrollSpeed = targetScrollSpeed = 0;
    currentPosition = box.top + box.height / 2 - viewportHeight / 2;
    requestPaint();
  }

`);
adapt('i < COPIES', 'i < copies');
adapt('        const subtitle = escapeHTML(link.subtitle);\n        const img = escapeHTML(link.img);', `        const suffix = /\\.[a-z0-9]{1,12}$/i.exec(link.text)?.[0] || '';
        const name = escapeHTML(suffix ? link.text.slice(0, -suffix.length) : link.text);
        const title = '<span class="vloop__basename">' + name + '</span><span class="vloop__extension">' + suffix + '</span>';`);
const oldRow = '        html += `<a href="${href}" target="_blank" rel="noopener noreferrer" data-img="${img}" data-set="${i}" data-index="${index}"><span class="vloop__title">${text}</span><span class="vloop__subtitle">${subtitle}</span></a>`;';
const newRow = '        html += `<a class="vloop__row" id="library-loop-item-${i * originalLinks.length + index}" href="${href}" aria-label="${text}" aria-hidden="true" aria-selected="false" role="option" tabindex="-1" draggable="false" data-set="${i}" data-index="${index}"><span class="vloop__title">${title}</span></a>`;';
adapt(oldRow, newRow);
adapt('    requestAnimationFrame(() => updateDimensions());\n', '');
replaceSection('  function activateCenterLink()', '  let isDragging = false;', `  function activateCenterLink() {
    if (lastPaint === currentPosition || !viewportHeight) return;
    lastPaint = currentPosition;
    const centerY = currentPosition + viewportHeight / 2;
    const bottom = currentPosition + viewportHeight;
    const visible = new Set<HTMLAnchorElement>();
    const closestCopy = new Map<number, {link: HTMLAnchorElement; distance: number}>();
    const distances = new Map<HTMLAnchorElement, number>();
    let closestLink: HTMLAnchorElement | null = null;
    let minDistance = Infinity;

    let lo = 0, hi = geometry.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (geometry[mid].top + geometry[mid].height < currentPosition) lo = mid + 1;
      else hi = mid;
    }
    for (let i = lo; i < links.length; i++) {
      const box = geometry[i];
      if (box.top > bottom) break;
      const link = links[i];
      const distance = Math.abs(box.top + box.height / 2 - centerY);
      visible.add(link);
      distances.set(link, distance / box.height);
      const index = i % originalLinks.length;
      if (distance < (closestCopy.get(index)?.distance ?? Infinity)) closestCopy.set(index, {link, distance});
      if (distance < minDistance) {
        minDistance = distance;
        closestLink = link;
      }
    }

    for (const link of visibleLinks) {
      if (!visible.has(link)) {
        link.style.opacity = '0';
        link.setAttribute('aria-hidden', 'true');
      }
    }
    const available = new Set(Array.from(closestCopy.values(), copy => copy.link));
    for (const [link, distance] of distances) {
      const selected = link === closestLink;
      link.style.opacity = !available.has(link) ? '0' : selected ? '1' : String(Math.exp(-.50 * distance * distance));
      link.style.filter = selected ? 'none' : 'blur(' + Math.min(4.5, .95 * distance ** 1.45) + 'px)';
      // Very faint outer rows and duplicate copies are not actionable.
      const hidden = String(!available.has(link) || distance > 2.5);
      if (link.getAttribute('aria-hidden') !== hidden) link.setAttribute('aria-hidden', hidden);
    }
    visibleLinks = visible;
    if (closestLink && closestLink !== currentActiveLink) {
      currentActiveLink?.classList.remove('active-auto', 'active-touch');
      currentActiveLink?.setAttribute('aria-selected', 'false');
      currentActiveLink = closestLink;
      closestLink.classList.add(isMobile ? 'active-touch' : 'active-auto');
      closestLink.setAttribute('aria-selected', 'true');
      els.onActive?.(closestLink);
    }
  }

`);
// Leave browser zoom, horizontal travel and system edge gestures to the browser.
adapt('    e.preventDefault();\n', `    if (e.ctrlKey || e.metaKey || e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    e.preventDefault();
    requestPaint();
`);
adapt('    isDragging = true;\n    lastY = e.touches[0].clientY;', `    const touch = e.touches[0];
    if (!touch || e.touches.length !== 1 || touch.clientX < 24 || touch.clientX > window.innerWidth - 24) return;
    isDragging = true;
    lastY = e.touches[0].clientY;`);
adapt('    if (!isDragging) return;\n    const currentY', '    if (!isDragging || e.touches.length !== 1) return;\n    const currentY');
adapt('    currentPosition += deltaY;', '    currentPosition += deltaY;\n    requestPaint();');
// Keep every step of the original velocity and wrapping rules. Once motion
// stops changing position, wait for input, programmatic selection or resize.
adapt('  function startAnimation() {\n    const animate = () => {', `  function requestPaint() {
    if (!destroyed && rafId == null) rafId = requestAnimationFrame(animate);
  }
  function animate() {
      rafId = null;
      if (destroyed) return;
      const previous = currentPosition;`);
adapt('      rafId = requestAnimationFrame(animate);\n    };\n    animate();', `      if (targetScrollSpeed || (scrollSpeed && currentPosition !== previous)) requestPaint();
      else scrollSpeed = 0;`);
adapt('      if (!isHovering) {\n        activateCenterLink();\n      }', '      activateCenterLink();');
// Short results keep real rows only. There is no momentum, modulo selection or
// dead wheel/touch region around a single remaining hit.
adapt('  generateContent();\n  preloadImportantImages();', `  generateContent();
  if (finite) {
    let selected = -1, lastStep = -Infinity, delta = 0;
    function choose(index: number) {
      const next = Math.min(links.length - 1, Math.max(0, index));
      if (!links[next] || next === selected) return;
      selected = next;
      links.forEach((link, i) => {
        const active = selected === i;
        link.setAttribute('aria-selected', String(active));
        link.setAttribute('aria-hidden', 'false');
        link.style.opacity = active ? '1' : '.56';
        if (active) link.classList.add(isMobile ? 'active-touch' : 'active-auto');
        else link.classList.remove('active-touch', 'active-auto');
      });
      content.style.transform = 'translate3d(0, calc(var(--loop-center, 50%) - ' + (selected + .5) + ' * var(--loop-row-height)), 0)';
      els.onActive?.(links[selected]);
    }
    function step(e: WheelEvent) {
      if (!e.deltaY || e.ctrlKey || e.metaKey || e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      e.preventDefault();
      const now = Date.now();
      if (now - lastStep < 150) return;
      if (Math.sign(delta) !== Math.sign(e.deltaY)) delta = 0;
      delta += e.deltaY * (e.deltaMode ? 24 : 1);
      if (Math.abs(delta) < 24) return;
      choose(selected + Math.sign(delta));
      delta = 0;
      lastStep = now;
    }
    choose(els.initialIndex ?? 0);
    if (links.length > 1) container.addEventListener('wheel', step, {passive: false});
    return {
      select: choose,
      destroy: () => {
        container.removeEventListener('wheel', step);
        content.innerHTML = '';
        content.style.transform = '';
      }
    };
  }
  preloadImportantImages();`);
adapt('  preloadImportantImages();\n  setupHoverEffects();', '  updateDimensions();\n  if (els.initialIndex !== undefined) select(els.initialIndex);');
adapt('  window.addEventListener("resize", onWindowResize);','  resizeObserver.observe(container);\n  window.addEventListener("resize", updateDimensions);');
replaceSection('  if (originalLinks.length > 0) {', '  startAnimation();');
adapt('  startAnimation();', '  if (rafId != null) cancelAnimationFrame(rafId);\n  animate();');
adapt('    destroy() {', '    destroy() {\n      destroyed = true;');
adapt('  return {\n    destroy()', '  return {\n    select,\n    destroy()');
adapt('      window.removeEventListener("resize", onWindowResize);','      window.removeEventListener("resize", updateDimensions);');
replaceSection('      hoverCleanups.forEach', '    },\n  };', '      content.innerHTML = "";\n');

await build({
  stdin: {contents: source, resolveDir: dir, sourcefile: 'engine.ts', loader: 'ts'},
  outfile: 'public/js/library-loop-engine.js', bundle: true, format: 'esm',
  target: 'safari15', legalComments: 'none',
  banner: {js: '// Generated by scripts/build-library-loop.mjs from the supplied createVerticalLoop.'}
});
