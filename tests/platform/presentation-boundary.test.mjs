import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import postcss from 'postcss';
const read = (x) => fs.readFileSync(new URL(`../../${x}`, import.meta.url), 'utf8');
test('dynamic shared theme sheet excludes static theme-specific selectors', () => {
  const css = postcss.parse(read('public/css/theme-dynamic-shared.css'));
  let shared = 0;
  css.walkRules((rule) => {
    assert.doesNotMatch(rule.selector, /\[data-style(?:[=\]~|^$*])/);
    shared++;
  });
  assert.ok(shared > 0);
});
test('entry has mode-specific styles and no eager dynamic stylesheet or initial static image', () => {
  const shell = read('noor-shell.html');
  assert.match(
    shell,
    /data-static-css="css\/style-variants.css" data-dynamic-css="css\/theme-dynamic-shared.css"/
  );
  assert.match(shell, /data-static-css="css\/page-themes.css"/);
  assert.doesNotMatch(shell, /<link[^>]+(?:night-scenes|lenis|dynamic-scroll)/);
  const initial = shell.slice(0, shell.indexOf('<template id="shell-'));
  assert.doesNotMatch(initial, /<img[^>]+\s+src="\.\/assets\/portrait-original/);
  assert.doesNotMatch(initial, /<image[^>]+\s+href="\.\/assets\/red-sea-source/);
});
test('both modes resolve the same workspace query and category contracts', async () => {
  const { libraryPage } = await import('../../public/js/library-index.js');
  const { emptyPersonalWorkspace } = await import('../../public/js/personal-workspace.js');
  const data = emptyPersonalWorkspace();
  const page = libraryPage(data, new URLSearchParams('view=files&type=text'));
  assert.equal(page.total, 0);
  assert.equal(page.selected, undefined);
  assert.deepEqual(page.items, []);
  assert.deepEqual(page.entries, []);
});

test('static and dynamic workflow modules load disjoint presentation modules', async () => {
  const { spawnSync } = await import('node:child_process'),
    os = await import('node:os'),
    path = await import('node:path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'noor-module-graph-'));
  try {
    const graph = (mode) => {
      const log = path.join(dir, mode + '.log');
      const code = `globalThis.location={href:'http://local/?display=${mode}#/projects'};globalThis.localStorage={getItem:()=>null};const {renderPage}=await import('./public/js/workflow-views.js');const {emptyPersonalWorkspace}=await import('./public/js/personal-workspace.js');const data=emptyPersonalWorkspace();for(const page of ['projects','workflows','library','approvals','artifacts','agents','activity','settings']){if(!renderPage(data,[page],new URLSearchParams()))throw Error(page);}`;
      const child = spawnSync(
        process.execPath,
        [
          '--no-warnings',
          '--experimental-loader',
          './tests/platform/esm-graph-loader.mjs',
          '--input-type=module',
          '-e',
          code,
        ],
        { cwd: process.cwd(), env: { ...process.env, NOOR_TEST_MODULE_GRAPH: log }, encoding: 'utf8' }
      );
      assert.equal(child.status, 0, child.stderr);
      return fs.readFileSync(log, 'utf8');
    };
    const stat = graph('static'),
      dyn = graph('dynamic');
    assert.match(stat, /static-business\.js/);
    assert.match(stat, /static-workspace-views\.js/);
    assert.match(stat, /static-agent-entry\.js/);
    assert.doesNotMatch(
      stat,
      /night-business\.js|night-workspace\.js|chapter-video\.js|dynamic-agent-entry\.js|lenis|gsap|ScrollTrigger|demo-story/
    );
    assert.match(dyn, /night-business\.js/);
    assert.match(dyn, /night-workspace\.js/);
    assert.match(dyn, /chapter-video\.js/);
    assert.match(dyn, /dynamic-agent-entry\.js/);
    assert.doesNotMatch(dyn, /static-business\.js|static-workspace-views\.js|static-agent-entry\.js/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('built entry documents contain only their own presentation shell', async () => {
  const { default: legacy } = await import('../../lib/noor/shell.mjs');
  const { default: stat, shellScriptHashes: staticHashes } = await import('../../lib/noor/shell-static.mjs');
  const { default: dyn, shellScriptHashes: dynamicHashes } = await import('../../lib/noor/shell-dynamic.mjs');
  assert.match(stat, /boot-static\.js/);
  assert.doesNotMatch(stat, /data-dynamic-css|boot-dynamic\.js/);
  assert.match(stat, /<template id="shell-black">/);
  assert.match(stat, /id="project-count"/);
  assert.match(dyn, /boot-dynamic\.js/);
  assert.doesNotMatch(
    dyn,
    /data-static-css|boot-static\.js|<template id="shell-|id="project-count"|class="approval-note"/
  );
  assert.match(dyn, /<section class="stats" hidden><\/section>/);
  assert.match(dyn, /<div class="workspace-grid" hidden><\/div>/);
  assert.match(dyn, /id="route-view"/);
  assert.match(legacy, /boot-legacy\.js/);
  assert.match(legacy, /data-static-css/);
  assert.match(legacy, /data-dynamic-css/);
  assert.deepEqual(staticHashes, dynamicHashes);
  const { createHash } = await import('node:crypto');
  for (const html of [legacy, stat, dyn]) {
    const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
    assert.equal(scripts.length, 2);
    assert.deepEqual(
      scripts.map(([, js]) => "'sha256-" + createHash('sha256').update(js).digest('base64') + "'"),
      staticHashes
    );
  }
});

test('letter elements and form labels keep user data as text', async () => {
  const { element, formActions } = await import('../../public/js/markup.js');
  const doc = { createElement: (tag) => ({ tag }) };
  const input = '<b>材料 & 更新</b>';
  assert.deepEqual(element('p', 'body-copy', input, doc), {
    tag: 'p',
    className: 'body-copy',
    textContent: input,
  });
  assert.deepEqual(element('div', null, null, doc), { tag: 'div' });
  const footer = formActions(input, '关闭');
  assert.match(footer, /role="alert"/);
  assert.match(footer, /data-action="close-dialog">关闭/);
  assert.match(footer, /&lt;b&gt;材料 &amp; 更新&lt;\/b&gt;/);
});
