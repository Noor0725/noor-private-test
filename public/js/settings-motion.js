// Settings bodies are replaced by updateStreamMarkup. Retain visual state across
// that lifecycle rather than restarting an indicator at its destination.
const EASE = 'cubic-bezier(.22,1,.36,1)';
let previous = null;
const routeOf = node => node?.dataset.noorRoute || node?.getAttribute('href') || '';
const tabNodes = nav => [...nav.querySelectorAll('a,button[data-noor-route]')];
const activeTab = nav => tabNodes(nav).find(node => node.classList.contains('selected') || node.getAttribute('aria-current') === 'page') || tabNodes(nav)[0];

export function mountSettingsMotion(root) {
 const section = root?.querySelector('.stream-layout-settings');
 const split = section?.querySelector('.settings-split');
 const nav = split?.querySelector('.settings-nav');
 const panel = split?.querySelector(':scope > .page-panel');
 if (!nav || !panel) return () => {};
 const doc = root.ownerDocument, win = doc.defaultView;
 const media = win.matchMedia('(prefers-reduced-motion: reduce)');
 const quiet = () => media.matches || doc.documentElement.dataset.reducedMotion === 'true';
 const prior = previous; previous = null;
 const animations = new Set(), groups = [], frames = new Set();
 let disposed = false, ghost = null;
 const frame = callback => { const id = win.requestAnimationFrame(() => { frames.delete(id); if (!disposed) callback(); }); frames.add(id); };
 const animate = (node, keyframes, duration) => {
  if (quiet() || typeof node.animate !== 'function') return;
  const motion = node.animate(keyframes, {duration, easing: EASE});
  animations.add(motion);
  motion.finished.then(() => animations.delete(motion), () => animations.delete(motion));
  return motion;
 };
 const currentRoute = routeOf(activeTab(nav));
 section.classList.add('settings-motion-ready');
 nav.setAttribute('role', 'tablist');
 nav.setAttribute('aria-label', '设置分类');
 panel.id = 'noor-settings-panel'; panel.setAttribute('role', 'tabpanel');
 const syncTabs = () => {
  const selected = activeTab(nav);
  tabNodes(nav).forEach((tab, index) => {
   tab.id = `noor-settings-tab-${index}`;
   tab.setAttribute('role', 'tab'); tab.setAttribute('aria-controls', panel.id);
   tab.setAttribute('aria-selected', String(tab === selected)); tab.tabIndex = tab === selected ? 0 : -1;
  });
  if (selected) panel.setAttribute('aria-labelledby', selected.id);
 };
 syncTabs();
 if (prior) nav.scrollLeft = prior.scrollLeft || 0;
 function addGroup(host, key, selected) {
  const pill = doc.createElement('i'); pill.className = 'settings-sliding-pill'; pill.setAttribute('aria-hidden', 'true');
  host.classList.add('settings-sliding-control'); host.prepend(pill);
  const group = {host, key, pill, selected, x: 0, width: 0, height: 0, y: 0}; groups.push(group);
  const update = (initial = false) => {
   const target = selected(); if (!target || !host.isConnected) return;
   const box = target.getBoundingClientRect(), bounds = host.getBoundingClientRect();
   if (!box.width) return;
   const x = box.left - bounds.left + host.scrollLeft - host.clientLeft;
   const y = box.top - bounds.top + host.scrollTop - host.clientTop;
   const saved = initial ? prior?.groups?.get(key) : null;
   pill.style.height = `${box.height}px`; pill.style.top = `${y}px`;
   if (saved && !quiet()) {
    pill.style.transition = 'none'; pill.style.transform = saved.transform; pill.style.width = saved.width;
    // Commit the old visual position before transitioning the fresh DOM node.
    pill.getBoundingClientRect();
   }
   pill.style.transition = quiet() ? 'none' : '';
   pill.style.transform = `translateX(${x}px)`; pill.style.width = `${box.width}px`;
   Object.assign(group, {x, y, width: box.width, height: box.height});
  };
  group.update = update; update(true);
 }
 addGroup(nav, 'tabs', () => activeTab(nav));
 for (const host of section.querySelectorAll('.setting-pills > div')) {
  const input = host.querySelector('[data-setting-choice]');
  if (input) addGroup(host, input.dataset.settingChoice, () => host.querySelector('input:checked')?.closest('label'));
 }
 const refresh = () => { syncTabs(); groups.forEach(group => group.update()); };
 // Initial layout may settle over two frames. Preference restoration has a
 // separate notification because its mount can happen after both frames.
 frame(() => frame(refresh));
 if (prior?.route && prior.route !== currentRoute && !quiet()) {
  const before = prior.panel;
  if (before) {
   ghost = before; ghost.classList.add('settings-panel-outgoing'); ghost.setAttribute('aria-hidden', 'true'); ghost.inert = true;
   for (const node of [ghost, ...ghost.querySelectorAll('[id],[name]')]) { node.removeAttribute('id'); node.removeAttribute('name'); }
   const bounds = panel.getBoundingClientRect(), container = split.getBoundingClientRect();
   Object.assign(ghost.style, {position:'absolute', left:`${bounds.left-container.left}px`, top:`${bounds.top-container.top}px`, width:`${bounds.width}px`, margin:'0'});
   split.append(ghost);
   const exit = animate(ghost, [{opacity:prior.opacity || '1', transform:prior.transform || 'none', filter:prior.filter || 'none'}, {opacity:0, transform:'translateY(-4px)', filter:'blur(4px)'}], 240);
   if (exit) exit.finished.then(() => { ghost?.remove(); }, () => {}); else ghost.remove();
  }
  animate(panel, [{opacity:0, transform:'translateY(10px)', filter:'blur(4px)'}, {opacity:1, transform:'translateY(0)', filter:'blur(0px)'}], 380);
 }
 if (prior?.focus && (!doc.activeElement || doc.activeElement === doc.body)) {
  const target = prior.focus.route ? tabNodes(nav).find(tab => routeOf(tab) === prior.focus.route) : [...section.querySelectorAll('[data-setting-choice]')].find(input => input.dataset.settingChoice === prior.focus.setting && input.value === prior.focus.value);
  target?.focus({preventScroll:true});
 }
 const change = () => { refresh(); frame(refresh); };
 const keydown = event => {
  const tab = event.target.closest('[role=tab]'); if (!tab || !nav.contains(tab)) return;
  const tabs = tabNodes(nav), index = tabs.indexOf(tab);
  let next;
  if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
  if (event.key === 'ArrowLeft') next = (index + tabs.length - 1) % tabs.length;
  if (event.key === 'Home') next = 0;
  if (event.key === 'End') next = tabs.length - 1;
  if (next === undefined) return;
  event.preventDefault(); tabs[next].focus({preventScroll:true});
  const target = tabs[next].getBoundingClientRect(), bounds = nav.getBoundingClientRect();
  if (target.right > bounds.right) nav.scrollLeft += target.right - bounds.right + 4;
  if (target.left < bounds.left) nav.scrollLeft -= bounds.left - target.left + 4;
  tabs[next].click();
 };
 const reduce = () => { if (quiet()) { animations.forEach(animation => animation.cancel()); ghost?.remove(); } refresh(); };
 // Keep control measurements and pill writes outside the resize delivery cycle.
 let pendingResize = false;
 const onResize = entries => {
  if (disposed || pendingResize || !entries.some(entry => entry.contentRect.width > 0)) return;
  pendingResize = true;
  frame(() => { pendingResize = false; refresh(); });
 };
 const resize = typeof win.ResizeObserver === 'function' ? new win.ResizeObserver(onResize) : null;
 groups.forEach(group => resize?.observe(group.host));
 section.addEventListener('change', change, true); nav.addEventListener('keydown', keydown);
 root.addEventListener('noor:settings-synced', refresh);
 win.addEventListener('resize', refresh); media.addEventListener?.('change', reduce);
 const preference = new win.MutationObserver(reduce);
 preference.observe(doc.documentElement, {attributes:true, attributeFilter:['data-reduced-motion']});
 doc.fonts?.ready.then(() => { if (!disposed) refresh(); });
 return () => {
  if (disposed) return;
  const focused = doc.activeElement, control = focused?.closest('[data-setting-choice]');
  const style = win.getComputedStyle(panel);
  previous = {route:currentRoute, scrollLeft:nav.scrollLeft, panel:panel.cloneNode(true), opacity:style.opacity, transform:style.transform, filter:style.filter,
   focus:nav.contains(focused) ? {route:routeOf(focused)} : control ? {setting:control.dataset.settingChoice, value:control.value} : null,
   groups:new Map(groups.map(group => { const visual = win.getComputedStyle(group.pill); return [group.key,{transform:visual.transform, width:visual.width}]; }))};
  disposed = true; frames.forEach(id => win.cancelAnimationFrame(id)); animations.forEach(animation => animation.cancel());
  ghost?.remove(); resize?.disconnect(); preference.disconnect();
  section.removeEventListener('change', change, true); nav.removeEventListener('keydown', keydown);
  root.removeEventListener('noor:settings-synced', refresh);
  win.removeEventListener('resize', refresh); media.removeEventListener?.('change', reduce);
  groups.forEach(group => group.pill.remove());
 };
}
