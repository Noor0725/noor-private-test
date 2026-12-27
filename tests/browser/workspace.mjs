import { launchBrowser, workflowOpened } from './preview.cjs';
import { readFileSync } from 'node:fs';
import { resolve, extname, sep } from 'node:path';
import assert from 'node:assert/strict';
import { setup } from '../../tests/upload/harness.mjs';
import worker from '../../dist-showcase/_worker.js';
import { CONNECT_TEXT_SCHEMA } from '../../lib/noor/connect-text.mjs';
import { BUSINESS_ORIGIN as origin } from '../../lib/noor/connect-auth.mjs';

// Exercise the built Worker, assets, CSP and a fresh in-memory DB. No route can fall through to the network.
const { env, sql } = setup();
sql.exec(CONNECT_TEXT_SCHEMA + readFileSync('drizzle/0101_agent_uploads.sql', 'utf8'));
// The upload feed batches SELECTs. The mutation harness batches INSERT/UPDATE statements.
env.NOOR_DB = {
  prepare: env.DB.prepare,
  batch: (queries) => Promise.all(queries.map((query) => query.all())),
};
env.NOOR_UPLOADS = env.BUCKET;
const root = resolve('dist-showcase');
const mime = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.html': 'text/html',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.json': 'application/json',
  '.mp4': 'video/mp4',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
};
const csp = readFileSync(root + '/_headers', 'utf8').match(/^  Content-Security-Policy: (.+)$/m)[1];
env.ASSETS = {
  fetch(request) {
    const path = decodeURIComponent(new URL(request.url).pathname);
    const file = resolve(root, '.' + (path.endsWith('/') ? path + 'index.html' : path));
    if (!file.startsWith(root + sep)) return new Response(null, { status: 400 });
    let body;
    try {
      body = readFileSync(file);
    } catch {
      return new Response(null, { status: 404 });
    }
    const headers = { 'Content-Type': mime[extname(file)] || 'application/octet-stream' };
    if (file === root + '/index.html') headers['Content-Security-Policy'] = csp;
    return new Response(body, { headers });
  },
};
let revision = 0;
async function command(action, args) {
  const body = JSON.stringify({ action, args, operationId: crypto.randomUUID(), expectedRevision: revision });
  const response = await worker.fetch(
    new Request(origin + '/api/noor/command', {
      method: 'POST',
      headers: { origin, 'Content-Type': 'application/json', 'X-Noor-Request': '1' },
      body,
    }),
    env
  );
  const payload = await response.json();
  assert.equal(response.status, 200, JSON.stringify(payload.error));
  revision = payload.revision;
  return payload.result;
}
const a = await command('projectCreate', {
  name: '城市街巷影像',
  category: '视频制作',
  description: '片尾字幕对照',
  owner: '本人',
});
const b = await command('projectCreate', {
  name: '课程图册',
  category: '课程作业',
  description: '课程图册含 PPT，校对课件。',
  owner: '本人',
});
const material = await command('sourceCreate', {
  name: '资料甲.md',
  source: '样本',
  content: '## 画面\n原始正文',
});
await command('referenceSave', {
  projectId: a.id,
  materialId: material.id,
  versionId: material.currentVersionId,
});
const output = await command('artifactCreate', {
  projectId: b.id,
  name: '版本记录.md',
  content: '版本正文',
  summary: '初稿',
});
const errors = [];
async function intercept(route) {
  const r = route.request(),
    url = new URL(r.url());
  if (url.origin !== origin) return route.abort();
  try {
    if (!['GET', 'HEAD'].includes(r.method()))
      throw Error('Unexpected browser write: ' + r.method() + ' ' + url.pathname);
    const res = await worker.fetch(
      new Request(r.url(), {
        method: r.method(),
        headers: r.headers(),
        body: r.postDataBuffer() || undefined,
      }),
      env
    );
    if (res.status >= 400 && url.pathname !== '/favicon.ico') errors.push([res.status, url.pathname]);
    await route.fulfill({
      status: res.status,
      headers: Object.fromEntries(res.headers),
      body: Buffer.from(await res.arrayBuffer()),
    });
  } catch (err) {
    if (!/closed|aborted|handled|canceled|cancelled/i.test(err.message)) errors.push(err.message);
    await route.abort().catch(() => {});
  }
}
async function verifyLateQueue(page, preview) {
  const isQueue = url => url.pathname === '/api/noor/connect/v1/state' && url.searchParams.get('view') === 'queue';
  let release;
  const hold = new Promise(resolve => { release = resolve; });
  await page.route(isQueue, async route => {
    await hold;
    await route.fallback();
  });
  const arriving = page.waitForRequest(request => isQueue(new URL(request.url())));
  const shelf = preview ? 'templates&category=slides' : 'sop&selected=sop-order';
  const action = preview ? 'copy-template' : 'copy-resource';
  try {
    await page.goto(origin + '/?cold=1#/library?view=files&shelf=' + shelf, {waitUntil: 'domcontentloaded'});
    await arriving;
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true, value: {writeText: async value => { window.fixtureCopy = value; }},
      });
    });
    const copy = page.locator('#detail-page [data-action="' + action + '"]').first();
    await copy.click();
    await page.waitForFunction(() => window.fixtureCopy && !!document.querySelector('#detail-page [data-copied]'));
    const button = await copy.elementHandle();
    const received = page.waitForResponse(response => isQueue(new URL(response.url())));
    release();
    await (await received).finished();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    assert.ok(await button.evaluate(el => el.isConnected && el.textContent === '已复制'), 'late queue replaced ' + action);
  } finally {
    release();
  }
}
const browser = await launchBrowser('chromium');
try {
  for (const [width, height, isMobile, motion] of [
    [1512, 982, false, 'reduce'],
    [390, 844, true, 'reduce'],
    [1366, 768, false, 'no-preference'],
  ]) {
    const context = await browser.newContext({
      viewport: { width, height },
      isMobile,
      hasTouch: isMobile,
      serviceWorkers: 'block',
      reducedMotion: motion,
    });
    await context.route('**/*', intercept);
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    page.on('pageerror', (e) => errors.push(e.stack?.slice(0, 380) || e.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error' && !/Failed to load resource/.test(msg.text()))
        errors.push(msg.text().slice(0, 220));
    });
    const uiText = async (selector) => {
      const families = await page.locator(selector).evaluateAll(nodes => nodes.map(n => getComputedStyle(n).fontFamily));
      assert.ok(families.length > 0, selector);
      for (const family of families) {
        assert.match(family, /ui-sans-serif/, selector);
        assert.doesNotMatch(family, /JetBrains|monospace/i, selector);
      }
    };
    const unwantedFonts = [], libraryFiles=[];
    page.on('request', r => {
      if (/\/library\/.*\.(?:pptx|pdf|png|jpg)$/.test(new URL(r.url()).pathname))libraryFiles.push(r.url());
      if (r.resourceType() === 'font' && /JetBrains/.test(r.url())) unwantedFonts.push(r.url());
    });
    const open = async (hash, selector) => {
      await page.goto(origin + '/' + hash, { waitUntil: 'domcontentloaded' });
      await page.locator(selector).first().waitFor({ state: 'attached' });
      await page.evaluate(() => document.fonts.ready);
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        'horizontal overflow at ' + width + ' ' + hash.split('?')[0]
      );
    };
    try {
      await open('#/overview', '[data-workflow-card]');
      const chapterIds = await page
        .locator('#route-view section.dynamic-chapter')
        .evaluateAll((nodes) => nodes.map((n) => n.dataset.chapter));
      assert.deepEqual(chapterIds, [
        'overview',
        'projects',
        'workflows',
        'activity',
        'artifacts',
        'library',
        'agents',
      ]);
      assert.equal(await page.locator('[data-workflow-card]').count(), 2);
      assert.equal(await page.locator('[data-bg-project]').count(), 2);
      assert.equal(await page.locator('#chapter-activity .activity-selected-still img').count(), 1);
      assert.equal(await page.locator('#chapter-artifacts .study-gallery img').count(), 2);
      assert.equal(await page.locator('#chapter-agents [data-agent-entry]').count(), 8);
      assert.equal(await page.locator('#chapter-agents [data-agent-entry] [data-noor-route]').count(), 8);
      assert.equal(await page.locator('#chapter-agents .reference-agent-primary:not([aria-hidden=true])').count(), 8);
      const geometry = await page.evaluate(() => {
        const rect = (selector) => document.querySelector(selector).getBoundingClientRect();
        return {
          sizes: [...document.querySelectorAll('#route-view section.dynamic-chapter')].map(
            (n) => n.getBoundingClientRect().width
          ),
          intro: rect('.workflow-intro').bottom,
          rail: rect('.workflow-cases-space').top,
          still: rect('#chapter-activity .activity-selected-still img').toJSON(),
          status: document.querySelector('#workspace-scope-bar [role=status]').hidden,
          font: getComputedStyle(document.querySelector('.workflow-card-steps li span:last-child'))
            .fontFamily,
        };
      });
      assert.ok(geometry.status);
      assert.ok(geometry.sizes.every((size) => size > 0 && size <= width + 1));
      assert.ok(geometry.rail >= geometry.intro - 1);
      assert.ok(geometry.still.width > 0 && geometry.still.height > 0);
      if (isMobile) assert.ok(Math.abs(geometry.still.width / geometry.still.height - 16 / 9) < 0.02);
      assert.match(geometry.font, /ui-sans-serif/);
      assert.match(await page.locator('.opening-focus-stats b').first().evaluate(n => getComputedStyle(n).fontFamily), /Analogue/);
      assert.match(await page.locator('#chapter-overview .chapter-hero-title').first().evaluate(n => getComputedStyle(n).fontFamily), /Cosmic Solace/);
      await open('#/workflows?project=' + a.id, '#workflow-case-dialog[open]');
      await page.waitForFunction(workflowOpened);
      assert.equal(
        (await page.locator('#workflow-case-dialog #workflow-case-title').textContent()).trim(),
        '城市街巷影像'
      );
      await page.keyboard.press('Escape');
      await page.locator('#workflow-case-dialog[open]').waitFor({ state: 'detached' });
      await open('#/projects/' + b.id, '#detail-page .round-project');
      assert.ok((await page.locator('#detail-page .round-heading').textContent()).includes('课程图册'));
      await uiText('#detail-page .round-id');
      await uiText('#detail-page .round-phase');
      assert.equal(await page.locator('#detail-page [data-compact-order]').count(),isMobile?1:0);
      if(isMobile){
        assert.equal(await page.locator('#detail-page .round-id').isVisible(),false);
        await page.locator('#detail-page [data-order-info] > summary').click();
        assert.ok(await page.locator('#detail-page .round-id').isVisible());
        await page.locator('#detail-page [data-order-info] > summary').click();
      }
      const centered=await page.locator('#toast').evaluate(node=>{
        node.textContent='本机接手 Round 01';
        node.hidden=false;
        const box=node.getBoundingClientRect();
        node.hidden=true;
        node.textContent='';
        return box.x+box.width/2-innerWidth/2;
      });
      assert.ok(Math.abs(centered)<1);
      await page.locator('#detail-page [data-action="round-start"]').click();
      const drawer=page.locator('#detail-dialog[open]');
      const sameSurface=async selector=>drawer.evaluate((element,source)=>{
        const panel=getComputedStyle(document.querySelector(source)),sheet=getComputedStyle(element);
        return panel.backgroundColor===sheet.backgroundColor&&panel.backdropFilter===sheet.backdropFilter&&
          element.scrollWidth<=element.clientWidth+1;
      },selector);
      assert.equal(await sameSurface('#detail-page .round-overview'),true);
      const stage=drawer.locator('[name=stage]'), mode=drawer.locator('[name=mode]');
      assert.equal(await stage.inputValue(),'sample');
      assert.equal(await stage.locator('option').count(),1);
      assert.equal(await mode.inputValue(),'auto');
      assert.equal(await mode.locator('option').count(),5);
      for(const choice of ['codex-peer','antigravity-peer','codex','antigravity','auto']){
        await mode.selectOption(choice);
        assert.equal(await mode.inputValue(),choice);
        assert.equal(await sameSurface('#detail-page .round-overview'),true);
      }
      assert.equal(await drawer.locator('[name=preview]').isChecked(),true);
      assert.equal(await drawer.locator('[name=preview]').isDisabled(),true);
      assert.match(await drawer.locator('output').textContent(),/约三页.*后半段/);
      await page.keyboard.press('Escape');
      await open('#/library?view=files&shelf=templates&selected=standard-pitch','#detail-page .night-material');
      await page.locator('#detail-page [data-action="use-template"]').click();
      assert.equal(await drawer.getAttribute('data-surface'),'library');
      assert.equal(await drawer.locator('[name=templateId]').inputValue(),'standard-pitch');
      await page.keyboard.press('Escape');
      // Reproduce a category switch, an atlas round trip, and the archived
      // few-item and full-list cases without changing any workspace records.
      const selectedRow = page.locator('.vloop__row[aria-selected=true]');
      const archiveRows = page.locator('.vloop__row');
      const atlasReady = async () => {
        await page.waitForFunction(() => {
          const cards = [...document.querySelectorAll('.archive-shelf')];
          const next = document.querySelector('#chapter-agents')?.getBoundingClientRect();
          if (!next || cards.length !== 3 || document.documentElement.dataset.pageTransition) return false;
          return cards.every(card => {
            const {left, top, bottom} = card.getBoundingClientRect();
            if (bottom > next.top + 1 || top < -1) return false;
            return bottom > innerHeight || card.contains(document.elementFromPoint(left + 40, bottom - 16));
          });
        });
      };
      const routeSettled = () => page.waitForFunction(() => !document.documentElement.dataset.pageTransition);
      await open('#/library', '.library-atlas');
      await atlasReady();
      await page.locator('.archive-categories [data-noor-route*="category=paper"]').click();
      await page.locator('.archive-categories [aria-pressed=true]').filter({hasText:'论文'}).waitFor();
      await atlasReady();
      await page.locator('.archive-shelf[data-noor-route*="shelf=templates"]').click();
      await selectedRow.waitFor({state:'visible'});
      await routeSettled();
      assert.equal(await archiveRows.count(), 1);
      assert.equal(await archiveRows.first().getAttribute('title'), null);
      const filter = page.locator('.library-loop [name=category]');
      assert.equal(await filter.inputValue(), 'paper');
      await filter.selectOption('slides');
      await page.waitForFunction(() => new Set(Array.from(document.querySelectorAll('.vloop__row'),row=>row.dataset.index)).size===11);
      await routeSettled();
      const second = page.locator('.vloop__row[data-index="1"][aria-hidden="false"]');
      const name = await second.innerText();
      if (!isMobile) {
        await second.hover();
        await page.waitForFunction(text=>document.querySelector('.archive-document h1')?.textContent===text,name);
      }
      const activeIndex=idx=>page.waitForFunction(value=>document.querySelector('.vloop__row[aria-selected=true]')?.dataset.index===value,idx);
      await second.click();
      await activeIndex('1');
      assert.equal(await selectedRow.innerText(), name);
      assert.equal(await page.locator('.archive-document h1').textContent(), name);
      await page.locator('#library-loop-list').press('End');
      await activeIndex('10');
      assert.equal(await selectedRow.getAttribute('data-index'), '10');
      assert.equal(await page.locator('.archive-document h1').textContent(), '财务报告 · 经营复盘');
      await selectedRow.click();
      await page.locator('.night-material [data-action=save-template]').click();
      await page.waitForFunction(()=>!document.querySelector('#detail-dialog').getAnimations().length);
      assert.ok(await drawer.evaluate(el=>{
        const box=el.getBoundingClientRect();
        return box.top>=0 && box.bottom<=innerHeight+1 && el.scrollWidth<=el.clientWidth+1;
      }));
      await page.keyboard.press('Escape');
      await page.locator('.noor-detail-nav [data-detail-return]').click();
      await selectedRow.waitFor();
      await activeIndex('10');
      assert.equal(await selectedRow.getAttribute('data-index'), '10');
      assert.equal(await page.locator('.archive-document h1').textContent(), '财务报告 · 经营复盘');
      await page.locator('.archive-back').click();
      await page.locator('.library-atlas').waitFor();
      await atlasReady();
      assert.equal(await page.locator('.archive-categories [aria-pressed=true]').innerText(), 'PPT');
      await open('#/library?view=files&shelf=all', '.vloop__row[aria-selected=true]');
      await routeSettled();
      assert.ok(await page.locator('.vloop-pager option').count() >= 10);
      assert.equal(await page.locator('.archive-tabs [aria-pressed=true]').innerText(), '全部');
      for(const [query,title] of [
        ['PPT制作','PPT 制作全流程'],['字号字体','Word 与 WPS 样式设置'],
        ['个人简历','学生自我介绍 · 面试竞聘'],['学校汇报','校内汇报 · 中小学报告'],
        ['财务报告','财务报告 · 经营复盘'],['创业路演','融资 BP · 路演'],
        ['公开课','公开课 · 课堂体验'],['创业 路演','融资 BP · 路演'],
        ['学校汇报','校内汇报 · 中小学报告'],['BP','融资 BP · 路演']
      ]){
        await page.locator('#archive-search').fill(query);
        await page.waitForFunction(t=>document.querySelector('.vloop__row[aria-selected=true]')?.getAttribute('aria-label')===t,title);
        assert.equal(await page.locator('.archive-document h1').textContent(),title);
        assert.equal(await page.locator('#archive-search').evaluate(el=>el.selectionStart),query.length);
      }
      await page.locator('.archive-clear').click();
      await page.waitForFunction(()=>document.querySelectorAll('.vloop-pager option').length>=10);
      await page.locator('.archive-tabs [data-noor-route*="shelf=prompt"]').click();
      await page.waitForFunction(()=>location.hash.includes('shelf=prompt')&&!document.documentElement.dataset.pageTransition);
      await page.locator('#archive-search').fill('文献综述');
      await page.waitForFunction(()=>document.querySelectorAll('.vloop__row').length===1 &&
        document.querySelector('.archive-document h1')?.textContent.includes('研究现状'));
      assert.equal(await page.locator('.archive-document h1').isVisible(), !isMobile);
      assert.equal(await selectedRow.getAttribute('aria-label'),await page.locator('.archive-document h1').textContent());
      if(isMobile)assert.ok(await selectedRow.locator('.vloop__basename').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      assert.equal(await page.locator('#archive-search').evaluate(el=>el.selectionStart),4);
      await page.locator('.archive-paper-actions [data-action=fill-prompt]').click();
      await drawer.locator('textarea[name=v0]').fill('复核示例');
      assert.ok((await drawer.locator('textarea[name=result]').inputValue()).includes('复核示例'));
      await page.keyboard.press('Escape');
      await page.locator('#library-prompt').waitFor({state:'detached'});
      await open('#/library?view=files&shelf=prompt&category=course&selected=prompt-course','.library-related [data-noor-route*="prompt-ppt-reference"]');
      await routeSettled();
      await page.locator('.library-related [data-noor-route*="prompt-ppt-reference"]').click();
      await page.waitForFunction(()=>location.hash.includes('selected=prompt-ppt-reference')&&!document.documentElement.dataset.pageTransition);
      await page.locator('.night-material [data-action=fill-prompt]').click();
      const reference=drawer.locator('#library-prompt');
      for(const [i,v] of ['课堂逐页单','本单教材','仅参考层级','保留校名'].entries())await reference.locator('[name=v'+i+']').fill(v);
      const text=await reference.locator('[name=result]').inputValue();
      assert.match(text,/课堂逐页单.*本单教材.*仅参考层级.*保留校名/s);
      assert.match(text,/不得复制参考页/);
      await page.keyboard.press('Escape');
      await reference.waitFor({state:'detached'});
      const viewExample=page.locator('.night-material [data-action=view-example]');
      await open('#/library?view=files&shelf=format&selected=format-simple','.night-material [data-action=view-example]');
      await routeSettled();
      assert.deepEqual(libraryFiles,[]);
      await viewExample.click();
      const proof=drawer.locator('.library-proof');
      await proof.locator('[data-proof=next]').click();
      await proof.locator('img').evaluate(img=>img.decode());
      assert.deepEqual(libraryFiles.map(u=>u.split('/').at(-1)),['zh-styles-73746f98-1.png','zh-styles-73746f98-2.png']);
      assert.equal(await proof.locator('output').textContent(),'2 / 6');
      assert.match(await proof.locator('img').getAttribute('alt'),/目录/);
      assert.ok(await proof.locator('[data-proof=next]').isEnabled());
      assert.ok(await proof.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().bottom<=innerHeight));
      await page.keyboard.press('Escape');
      await proof.waitFor({state:'detached'});
      await page.waitForFunction(()=>document.activeElement?.dataset.action==='view-example');
      await open('#/library?view=files&shelf=sop&selected=sop-ppt-check','.night-material [data-action=fill-inspection]');
      await routeSettled();
      const inspectButton=page.locator('.night-material [data-action=fill-inspection]');
      const inspectionForm=drawer.locator('#library-check');
      await inspectButton.click();
      await inspectionForm.locator('[name=version]').fill('演练 v1');
      await inspectionForm.locator('[name=state7]').selectOption('通过');
      await inspectionForm.locator('[name=note7]').fill('只打开文件，尚未放映');
      assert.equal(await inspectionForm.locator('[name=note7]').getAttribute('aria-invalid'),'true');
      assert.equal(await inspectionForm.locator('output').textContent(),'缺记录 1 项');
      await inspectionForm.locator('[name=note7]').fill('教室电脑 PowerPoint 2024，1 至 14 页全程放映，备查返回正常');
      assert.equal(await inspectionForm.locator('[name=note7]').getAttribute('aria-invalid'),'false');
      await inspectionForm.locator('[name=state6]').selectOption('返修');
      await inspectionForm.locator('[name=note6]').fill('首轮超时 32 秒');
      const record=await inspectionForm.locator('[name=result]').inputValue();
      assert.match(record,/需返修 1 项/);
      await page.keyboard.press('Escape');
      await inspectionForm.waitFor({state:'detached'});
      await inspectButton.click();
      await inspectionForm.locator('input[type=file]').setInputFiles({
        name:'验收记录.txt',mimeType:'text/plain',buffer:Buffer.from(record.replace('需返修 1 项','核验通过')),
      });
      await page.waitForFunction(()=>document.querySelector('#library-check output').textContent==='需返修 1 项');
      assert.equal(await inspectionForm.locator('[name=result]').inputValue(),record);
      await inspectionForm.locator('[name=version]').fill('演练 v2');
      assert.equal(await inspectionForm.locator('output').textContent(),'待核 14 / 14');
      assert.equal(await inspectionForm.locator('[name=note6]').inputValue(),'首轮超时 32 秒');
      await page.keyboard.press('Escape');
      await inspectionForm.waitFor({state:'detached'});
      await open('#/control','#control-screen [data-action="new-project"]');
      await uiText('#control-screen .cc-number');
      await page.locator('#control-screen [data-action="new-project"]').click();
      await uiText('#detail-dialog input, #detail-dialog select, #detail-dialog textarea');
      assert.equal(await sameSurface('#control-screen .cc-panel'),true);
      await page.waitForFunction(()=>!document.querySelector('#detail-dialog').getAnimations().length);
      const inspector=await drawer.evaluate(el=>{
        const box=el.getBoundingClientRect(),css=getComputedStyle(el);
        const fields=el.querySelector('.project-form-fields');
        const submit=el.querySelector('[type=submit]').getBoundingClientRect();
        return {insets:[box.top,innerWidth-box.right,innerHeight-box.bottom],radius:parseFloat(css.borderTopLeftRadius),
          width:box.width,over:fields.scrollWidth-fields.clientWidth,reachable:submit.bottom<=box.bottom};
      });
      assert.ok(inspector.width<=424 && inspector.radius>=14 && inspector.over<=1 && inspector.reachable);
      assert.ok(inspector.insets.every(n=>Math.abs(n-(isMobile?10:16))<1), JSON.stringify(inspector));
      assert.equal(await drawer.locator('[name=externalId]').isVisible(),false);
      await drawer.locator('[name=channel]').selectOption('qwj');
      assert.equal(await drawer.locator('[name=externalId]').isVisible(),true);
      await page.keyboard.press('Escape');
      await open('#/library?view=files&shelf=incoming', '#library-loop-list');
      await uiText('#library-loop-list');
      const box = page.locator('#library-loop-list');
      assert.equal(await box.getAttribute('tabindex'), '0');
      await box.getByText('资料甲', { exact: false }).first().waitFor({ state: 'attached' });
      assert.ok(await box.evaluate((el) => el.clientHeight > 0 && el.clientWidth > 0));
      await open(
        '#/library?selected=' + material.id + '&version=' + material.currentVersionId,
        '#detail-page .night-material-view'
      );
      await page
        .locator('#detail-page')
        .getByText('原始正文', { exact: false })
        .first()
        .waitFor({ state: 'attached' });
      await open('#/artifacts?selected=' + output.id + '&version=' + output.currentVersionId, '#detail-page');
      await page
        .locator('#detail-page')
        .getByText('版本正文', { exact: false })
        .first()
        .waitFor({ state: 'attached' });
      await open('#/agents?agent=CODEX', '#detail-page [data-agent-detail=CODEX]');
      await open('#/settings', '#chapter-settings:not([hidden])');
      assert.equal(await page.locator('#chapter-settings .dynamic-setting-card').count(), 3);
      await verifyLateQueue(page, isMobile);
      assert.deepEqual(unwantedFonts, []);
      console.log('Passed workspace routes and layout at ' + width + '×' + height + ' (' + motion + ')');
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
  sql.close();
  if (errors.length) console.error(errors.slice(0, 8));
}
assert.deepEqual(errors, []);
