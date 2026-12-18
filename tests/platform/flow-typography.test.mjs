import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
import { editorialOpening } from '../../public/js/editorial-opening.js';
test('the UI, identifiers and Chinese labels use readable tokens, separate from hero lettering', () => {
  const base = read('public/css/type-unification.css');
  const theme = read('public/css/themes.css');
  assert.match(theme, /--font-ui: ui-sans-serif, -apple-system, BlinkMacSystemFont, system-ui,[^;]*"PingFang SC"[^;]*sans-serif/);
  assert.match(base, /font-feature-settings:'zero' 0/);
  assert.doesNotMatch(read('noor-shell.html'), /JetBrains/);
  assert.doesNotMatch(read('public/js/workflow-card-texture.js'), /JetBrains/);
  for (const file of ['manager-desk', 'library-loop', 'reference-project-reveal', 'agent-status', 'reference-activity', 'reference-agent-motion', 'workflow-canvas', 'polish-reading', 'study-selected', 'flow-layout-refinements']) {
    assert.doesNotMatch(read('public/css/' + file + '.css'), /JetBrains|ui-monospace|var\(--font-mono/);
  }
  assert.doesNotMatch(read('public/js/library-loop-view.js'), /font-family="monospace"/);
  assert.match(read('public/css/candidate-revision.css'), /--footer-serif:'Analogue'/);
  assert.doesNotMatch(read('public/js/workflow-views.js'), /JetBrains/);
  for (const name of ['bodyCJK', 'headingCJK', 'numeric', 'displayLatin']) {
    assert.ok(base.includes('--' + name + ':var(--font-ui)'));
  }
  assert.match(base, /html,body,button,input,textarea,select,option,optgroup\{font-family:var\(--font-ui\)/);
  assert.match(base, /\.chapter-hero-title[^{]*\{\s*font-family:'Cosmic Solace'/);
  assert.match(base, /font-variant-numeric:tabular-nums/);
});
test('compact opening reserves a stable viewport and safe area, and releases short screens', () => {
  const css = read('public/css/business-mobile-opening.css');
  assert.doesNotMatch(css, /\b100(?:l)?vh\b/);
  assert.match(css, /@media \(max-width:999px\), \(max-height:699px\), \(pointer:coarse\)/);
  assert.match(css, /height:100svh/);
  assert.match(css, /env\(safe-area-inset-bottom/);
  assert.match(css, /@media \(max-height:620px\) and \(pointer:coarse\)/);
});
test('the opening distinguishes an unread count from zero and preserves each status link', () => {
  const waiting = editorialOpening(),
    ready = editorialOpening({ pending: 0, inProgress: 17 });
  assert.ok(waiting.includes('data-opening-count="pending">—'));
  assert.ok(ready.includes('data-opening-count="pending">0'));
  assert.ok(ready.includes('data-opening-count="in-progress">17'));
  const labels = [...ready.matchAll(/href="#\/projects\?([^"]+)"/g)].map((m) =>
    new URLSearchParams(m[1]).get('status')
  );
  assert.deepEqual(labels, ['待我审批', '协作中']);
  assert.match(ready, /opening-type-loop/);
  assert.match(ready, /data-action="open-control"/);
});
test('one persistent live region carries the refresh state through route replacement', () => {
  const html = read('noor-shell.html');
  assert.equal((html.match(/id="workspace-scope-bar"/g) || []).length, 1);
  assert.match(html, /id="workspace-scope-bar"[^>]*><p role="status" aria-live="polite" hidden>/);
  assert.doesNotMatch(html, /data-quick-toggle|quick-actions-menu/);
});
test('stream disposal releases the settings, surface and timeline mounts', () => {
  const stream = read('public/js/dynamic-stream.js');
  const disposal = stream.slice(stream.indexOf('dispose=(options)=>'));
  for (const [release, mount] of [
    ['stopSettingsMotion', 'mountSettingsMotion'],
    ['stopFlowSurfaces', 'mountFlowSurfaces'],
    ['stopActivityTimeline', 'mountActivityTimeline'],
  ]) {
    assert.ok(stream.includes(release + '=' + mount + '('));
    assert.ok(disposal.includes(release + '()'));
  }
  assert.ok(disposal.includes('settings.dispose()'));
});
