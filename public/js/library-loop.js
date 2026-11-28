import {createVerticalLoop} from './library-loop-engine.js';
import {libraryLoopItems, libraryLoopEligible} from './library-loop-view.js';

// Remember the centered result by its real route when a reader goes back.
const positions = new Map();

export function mountLibraryLoop(root, data, query) {
  const host = root.querySelector('.library-loop');
  if (!host) return () => {};
  root.classList.add('has-library-loop');
  if (!libraryLoopEligible(data, query)) return () => root.classList.remove('has-library-loop');

  const doc = root.ownerDocument;
  const list = host.querySelector('.vloop__scrolling-container');
  const content = host.querySelector('.vloop__scrolling-content');
  const preview = host.querySelector('.vloop__cadre');
  const theme = doc.defaultView.getComputedStyle(root);
  const token = name => theme.getPropertyValue(name).trim();
  const palette = {
    ground: token('--business-ground'), surface: `rgb(${token('--business-inner-rgb')})`,
    ink: token('--business-accent'), edge: `rgb(${token('--business-rgb')})`
  };
  const items = libraryLoopItems(data, query, undefined, palette);
  const key = JSON.stringify([doc.documentElement.dataset.projectSource, query.get('type'), query.get('project'), query.get('q')]);
  const index = Math.max(0, items.findIndex(item => item.link === positions.get(key)));
  let request = 0;

  function showPreview(item) {
    const pending = ++request;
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

  const loop = createVerticalLoop({container: list, content, items, initialIndex: index, onActive: showPreview});
  return () => {
    request++;
    const location = items[loop.index()].link;
    positions.delete(key);
    positions.set(key, location);
    if (positions.size > 12) positions.delete(positions.keys().next().value);
    loop.destroy();
    root.classList.remove('has-library-loop');
  };
}
