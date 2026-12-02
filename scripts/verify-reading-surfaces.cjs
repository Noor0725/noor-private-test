// Read-only browser regression against a populated showcase or preview.
const assert = require('node:assert/strict');
const {chromium, webkit} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = new URL(process.env.PREVIEW_URL || 'http://127.0.0.1:4173/');
const engine = process.env.BROWSER || 'chromium';

// Read computed compositor masks while the transition is running. A route
// change, or an animation name without a moving edge, is insufficient.
function observeCurtain() {
  if (!document.documentElement) {
    document.addEventListener('DOMContentLoaded', observeCurtain, {once:true});
    return;
  }
  const samples = {enter:new Set(), return:new Set()};
  window.readCurtain = () => ({
    reduced: matchMedia('(prefers-reduced-motion:reduce)').matches || document.documentElement.dataset.reducedMotion === 'true',
    enter:samples.enter.size, return:samples.return.size,
  });
  let pending = 0;
  function sample() {
    pending = 0;
    const root = document.documentElement, direction = root.dataset.curtainDirection;
    if (!direction) return;
    const fallback = document.querySelector('.reference-page-transition:not([hidden]) .reference-page-transition-sheet');
    const frame = fallback ? getComputedStyle(fallback) :
      getComputedStyle(root, direction === 'enter' ? '::view-transition-new(root)' : '::view-transition-old(root)');
    if ((fallback || frame.animationName === 'noor-curtain-'+direction) && frame.clipPath.startsWith('polygon('))
      samples[direction].add(frame.clipPath);
    pending = requestAnimationFrame(sample);
  }
  new MutationObserver(() => {
    if (!pending) pending = requestAnimationFrame(sample);
  }).observe(document.documentElement, {attributes:true, attributeFilter:['data-curtain-direction']});
  window.addEventListener('pointerdown', () => { window.lastPressY = scrollY; }, true);
}

async function verifyCurtain(page, chapter) {
  const motion = await page.evaluate(() => window.readCurtain());
  if (motion.reduced) assert.equal(motion.enter+motion.return, 0);
  else assert.ok(motion.enter > 1 && motion.return > 1, chapter+' curtain did not travel in both directions');
}

async function checkArchive(page, phone) {
  await page.goto(new URL('#/library', base).href, {waitUntil:'domcontentloaded'});
  const shelf = page.locator('#chapter-library .archive-shelf').first();
  await shelf.waitFor({state:'visible'});
  await shelf.evaluate(node => node.scrollIntoView({block:'center',behavior:'instant'}));
  if (phone) await shelf.tap(); else await shelf.click();
  await page.locator('#detail-page .library-loop').waitFor();
  await page.waitForFunction(() => !document.documentElement.dataset.pageTransition);
  const before = await page.evaluate(() => window.lastPressY);
  const back = page.locator('#detail-page .archive-back');
  if (phone) await back.tap(); else await back.click();
  await page.waitForFunction(() => !document.documentElement.dataset.detailPage && !document.documentElement.dataset.pageTransition);
  await page.waitForTimeout(800);
  assert.ok(Math.abs((await page.evaluate(() => scrollY))-before) < 1, 'Library return moved the atlas');
  await verifyCurtain(page, 'Library');
}

async function projectList(page) {
  await page.goto(new URL('#/projects', base).href, {waitUntil: 'domcontentloaded'});
  const rows = page.locator('.bt-project');
  await rows.first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => Math.abs(document.querySelector('#chapter-projects').getBoundingClientRect().top) < 2);
  return rows;
}

async function checkSize(browser, width) {
  const phone = width === 390;
  const context = await browser.newContext({
    viewport: {width, height: phone ? 844 : 900}, isMobile: phone, hasTouch: phone,
  });
  try {
    const page = await context.newPage();
    await page.addInitScript(observeCurtain);
    const rows = await projectList(page);
    const count = Math.min(5, await rows.count());
    assert.ok(count >= 2, 'Browser acceptance needs at least two project photos');
    const fills = new Map(), panelFills = new Set(), heights = new Set();
    for (let index = 0; index < count; index++) {
      const row = rows.nth(index);
      const id = await row.getAttribute('data-project-id');
      const activate = () => phone ? row.tap() : row.hover();
      if (await row.evaluate(n => !n.classList.contains('is-hovered'))) await activate();
      await page.waitForFunction(id => {
        const source = document.querySelector('.bt-photo-crossfade img.is-active');
        return source?.dataset.bgProject === id && source.naturalWidth > 0;
      }, id);
      const band = page.locator('.bt-hover-band');
      await page.waitForFunction(() => {
        const bar = document.querySelector('.bt-hover-band');
        const row = document.querySelector('.bt-project.is-hovered');
        if (!bar || !row) return false;
        const visual = bar.getBoundingClientRect();
        const tallest = [...row.children].map(el => el.getBoundingClientRect()).sort((a,b) => b.height-a.height)[0];
        return Math.abs(tallest.top-visual.top-4) < .6 && Math.abs(visual.bottom-tallest.bottom-4) < .6;
      });
      const metrics = await band.evaluate(n => ({
        height: n.getBoundingClientRect().height, fill: getComputedStyle(n).backgroundColor,
      }));
      heights.add(Math.round(metrics.height)); fills.set(id, metrics.fill);
      if (phone) await row.tap(); else await row.click();
      await page.waitForFunction(() => !document.documentElement.dataset.pageTransition &&
        document.querySelector('#detail-page .round-project')?.style.getPropertyValue('--round-scene-rgb'));
      const before = await page.evaluate(() => window.lastPressY);
      const detail = await page.locator('#detail-page .round-project').evaluate(project => {
        const panel = getComputedStyle(project.querySelector('.round-overview'));
        const notes = [...project.querySelectorAll('.round-file-copy small')].map(note => ({
          gap: note.getBoundingClientRect().top - note.previousElementSibling.getBoundingClientRect().bottom,
          font: getComputedStyle(note).fontSize,
        }));
        return {fill: panel.backgroundColor, radius: panel.borderRadius, notes};
      });
      assert.equal(detail.radius, '14px'); panelFills.add(detail.fill);
      for (const note of detail.notes) {
        assert.ok(Math.abs(note.gap-2) < .5); assert.equal(note.font,'12px');
      }
      await page.locator('.round-back').click();
      await page.waitForFunction(() => !document.documentElement.dataset.detailPage && !document.documentElement.dataset.pageTransition);
      await page.waitForTimeout(800); // Include delayed focus, font and image restoration.
      assert.ok(Math.abs((await page.evaluate(() => scrollY))-before) < 1, 'Project return moved the list');
    }
    assert.ok(new Set(fills.values()).size > 1, 'List strip lost its photographic color');
    assert.ok(panelFills.size > 1, 'Project panels lost their photographic color');
    await verifyCurtain(page, 'Projects');
    await checkArchive(page, phone);
    console.log(JSON.stringify({engine,width,projects:count,stripHeights:[...heights],panelColors:[...panelFills]}));
  } finally { await context.close(); }
}

(async () => {
  const browser = await ({chromium,webkit}[engine]).launch({
    executablePath: process.env.BROWSER_EXECUTABLE || undefined,
    channel: process.env.BROWSER_CHANNEL || undefined,
  });
  try { for (const width of [1440,390]) await checkSize(browser,width); }
  finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode=1; });
