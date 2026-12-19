import {libraryResources} from '../../public/js/library-resources.js';
import {orderTemplates} from '../../public/js/order-templates.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyPersonalWorkspace } from '../../public/js/personal-workspace.js';
import { libraryLoopItems, libraryLoopEligible, materialHistory } from '../../public/js/library-loop-view.js';
import { renderNightWorkspacePage } from '../../public/js/night-workspace.js';
const e = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
const url = (path, params = {}) => '#/' + path + '?' + new URLSearchParams(params);
const ui = {
  e,
  url,
  a: (path, label, params = {}, cls = '') => `<a class="${cls}" href="${e(url(path, params))}">${label}</a>`,
  select: (name, label, options, value) =>
    `<label>${label}<select name="${name}">${options.map(([id, text]) => `<option value="${e(id)}" ${id === value ? 'selected' : ''}>${e(text)}</option>`).join('')}</select></label>`,
  badge: (value) => `<span>${e(value)}</span>`,
  rows: (values) => `<dl>${values.map(([k, v]) => `<dt>${e(k)}</dt><dd>${e(v)}</dd>`).join('')}</dl>`,
  preview: (data, m, version) =>
    `<p data-preview-version="${e(version)}">${e(m.versions.find((v) => v.id === version)?.content || '')}</p>`,
};
function fixture() {
  const d = emptyPersonalWorkspace();
  d.projects.push({ id: 'p', name: '合成研究', lifecycle: 'active' });
  for (const [id, type, name, source] of [
    ['m1', 'text', '引用笔记.md', '原始来源甲'],
    ['m2', 'image', '图像.png', '原始来源乙'],
    ['m3', 'pdf', '阅读材料.pdf', '原始来源丙'],
    ['m4', 'restricted', '附件.zip', '原始来源丁'],
  ])
    d.workspace.materials.push({
      id,
      type,
      name,
      source,
      currentVersionId: 'v2',
      versions: [
        { id: 'v1', label: 'v1', summary: '初始记录', content: '历史正文' },
        { id: 'v2', label: 'v2', summary: '当前记录', content: '当前正文' },
      ],
    });
  d.workspace.references.push({ projectId: 'p', materialId: 'm1', versionId: 'v1' });
  return d;
}
const render = (d, query = '') => renderNightWorkspacePage(d, ['library'], new URLSearchParams(query), ui);
const links = (html) =>
  [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map(([, attrs, body]) => ({
    attrs,
    body,
    href: attrs.match(/\bhref="([^"]*)"/)?.[1].replace(/&amp;/g, '&'),
  }));
function queryOf(link) {
  assert.ok(link, 'expected a rendered navigation link');
  assert.ok(link.href.startsWith('#/library?'), 'link targets the library route');
  return new URLSearchParams(link.href.slice('#/library?'.length));
}
const results = (d, q) =>
  libraryLoopItems(d, new URLSearchParams(q)).map((item) => ({ ...item, href: item.link }));
function assertSearchForm(html) {
  assert.match(html, /<form[^>]*data-filter="library"[^>]*role="search"/);
  for (const name of ['view', 'type', 'project', 'q']) assert.match(html, new RegExp(`name="${name}"`));
  assert.match(html, /type="search"[^>]*aria-label="搜索资料"/);
  assert.match(html, /aria-label="清空检索"/);
}
test('the category atlas counts actual incoming, template and final records and targets those shelves', () => {
  const d = fixture();
  d.workspace.materials[1].archiveShelf = 'templates';
  d.workspace.materials[3].archiveShelf = 'final';
  const before = structuredClone(d),
    html = render(d);
  assert.match(html, /night-library-home/);
  const categories = links(html).filter((link) => /\blibrary-atlas-entry\b/.test(link.attrs));
  assert.equal(categories.length, 3);
  for (const [i, [shelf, ids]] of [
    ['incoming', ['m1', 'm3']],
    ['templates', ['m2', ...orderTemplates.map(t=>t.id)]],
    ['final', ['m4']],
  ].entries()) {
    const q = queryOf(categories[i]);
    assert.deepEqual(Object.fromEntries(q), { view: 'files', shelf });
    assert.ok(categories[i].body.includes('<strong>' + ids.length + '</strong>'));
    assertSearchForm(render(d, q));
    assert.deepEqual(
      results(d, q).map((link) => queryOf(link).get('selected')),
      ids
    );
  }
  assert.deepEqual(d, before);
});

