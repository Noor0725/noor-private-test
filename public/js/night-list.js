import { escapeHtml as escape, routeHref as route } from './markup.js';

export const link = (path, label, params = {}, cls = 'night-text-link') =>
  `<a class="${cls}" href="${escape(route(path, params))}">${escape(label)}</a>`;
export const paramsWithout = (q, keys = ['selected', 'version', 'tab']) => {
  const params = Object.fromEntries(q);
  for (const key of keys) delete params[key];
  return params;
};
export const projectName = (d, id) => d.projects.find((p) => p.id === id)?.name || '—';
export const noResults = (text) => `<p class="night-empty" role="status">${escape(text)}</p>`;
export const missingSelection = (requested, selected) =>
  requested && !selected ? noResults('所选记录不在当前结果中，请调整筛选或重新选择。') : '';
export const tools = (filters, actions = '') =>
  `<details class="night-tools"><summary aria-label="筛选与功能" title="筛选与功能"><svg class="night-tools-glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 17h16M9 4v6M15 14v6"/></svg></summary><div class="night-tools-content">${filters}${actions ? `<div class="button-row">${actions}</div>` : ''}</div></details>`;
export const heading = (label, count, filters, actions = '') =>
  `<div class="night-list-heading"><h3>${escape(label)} <small>${count}</small></h3>${tools(filters, actions)}</div>`;
export const back = (page, params, label = '返回列表') =>
  `<div class="night-detail-back">${link(page, '← ' + label, params)}</div>`;
