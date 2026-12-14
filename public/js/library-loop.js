import {renderNightMarkdown} from './night-markdown.js';
import {createVerticalLoop} from './library-loop-engine.js';
import {libraryPage} from './library-index.js';
import {libraryLoopItems, libraryLoopEligible} from './library-loop-view.js';

// Remember the centered result by its real route when a reader goes back.
const positions = new Map();

function mountArchivePaper(preview, item) {
  const doc = preview.ownerDocument;
  const paper = doc.createElement('div');
  paper.className = 'archive-paper';
  paper.innerHTML = '<header><b>NOOR</b><small></small></header><div class="archive-paper-body" tabindex="0" role="region">' +
    renderNightMarkdown(item.paper, {archivePreview: true}) + '</div>';
  const badge = paper.querySelector('small');
  if (item.label) badge.textContent = item.label;
  else badge.remove();
  const body = paper.querySelector('.archive-paper-body');
  const article = body.firstElementChild;
  body.setAttribute('aria-label', item.text);
  if (!article.firstElementChild?.matches('h1')) {
    const title = doc.createElement('h1');
    title.textContent = item.title || item.text;
    article.prepend(title);
  }
  preview.replaceChildren(paper);
  const updateFade = () => body.toggleAttribute('data-more', body.scrollHeight - body.clientHeight - body.scrollTop > 1);
  const resize = new ResizeObserver(updateFade);
  resize.observe(body);
  resize.observe(article);
  body.addEventListener('scroll', updateFade, {passive: true});
  updateFade();
  return () => {
    resize.disconnect();
    body.removeEventListener('scroll', updateFade);
  };
}

export function mountLibraryLoop(root, data, query) {
  const host = root.querySelector('.library-loop');
  if (!host) return () => {};
  root.classList.add('has-library-loop');
  const tabs=host.querySelector('.archive-tabs');
  const selectedTab=tabs?.querySelector('[aria-pressed="true"]');
  if(selectedTab)tabs.scrollLeft+=selectedTab.getBoundingClientRect().right-tabs.getBoundingClientRect().right;
  const page = libraryPage(data,query);
  if (!libraryLoopEligible(data, query, page)) return () => root.classList.remove('has-library-loop');

  const doc = root.ownerDocument;
  const list = host.querySelector('.vloop__scrolling-container');
  const content = host.querySelector('.vloop__scrolling-content');
  const preview = host.querySelector('.vloop__cadre');
  const items = libraryLoopItems(data, query, page);
  const key = JSON.stringify([doc.documentElement.dataset.projectSource, query.get('type'), query.get('shelf'), query.get('category'), query.get('project'), query.get('q')]);
  const index = Math.max(0, items.findIndex(item => item.link === positions.get(key)));
  let request = 0;
  let active = null;
  let shown = null;
  let releasePaper;
  let opened = null;
  let pointerStart = null;
  let moved = false;

  function showPreview(item) {
    if (item === shown) return;
    shown = item;
    releasePaper?.();
    releasePaper = null;
    const pending = ++request;
    if(item.paper){
      releasePaper = mountArchivePaper(preview, item);
      preview.setAttribute('aria-label',item.text+' · 预览');
      preview.removeAttribute('aria-busy');
      return;
    }
    const image = doc.createElement('img');
    image.alt = '';
    image.decoding = 'async';
    image.draggable = false;
    preview.setAttribute('aria-label', item.text + ' · 预览');
    preview.setAttribute('aria-busy', 'true');
    image.onload = () => {
      if (pending !== request) return;
      preview.replaceChildren(image);
      preview.removeAttribute('aria-busy');
    };
    image.onerror = () => {
      if (pending !== request) return;
      preview.textContent = '暂无预览';
      preview.removeAttribute('aria-busy');
    };
    image.src = item.img;
  }

  const loop = createVerticalLoop({
    container: list, content, items, initialIndex: index,
    onActive(link) {
      active = link;
      list.setAttribute('aria-activedescendant', link.id);
      showPreview(items[Number(link.dataset.index)]);
    }
  });

  const controller = new AbortController();
  const options = {signal: controller.signal};
  list.addEventListener('keydown', event => {
    if (event.target !== list || !active || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      active.click();
      return;
    }
    const index = Number(active.dataset.index);
    const steps = {ArrowUp: -1, ArrowDown: 1, PageUp: -3, PageDown: 3, Home: -index, End: items.length - 1 - index};
    if (!Object.hasOwn(steps, event.key)) return;
    event.preventDefault();
    loop.select(index + steps[event.key]);
  }, options);

  list.addEventListener('pointerdown', event => {
    if (!event.isPrimary) return;
    moved = false;
    pointerStart = {id: event.pointerId, x: event.clientX, y: event.clientY};
  }, options);
  list.addEventListener('pointermove', event => {
    if (pointerStart?.id === event.pointerId &&
        Math.hypot(event.clientX - pointerStart.x, event.clientY - pointerStart.y) > 8) moved = true;
  }, options);
  for (const event of ['pointerup', 'pointercancel', 'pointerleave']) {
    list.addEventListener(event, () => { pointerStart = null; }, options);
  }
  list.addEventListener('dragstart', event => event.preventDefault(), options);
  // The detail router reads clicks on document during capture.
  doc.defaultView.addEventListener('click', event => {
    if (!list.contains(event.target)) return;
    if (moved && event.detail !== 0) {
      event.preventDefault();
      event.stopImmediatePropagation();
      moved = false;
      return;
    }
    const link = event.target.closest('.vloop__row');
    if (!link || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    opened = items[Number(link.dataset.index)];
    list.focus({preventScroll: true});
  }, {...options, capture: true});

  return () => {
    releasePaper?.();
    request++;
    controller.abort();
    const item = opened ?? items[Number(active?.dataset.index ?? index)];
    positions.delete(key);
    positions.set(key, item.link);
    if (positions.size > 12) positions.delete(positions.keys().next().value);
    loop.destroy();
    root.classList.remove('has-library-loop');
  };
}
