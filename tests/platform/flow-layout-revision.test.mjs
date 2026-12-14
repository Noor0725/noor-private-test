import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import postcss from 'postcss';
import { mountActivityDisclosure } from '../../public/js/flow-surfaces.js';
const css = fs.readFileSync(new URL('../../public/css/xdr-light.css', import.meta.url), 'utf8');
const shell = fs.readFileSync(new URL('../../noor-shell.html', import.meta.url), 'utf8');
const parsed = postcss.parse(css);
const rule = (part) => {
  let found;
  parsed.nodes
    .filter((n) => n.type === 'rule')
    .forEach((r) => {
      if (r.selector.endsWith(part))
        found = Object.fromEntries(r.nodes.filter((n) => n.type === 'decl').map((d) => [d.prop, d.value]));
    });
  assert.ok(found, part);
  return found;
};

test('the shell loads each authored style once in dependency order', () => {
  const files = [...shell.matchAll(/(?:href|data-dynamic-css)="css\/([^"]+\.css)"/g)].map((m) => m[1]);
  assert.equal(new Set(files).size, files.length);
  for (const file of files)
    assert.ok(fs.existsSync(new URL('../../public/css/' + file, import.meta.url)), file);
  for (const [base, final] of [
    ['type-unification', 'workflow-canvas'],
    ['study-base', 'study-selected'],
    ['night-business', 'project-background-transform'],
    ['flow-ui', 'flow-layout-refinements'],
    ['mobile-responsive', 'business-mobile-lists'],
    ['xdr-light', 'library-loop'],
  ]) {
    assert.ok(files.includes(base + '.css') && files.indexOf(base + '.css') < files.indexOf(final + '.css'));
  }
});
test('activity disclosure has geometric collapse, clipping and reduced-motion guards in the active layer', () => {
  const layer = fs.readFileSync(
    new URL('../../public/css/flow-layout-refinements.css', import.meta.url),
    'utf8'
  );
  const rules = postcss.parse(layer),
    values = {};
  rules.walkRules((r) => {
    if (r.parent.type === 'root')
      values[r.selector.trim().split(' ').at(-1)] = Object.fromEntries(
        r.nodes.filter((d) => d.type === 'decl').map((d) => [d.prop, d.value])
      );
  });
  assert.match(layer, /\.night-activity-extra\s*\{[^}]*grid-template-rows:0fr/);
  assert.equal(values['.night-activity-extra.is-expanded']['grid-template-rows'], '1fr');
  assert.equal(values['.night-activity-extra-inner']['min-height'], '0');
  assert.equal(values['.night-activity-extra-inner'].overflow, 'hidden');
  assert.match(layer, /prefers-reduced-motion:reduce[^}]*night-activity-extra[^}]*transition:none/);
  assert.match(layer, /:root\[data-reduced-motion=true\][^{]*night-activity-extra[^}]*transition:none/);
});
test('activity expansion keeps visibility, ARIA, focus and cleanup synchronized', () => {
  const listeners = new Map(),
    attrs = new Map(),
    classes = new Set(),
    timers = new Map();
  let focused = false;
  const toggle = {
    dataset: { total: '6', extra: '3' },
    textContent: '',
    addEventListener: (k, f) => listeners.set(k, f),
    removeEventListener: (k) => listeners.delete(k),
    setAttribute: (k, v) => attrs.set(k, v),
    getAttribute: (k) => attrs.get(k),
    focus: () => {
      focused = true;
    },
  };
  const extra = {
    dataset: {},
    inert: false,
    style: { setProperty() {}, removeProperty() {} },
    classList: {
      toggle(k, on) {
        if (on) classes.add(k);
        else classes.delete(k);
      },
    },
    setAttribute(k, v) {
      this[k] = v;
    },
    contains: () => true,
  };
  const section = { dataset: {}, querySelector: (s) => (s === '[data-activity-toggle]' ? toggle : extra) };
  const win = {
    matchMedia: () => ({ matches: false }),
    setTimeout: (fn) => {
      timers.set(1, fn);
      return 1;
    },
    clearTimeout: (id) => timers.delete(id),
  };
  const doc = { defaultView: win, documentElement: { dataset: {} }, activeElement: {} };
  const cleanup = mountActivityDisclosure({ ownerDocument: doc, querySelector: () => section });
  assert.equal(extra.inert, true);
  assert.equal(extra['aria-hidden'], 'true');
  assert.equal(attrs.get('aria-expanded'), 'false');
  assert.equal(classes.has('is-expanded'), false);
  listeners.get('click')();
  assert.equal(extra.inert, false);
  assert.equal(extra['aria-hidden'], 'false');
  assert.equal(attrs.get('aria-expanded'), 'true');
  assert.ok(classes.has('is-expanded'));
  assert.equal(section.dataset.activityExpanded, 'true');
  listeners.get('click')();
  assert.equal(extra.inert, true);
  assert.equal(focused, true);
  assert.equal(classes.has('is-expanded'), false);
  cleanup();
  assert.equal(listeners.size, 0);
  assert.equal(timers.size, 0);
});
test('filenames remain readable and workflow retains three progress steps on each card', () => {
  const filename = rule(
    '.dynamic-chapter :is(.night-review-title strong,.night-file-ledger-row>span:first-child,.artifact-list .file-name)'
  );
  assert.equal(filename['white-space'], 'normal');
  assert.equal(filename.overflow, 'visible');
  assert.equal(filename['overflow-wrap'], 'anywhere');
  const workflow = fs.readFileSync(new URL('../../public/css/workflow-canvas.css', import.meta.url), 'utf8');
  assert.match(workflow, /\.workflow-card-steps\{[^}]*grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
  assert.match(workflow, /\[data-step-state=current\] \.workflow-step-track\{background:#e07a3f/);
});
