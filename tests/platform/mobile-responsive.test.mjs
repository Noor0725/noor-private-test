import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import postcss from 'postcss';
import { activityDisplayText, renderNightBusiness } from '../../public/js/night-business.js';
const css = fs.readFileSync(new URL('../../public/css/mobile-responsive.css', import.meta.url), 'utf8');
const shell = fs.readFileSync(new URL('../../noor-shell.html', import.meta.url), 'utf8');
test('mobile accessibility layer remains scoped below 768px before the final editorial cascade', () => {
  const root = postcss.parse(css);
  for (const rule of root.nodes.filter((n) => n.type !== 'comment')) {
    assert.equal(rule.type, 'atrule');
    assert.equal(rule.name, 'media');
    assert.equal(rule.params, '(max-width:767px)');
    rule.walkRules((r) =>
      assert.ok(r.selectors.every((s) => s.startsWith(':root[data-display-mode=dynamic]')))
    );
  }
  assert.match(shell, /href="css\/mobile-responsive.css" media="\(max-width:767px\)"/);
  assert.ok(shell.indexOf('css/xdr-light.css') > shell.indexOf('css/mobile-responsive.css'));
  assert.ok(shell.indexOf('css/mobile-responsive.css') > shell.indexOf('css/precise-interactions.css'));
  assert.doesNotMatch(css, /requestAnimationFrame|animation:/);
  assert.match(css, /safe-area-inset-top/);
  assert.match(css, /scroll-margin-top:var\(--mobile-nav-clearance\)/);
});
test('mobile menu maintains a 44px interactive target and safe area offsets', () => {
  const rules = [];
  postcss.parse(css).walkRules((rule) => {
    if (rule.selector.endsWith('.stream-nav>.stream-nav-toggle'))
      rules.push(Object.fromEntries(rule.nodes.map((d) => [d.prop, d.value])));
  });
  assert.ok(rules.some((row) => row['min-height'] === '44px' && row['min-width'] === '44px'));
  assert.match(css, /env\(safe-area-inset-right/);
  assert.doesNotMatch(css, /data-quick-toggle|quick-actions-menu/);
});

test('mobile reader stacks the list above the full-width preview and keeps a visible focus outline', () => {
  const loop = fs.readFileSync(new URL('../../public/css/library-loop.css', import.meta.url), 'utf8');
  const tree = postcss.parse(loop);
  const found = [];
  tree.walkAtRules('media', (at) => {
    if (at.params === '(max-width: 767px)') at.walkRules('.library-loop .vloop', rule => {
      rule.walkDecls('grid-template-columns', declaration => found.push(declaration.value));
    });
  });
  assert.deepEqual(found, ['minmax(0, 1fr)']);
  assert.match(loop, /\.vloop__scrolling-container:focus-visible\s*\{\s*outline:\s*1px solid/);
});
test('repeated Chinese separators are display-only; raw activity, URLs and ellipsis stay verbatim', () => {
  const detail = '记录。。 。。 查看 https://example.test/v1.0?a=1；； 继续…… ..';
  assert.equal(activityDisplayText(detail), '记录。 查看 https://example.test/v1.0?a=1； 继续…… ..');
  const item = {
    id: 'a',
    title: '送审：：',
    detail,
    at: '2026-10-30',
    actor: '本人',
    source: 'personal',
    projectId: 'p',
    result: 'ok',
  };
  const before = JSON.stringify(item);
  const html = renderNightBusiness({
    page: 'activity',
    d: { projects: [{ id: 'p', name: '项目' }] },
    q: new URLSearchParams('view=list&selected=a'),
    list: [item],
    parts: { time: (x) => x, rows: () => '', filters: '' },
  });
  assert.match(html, /<strong>送审：<\/strong>/);
  assert.ok(html.includes('记录。 查看 https://example.test/v1.0?a=1； 继续…… ..'));
  assert.ok(html.includes('记录。。 。。 查看 https://example.test/v1.0?a=1；； 继续…… ..'));
  assert.equal(JSON.stringify(item), before);
});
