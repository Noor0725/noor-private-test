import {escapeHtml as e} from './markup.js';
import {resourceButton,resourceFormButton} from './library-resource-view.js';
import {renderNightMarkdown} from './night-markdown.js';
import {createVerticalLoop} from './library-loop-engine.js';
import {libraryPage} from './library-index.js';
import {libraryLoopItems, libraryLoopEligible} from './library-loop-view.js';

// Remember the centered result by its real route when a reader goes back.
const positions = new Map();

function previewActions(item) {
  const action=item.resource?
    resourceFormButton(item.resource,'outline-button')+
    resourceButton(item.resource,'copy-resource',item.resource.shelf==='prompt'?'复制提示词':'复制正文'):
    item.template?`<button type="button" data-action="copy-template" data-template="${e(item.template)}">复制模板</button>`:'';
  return `<div class="archive-paper-actions">
    <button type="button" class="archive-more" aria-label="向下翻阅" hidden>↓</button>
    ${action}<a class="archive-open" href="${e(item.link)}">查看详情 →</a></div>`;
}

function mountArchivePaper(preview, item) {
  const doc = preview.ownerDocument;
  const paper = doc.createElement('div');
  paper.className = 'archive-paper';
  paper.innerHTML = '<header><b>NOOR</b><small></small></header><div class="archive-paper-body" tabindex="0" role="region">' +
    renderNightMarkdown(item.paper, {archivePreview: true}) + '</div>' + previewActions(item);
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
  if ((item.resource || item.template) && article.firstElementChild.textContent === item.text) {
    paper.setAttribute('data-shared-title','');
  }
  preview.replaceChildren(paper);
  const more = paper.querySelector('.archive-more');
  more.addEventListener('click',()=>body.scrollBy({top:Math.max(64,body.clientHeight-44)}));
  const updateFade = () => {
    const remains=body.scrollHeight-body.clientHeight-body.scrollTop>1;
    body.toggleAttribute('data-more',remains);
    more.hidden=!remains;
  };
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
  if(selectedTab&&tabs.scrollWidth>tabs.clientWidth){
    const rect=selectedTab.getBoundingClientRect(),bounds=tabs.getBoundingClientRect();
    if(rect.right>bounds.right)tabs.scrollLeft+=rect.right-bounds.right;
    else if(rect.left<bounds.left)tabs.scrollLeft-=bounds.left-rect.left;
  }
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
  let highlighted = null;
  let releasePaper;
  let opened = null;
  const jump=host.querySelector('[data-jump]');
  const position=host.querySelector('[data-position]');
  const arrows=host.querySelectorAll('[data-shift]');
  let pointerStart = null;
  let moved = false;

  function showPreview(item, hoverRow) {
    const highlight=hoverRow&&hoverRow!==active?hoverRow:null;
    if(highlight!==highlighted){
      highlighted?.removeAttribute('data-preview');
      highlighted=highlight;
      highlighted?.setAttribute('data-preview','');
      list.toggleAttribute('data-peeking',!!highlighted);
    }
    if (item === shown) return;
    shown = item;
    if(position){
      const at=items.indexOf(item);
      position.textContent=String(at+1);
      jump.value=String(at);
      for(const button of arrows)button.disabled=items.length<5&&(at+Number(button.dataset.shift)<0||at+Number(button.dataset.shift)>=items.length);
    }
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
    const media=doc.createElement('div');
    media.className='archive-media';
    media.innerHTML=previewActions(item);
    const showMedia=node=>{
      media.prepend(node);
      preview.replaceChildren(media);
      preview.removeAttribute('aria-busy');
    };
    image.onload = () => {
      if (pending !== request) return;
      showMedia(image);
    };
    image.onerror = () => {
      if (pending !== request) return;
      const name=doc.createElement('p');name.textContent=item.text;showMedia(name);
    };
    preview.replaceChildren();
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
  function select(at){
    const index=items.length<5?Math.min(items.length-1,Math.max(0,at)):(at%items.length+items.length)%items.length;
    loop.select(index);
    showPreview(items[index]);
  }
  jump?.addEventListener('change',()=>select(Number(jump.value)),options);
  for(const button of arrows)button.addEventListener('click',()=>{
    select(items.indexOf(shown)+Number(button.dataset.shift));
  },options);
  // Only a deliberate mouse move changes the preview. Rows moving under a
  // stationary pointer during inertia must not steal the current selection.
  let hoverTimer=0;
  const cancelHover=()=>clearTimeout(hoverTimer);
  list.addEventListener('pointermove',event=>{
    if(pointerStart||event.pointerType!=='mouse'||(!event.movementX&&!event.movementY))return;
    cancelHover();
    const row=event.target.closest('.vloop__row');
    if(!row||row.getAttribute('aria-hidden')==='true')return;
    hoverTimer=setTimeout(()=>{
      if(row.isConnected&&row.matches(':hover')&&row.getAttribute('aria-hidden')==='false')showPreview(items[Number(row.dataset.index)],row);
    },90);
  },options);
  list.addEventListener('pointerleave',cancelHover,options);
  list.addEventListener('wheel',()=>{
    cancelHover();
    if(highlighted&&active)showPreview(items[Number(active.dataset.index)]);
  },{...options,passive:true});
  list.addEventListener('keydown', event => {
    cancelHover();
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
    select(index + steps[event.key]);
  }, options);

  list.addEventListener('pointerdown', event => {
    cancelHover();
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
    const at=Number(link.dataset.index);
    list.focus({preventScroll:true});
    if(at!==Number(active?.dataset.index)||shown!==items[at]){
      event.preventDefault();
      event.stopImmediatePropagation();
      select(at);
      return;
    }
    opened=items[at];
  }, {...options, capture: true});

  doc.defaultView.addEventListener('click',event=>{
    if(!preview.contains(event.target))return;
    if(event.target.closest('.archive-open'))opened=shown;
  },{...options,capture:true});
  return () => {
    cancelHover();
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
