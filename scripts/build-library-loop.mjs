// Compile the supplied engine, with explicit DOM-host/lifecycle adaptations.
// vendor/infinite-vertical-loop is the unchanged reference. Motion equations,
// PHYSICS and CADRE_MAX are never rewritten. COPIES remains the minimum;
// short lists repeat enough times to cover the viewport at every wrap position.
import fs from 'node:fs';
import path from 'node:path';
import {build} from 'esbuild';
const dir=path.resolve('vendor/infinite-vertical-loop');
let source=fs.readFileSync(path.join(dir,'engine.ts'),'utf8');
function adapt(from,to){if(!source.includes(from))throw Error('Missing reference anchor: '+from);source=source.replace(from,to);}
adapt('els.items ?? ORIGINAL_LINKS','els.items ?? []');
adapt('  items?: readonly LoopItem[];',`  items?: readonly LoopItem[];
  initialPosition?: number;
  onActive?: (link: HTMLAnchorElement) => void;`);
adapt('  destroy: () => void;',`  destroy: () => void;
  position: () => number;
  select: (index: number) => void;`);
adapt('  let currentPosition = 0;',`  let currentPosition = els.initialPosition || 0;
  let copies = COPIES;
  let destroyed = false;
  let imageRequest = 0;
  let measureFrame = 0;
  const pendingImages = new Map<string, Promise<CachedImage>>();
  let geometry: {top: number; height: number}[] = [];
  let viewport = {top: 0, bottom: 0, height: 0};`);
// Read layout when dimensions change, not once per copy per animation frame.
adapt('  function updateDimensions() {',`  function updateDimensions() {
    const rect = container.getBoundingClientRect();
    viewport = {top: rect.top, bottom: rect.bottom, height: rect.height};
    measureGeometry();`);
// Hover scales each anchor. Measure its untransformed CSS box (including
// fractional pixels), so hover/curtain transforms cannot change the loop period.
adapt('  function updateDimensions() {', `  function measureGeometry() {
    let top = 0;
    geometry = links.map(link => {
      const style = link.ownerDocument?.defaultView?.getComputedStyle(link);
      const height = parseFloat(style?.height || '') || link.offsetHeight;
      const box = {top, height};
      top += height;
      return box;
    });
  }
  function updateDimensions() {`);
adapt('      const top1 = firstSetFirstLink.getBoundingClientRect().top;','      const top1 = geometry[0].top;');
adapt('      const top2 = secondSetFirstLink.getBoundingClientRect().top;','      const top2 = geometry[count].top;');
// Only the number of repeated sets changes for short lists; the motion period
// stays one original set, so wrapping preserves the supplied movement equations.
adapt('content.scrollHeight / COPIES', 'content.scrollHeight / copies');
adapt('for (let i = 0; i < COPIES; i++)', 'for (let i = 0; i < copies; i++)');
adapt('      singleCopyHeight = content.scrollHeight / copies;\n    }\n  }',`      singleCopyHeight = content.scrollHeight / copies;
    }
    if (count && singleCopyHeight > 0) {
      const needed = Math.max(COPIES, Math.ceil(viewport.height / singleCopyHeight) + 2);
      if (needed !== copies) {
        copies = needed;
        currentActiveLink = null;
        generateContent();
        measureGeometry();
      }
    }
  }`);
adapt('  generateContent();\n  preloadImportantImages();', '  generateContent();\n  updateDimensions();\n  preloadImportantImages();');
adapt('        const text = escapeHTML(link.text);',`        const text = escapeHTML(link.text);
        const split = /^(.*?)(\\.[a-zA-Z0-9]{1,12})$/.exec(link.text);
        const title = '<span class="vloop__basename">' + escapeHTML(split ? split[1] : link.text) + '</span>' + (split ? '<span class="vloop__extension">' + escapeHTML(split[2]) + '</span>' : '');`);
