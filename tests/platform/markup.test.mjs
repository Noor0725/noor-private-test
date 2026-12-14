import test from 'node:test';
import assert from 'node:assert/strict';
import { escapeHtml, routeHref } from '../../public/js/markup.js';
import { agentSpecMarkup } from '../../public/js/agent-roles.js';

test('markup has one escaping boundary for text, attributes and query strings', () => {
  assert.equal(escapeHtml(null), '');
  assert.equal(escapeHtml(undefined), '');
  assert.equal(escapeHtml(false), 'false');
  assert.equal(escapeHtml(0), '0');
  assert.equal(escapeHtml(`<a id="'">&`), '&lt;a id=&quot;&#39;&quot;&gt;&amp;');
  assert.equal(routeHref('projects'), '#/projects');
  const href = routeHref('projects/A%2FB', { q: '中文 & +', version: 'v1' });
  assert.equal(href, '#/projects/A%2FB?q=%E4%B8%AD%E6%96%87+%26+%2B&version=v1');
  assert.equal(escapeHtml(href), href.replace('&', '&amp;'));
  assert.equal(agentSpecMarkup({ model: '<img src=x>' }), '');
  assert.doesNotMatch(agentSpecMarkup({ model: 'Model 1' }, '<iframe>'), /iframe/);
});