test('the scroll reader preserves search, project, source version and type without a stale page', () => {
  const d = fixture(),
    q = 'view=files&type=text&project=p&q=引用&page=2',
    html = render(d, q);
  assertSearchForm(html);
  assert.match(html, /name="view" value="files"/);
  assert.match(html, /name="type" value="text"/);
  assert.match(html, /name="q"[^>]*value="引用"/);
  assert.match(html, /<option value="p" selected>合成研究/);
  assert.match(html, /role="listbox"[^>]*1 份/);
  const items = results(d, q);
  assert.equal(items.length, 1);
  assert.equal(items[0].label, 'v2');
  assert.equal(items[0].text, '引用笔记.md');
  assert.equal(items[0].paper, '当前正文');
  assert.deepEqual(Object.fromEntries(queryOf(items[0])), {
    view: 'files',
    type: 'text',
    project: 'p',
    q: '引用',
    selected: 'm1',
  });
});

test('material reading preserves exact historical version and existing reference actions', () => {
  const d = fixture(),
    before = JSON.stringify(d),
    html = render(d, 'view=files&type=text&project=p&q=引用&selected=m1&version=v1');
  assert.match(html, /night-material-view/);
  assert.match(html, /data-preview-version="v1">历史正文/);
  assert.match(html, /data-action="link-material" data-material="m1" data-version="v1"/);
  assert.match(html, /data-action="source-version" data-material="m1"/);
  assert.match(html, /来源版本/);
  const latest = queryOf(links(html).find((link) => link.href.includes('version=v2')));
  assert.deepEqual(Object.fromEntries(latest), {
    view: 'files',
    type: 'text',
    project: 'p',
    q: '引用',
    page: '1',
    selected: 'm1',
    version: 'v2',
  });
  assert.match(render(d, latest), /data-preview-version="v2">当前正文/);
  const back = queryOf(links(html).find((link) => link.body.includes('返回资料列表')));
  assert.deepEqual(Object.fromEntries(back), {
    view: 'files',
    type: 'text',
    project: 'p',
    q: '引用',
    page: '1',
  });
  assert.deepEqual(
    results(d, back).map((link) => queryOf(link).get('selected')),
    ['m1']
  );
  assert.equal(d.workspace.references[0].versionId, 'v1');
  assert.equal(JSON.stringify(d), before);
});
test('empty shelves, missing selections and filtered misses preserve the underlying records', () => {
  const d = emptyPersonalWorkspace(),
    before = structuredClone(d),
    empty = render(d);
  const categories = links(empty).filter((link) => /\blibrary-atlas-entry\b/.test(link.attrs));
  assert.equal(categories.length, 3);
  for (const link of categories) {
    if(queryOf(link).get('shelf')==='templates'){
      assert.ok(link.body.includes('<strong>'+orderTemplates.length+'</strong>'));
      assert.equal(results(d,queryOf(link)).length,orderTemplates.length);
      continue;
    }
    assert.ok(link.body.includes('<strong>0</strong>'));
    assert.match(render(d, queryOf(link)), /暂无符合条件的资料/);
  }
  assert.deepEqual(d, before);
  const data = fixture(),
    query = new URLSearchParams('view=files&selected=missing');
  assert.doesNotMatch(render(data, query), /night-material-view/);
  assert.ok(libraryLoopEligible(data, query));
  assert.deepEqual(results(data,query).map(link=>queryOf(link).get('selected')),[
    ...data.workspace.materials.map(item=>item.id),...orderTemplates.map(item=>item.id),...libraryResources.map(item=>item.id),
  ]);
  assert.match(render(data, 'view=files&q=不存在的词'), /暂无符合条件的资料/);
});

test('source history distinguishes selected from latest and preserves the shelf and filter',()=>{
 const versions=[{id:'v1',label:'<旧>',summary:'a & b'},{id:'v2',label:'新版',summary:'已修订'}];
 const history=materialHistory({id:'m&1',currentVersionId:'v2',versions},'v1',{shelf:'incoming',q:'x y'});
 assert.equal(versions[0].id,'v1');
 assert.equal((history.match(/aria-current="true"/g)||[]).length,1);
 assert.ok(history.indexOf('新版 · 最新')<history.indexOf('&lt;旧&gt;'));
 assert.ok(history.includes('aria-current="true" href="#/library?shelf=incoming&amp;q=x+y&amp;selected=m%261&amp;version=v1"'));
 assert.ok(history.includes('a &amp; b'));
});