adapt('<span class="vloop__title">' + '${text}</span>', '<span class="vloop__title">' + '${title}</span>');
adapt('        const subtitle = escapeHTML(link.subtitle);', '');
adapt('<span class="vloop__subtitle">' + '${subtitle}</span>', '');
adapt('<a href="' + '${href}" target=', '<a id="library-loop-item-' + '${i * originalLinks.length + index}" title="${text}" aria-label="${text}" aria-selected="false" href="${href}" target=');
adapt('    return new Promise((resolve, reject) => {',`    const pending = pendingImages.get(url);
    if (pending) return pending;
    const promise = new Promise<CachedImage>((resolve, reject) => {`);
adapt('      img.src = url;\n    });',`      img.src = url;
    });
    pendingImages.set(url, promise);
    void promise.then(() => pendingImages.delete(url), () => pendingImages.delete(url));
    return promise;`);
adapt('      void preloadImage(link.img);','      void preloadImage(link.img).catch(() => {});');
adapt('    cadre.classList.add("loading");',`    const request = ++imageRequest;
    cadre.classList.add("loading");`);
adapt('      cadre.style.backgroundImage = `url(\'${entry.url}\')`;',`      if (destroyed || request !== imageRequest) return;
      cadre.style.backgroundImage = 'url(' + JSON.stringify(entry.url) + ')';`);
adapt('    } catch {\n      cadre.style.backgroundImage',`    } catch {
      if (destroyed || request !== imageRequest) return;
      cadre.style.backgroundImage`);
adapt('      cadre.classList.remove("loading");','      if (!destroyed && request === imageRequest) cadre.classList.remove("loading");');
adapt('target="_blank" rel="noopener noreferrer"','tabindex="-1" role="option"');
adapt('    requestAnimationFrame(() => updateDimensions());','    cancelAnimationFrame(measureFrame);\n    measureFrame = requestAnimationFrame(() => { if (!destroyed) updateDimensions(); });');
adapt('    const centerY = window.innerHeight / 2;','    const centerY = viewport.top + viewport.height / 2;');
adapt('      const rect = link.getBoundingClientRect();\n      if (rect.bottom >= 0 && rect.top <= window.innerHeight) {',`      const box = geometry[i];
      if (!box) continue;
      const top = viewport.top + box.top - currentPosition;
      const rect = {top, bottom: top + box.height, height: box.height};
      if (rect.bottom >= viewport.top && rect.top <= viewport.bottom) {`);
adapt('      currentActiveLink = closestLink;',`      currentActiveLink = closestLink;
      els.onActive?.(closestLink);`);
// Keep the supplied hover behavior, also when a resize regenerates the copies.
adapt('    content.innerHTML = html;', '    hoverCleanups.forEach(fn => fn());\n    hoverCleanups.length = 0;\n    content.innerHTML = html;');
adapt('    links = Array.from(content.querySelectorAll("a"));', '    links = Array.from(content.querySelectorAll("a"));\n    setupHoverEffects();');
adapt('  preloadImportantImages();\n  setupHoverEffects();', '  preloadImportantImages();');
adapt('  resizeObserver.observe(content);','  resizeObserver.observe(content);\n  resizeObserver.observe(container);');
adapt('  return {\n    destroy() {',`  return {
    position: () => currentPosition,
    select(index: number) {
      if (!geometry.length) updateDimensions();
      const count = originalLinks.length;
      const target = ((index % count) + count) % count;
      const box = geometry[target];
      if (!box) return;
      isHovering = false;
      scrollSpeed = targetScrollSpeed = 0;
      currentPosition = box.top + box.height / 2 - viewport.height / 2;
    },
    destroy() {
      destroyed = true;
      imageRequest++;
      cancelAnimationFrame(measureFrame);`);
await build({stdin:{contents:source,resolveDir:dir,sourcefile:'engine.ts',loader:'ts'},outfile:'public/js/library-loop-engine.js',bundle:true,format:'esm',target:'safari15',legalComments:'none',banner:{js:'// Generated by scripts/build-library-loop.mjs from the supplied createVerticalLoop.'}});
