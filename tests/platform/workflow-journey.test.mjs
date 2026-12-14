import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyPersonalWorkspace, createPersonalProject } from '../../public/js/personal-workspace.js';
import { renderPage, overview } from '../../public/js/workflow-views.js';
import { resetStreamContexts, streamMarkup } from '../../public/js/dynamic-stream.js';
import { workflowProjectHref } from '../../public/js/project-route.js';
import { readRoute, detailPresentation, parentRoute } from '../../public/js/detail-navigation.js';
import { workflowTrackTravel, trackProgress } from '../../public/js/workflow-canvas.js';
import { workflowBackground } from '../../public/js/workflow-backgrounds.js';

function fixture(count) {
  const data = emptyPersonalWorkspace();
  for (let i = 1; i <= count; i++)
    createPersonalProject(
      data,
      {
        name: '项目 & <' + i + '>',
        category: '个人项目',
        description: '原始需求 #' + i,
        owner: '本人',
      },
      '2026-12-13T01:00:00.000Z',
      'item-' + i
    );
  return data;
}
const render = (data, search = '') => renderPage(data, ['workflows'], new URLSearchParams(search));

for (const count of [1, 4, 6, 10, 25]) {
  test(count + ' project cards keep one accessible link per ID and one inert round reader', () => {
    const data = fixture(count),
      before = structuredClone(data);
    for (const selected of new Set([1, Math.ceil(count / 2), count])) {
      const id = 'item-' + selected;
      const [main, reader, ...others] = render(data, 'project=' + id).split('<template data-workflow-case>');
      assert.equal(others.length, 0);
      const cards = Array.from(
        main.matchAll(/<article [^>]*data-workflow-card="([^"]+)"[\s\S]*?<\/article>/g)
      );
      assert.deepEqual(
        cards.map((row) => row[1]),
        data.projects.map((p) => p.id)
      );
      for (const [index, [card, pid]] of cards.entries()) {
        const active = pid === id;
        assert.ok(card.includes('data-workflow-current="' + active + '"'));
        assert.ok(
          card.includes('data-workflow-bg-src="' + workflowBackground(data.projects[index], index).src + '"')
        );
        assert.equal((card.match(/aria-current="step"/g) || []).length, 1);
        assert.equal((card.match(/data-step-state=/g) || []).length, 3);
        assert.equal(
          (card.match(/aria-haspopup="dialog" aria-controls="workflow-case-dialog"/g) || []).length,
          1
        );
        const href = card.match(/href="([^"]+)"/)[1];
        assert.equal(href, workflowProjectHref(pid));
        assert.equal(detailPresentation(readRoute(href)), 'case');
        assert.equal(parentRoute(readRoute(href)), '#/workflows');
        assert.ok(card.includes('项目 &amp; &lt;' + (index + 1) + '&gt;'));
      }
      assert.doesNotMatch(main, /<form\b|data-action="round-start"|<script\b/);
      assert.ok(reader.includes('data-project="' + id + '" data-step="rounds"'));
      assert.ok(reader.includes('data-noor-route="#/projects/' + id + '"'));
      assert.ok(reader.includes('/connect/?from=workflow&amp;projectId=' + id + '"'));
      assert.equal((reader.match(/class="round-project round-project-workflow"/g) || []).length, 1);
    }
    assert.deepEqual(data, before);
  });
  test(count + ' projects follow the requested ID through reorder, deletion and stale pagination', () => {
    const data = fixture(count),
      q = 'project=item-1&density=compact&page=9&pageSize=4';
    data.projects.reverse();
    const html = render(data, q);
    assert.equal((html.match(/data-workflow-card=/g) || []).length, count);
    assert.match(html, /data-workflow-card="item-1"[^>]*data-workflow-current="true"/);
    assert.match(html, /<template data-workflow-case><article[^>]*data-project="item-1"/);
    data.projects.pop();
    const after = render(data, q);
    assert.doesNotMatch(after, /data-workflow-current="true"|<template data-workflow-case>/);
    assert.match(after, count === 1 ? /暂无项目运行/ : /未找到指定项目/);
  });
}
for (const [width, height] of [
  [320, 568],
  [390, 844],
  [844, 390],
  [1440, 900],
]) {
  test(width + '×' + height + ' viewport keeps all 25 card stops reachable in both directions', () => {
    const data = fixture(25),
      top = height * 3 + 0.37,
      span = workflowTrackTravel(data.projects.length, height);
    const ids = Array.from(render(data).matchAll(/data-workflow-card="([^"]+)"/g), (row) => row[1]);
    for (const i of [...ids.keys(), ...Array.from(ids.keys()).reverse()]) {
      const offset = top + (span * i) / (ids.length - 1);
      for (const delta of [-7, 0, 7])
        assert.equal(
          ids[trackProgress(Math.round(offset) + delta, top, span, ids.length)],
          data.projects[i].id
        );
      if (i > 0)
        assert.ok(Math.abs(trackProgress(offset - span / 48, top, span, ids.length) - (i - 0.5)) < 1e-8);
    }
    assert.equal(trackProgress(top - 1000, top, span, ids.length), 0);
    assert.equal(trackProgress(top + span + 1000, top, span, ids.length), 24);
  });
}
test('the workflow stage, opening and downstream library survive a zero to multiple to zero refresh', (t) => {
  resetStreamContexts();
  t.after(resetStreamContexts);
  let initial;
  for (const count of [0, 1, 10, 25, 1, 0]) {
    const data = fixture(count),
      before = structuredClone(data);
    const html = streamMarkup(data, ['workflows'], new URLSearchParams(), renderPage, overview);
    const chapter = html
      .split('id="chapter-workflows"')[1]
      .split('</section><section class="dynamic-chapter')[0];
    const intro = chapter.match(/<header class="workflow-intro"[\s\S]*?<\/header>/)[0];
    initial ??= intro;
    assert.equal(intro, initial);
    assert.match(chapter, /data-workflow-cases><div class="workflow-cases-stage">/);
    assert.equal((chapter.match(/data-workflow-card=/g) || []).length, count);
    assert.equal((chapter.match(/data-workflow-current="true"/g) || []).length, count ? 1 : 0);
    if (!count) assert.match(chapter, /暂无项目运行/);
    assert.ok(html.indexOf('id="chapter-library"') > html.indexOf('id="chapter-workflows"'));
    assert.deepEqual(data, before);
  }
});
