// Exercise the actual modal mounted by the workflow rail, including touch input.
const assert = require('node:assert/strict');

function sampleWorkflow() {
  const frames = [];
  const dialog = document.getElementById('workflow-case-dialog');
  let pending = 0;
  function sample() {
    const phase = dialog.dataset.phase;
    if (phase === 'opening' || phase === 'closing') {
      const style = getComputedStyle(dialog);
      const rail = document.querySelector('#chapter-workflows .workflow-scene-background .is-active img');
      const scene = dialog.querySelector('.round-scene');
      const framing = scene && rail ? {
        railTop:rail.getBoundingClientRect().top,
        sceneTop:scene.getBoundingClientRect().top,
        offset:parseFloat(getComputedStyle(scene).getPropertyValue('--workflow-case-scene-y')),
      } : null;
      frames.push({phase, mask:style.clipPath, opacity:Number(style.opacity), framing, t:performance.now()});
    }
    pending = requestAnimationFrame(sample);
  }
  sample();
  window.stopWorkflowSample = () => { cancelAnimationFrame(pending); return frames; };
}

async function checkWorkflow(page, url, {touch, reduced = false}) {
  await page.emulateMedia({reducedMotion:reduced ? 'reduce' : 'no-preference'});
  await page.goto(new URL('#workflows',url).href,{waitUntil:'domcontentloaded'});
  const rail = page.locator('#chapter-workflows');
  await rail.locator('[data-workflow-card]').first().waitFor({state:'attached'});
  await page.waitForFunction(() => document.querySelector('#workflow-case-dialog'));
  const track = rail.locator('.workflow-cases-space');
  await page.waitForFunction(() => document.querySelector('#chapter-workflows')?.dataset.workflowMotion);
  if (!touch) {
    await page.mouse.move(40,120);
    await page.mouse.wheel(0,2);
  }
  await track.evaluate(n => scrollBy({top:n.getBoundingClientRect().top+.5,behavior:'instant'}));
  if (reduced) {
    await page.waitForFunction(() => document.querySelector('#chapter-workflows').dataset.workflowMotion === 'static');
  } else {
    await page.waitForFunction(() => {
      const chapter = document.querySelector('#chapter-workflows');
      return chapter?.dataset.workflowReady === 'true' && chapter.hasAttribute('data-workflow-settled');
    }, null, {timeout:30000});
  }
  const card = reduced ? rail.locator('[data-workflow-card]').first() :
    rail.locator('[data-workflow-card][data-workflow-current="true"]');
  if (reduced) await card.evaluate(n => n.scrollIntoView({block:'center',behavior:'instant'}));
  await card.waitFor({state:'visible'});
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => window.scrollBy({top:-28,behavior:'instant'}));
  // Wait for input and layout to settle before recording the actual point of entry.
  await page.waitForTimeout(420);
  const pick = await card.getAttribute('data-workflow-card');
  const viewport = await page.evaluate(() => ({y:scrollY,w:innerWidth,h:innerHeight}));
  const hit = await card.boundingBox();
  assert.ok(hit && hit.width>0 && hit.height>0, 'Visible workflow card');
  const x = Math.round(hit.x + hit.width*.63), y = Math.round(hit.y + hit.height*.48);
  assert.ok(y>0 && y<viewport.h && x>0 && x<viewport.w, 'Card is visible at the recorded entry position');
  const hitProject = await page.evaluate(({x,y}) =>
    document.elementFromPoint(x,y)?.closest('[data-workflow-card]')?.dataset.workflowCard, {x,y});
  assert.equal(hitProject,pick,'The input point must hit the visible card');
  await page.evaluate(sampleWorkflow);
  if (touch) await page.touchscreen.tap(x,y); else await page.mouse.click(x,y);
  await page.waitForFunction(() => document.querySelector('#workflow-case-dialog[open]')?.dataset.phase === 'open');
  assert.equal(await page.evaluate(() => new URLSearchParams(location.hash.split('?')[1]).get('project')),pick);
  const close = page.locator('#workflow-case-dialog .workflow-dial');
  if (touch) await close.tap(); else await close.click();
  await page.waitForFunction(() => !document.querySelector('#workflow-case-dialog[open]') && location.hash==='#/workflows');
  const frames = await page.evaluate(() => window.stopWorkflowSample());
  for (const keyboard of [false,true]) {
    await page.evaluate(({keyboard}) => {
      const chapter = document.querySelector('#chapter-workflows');
      window.returnInput = null;
      const wheel = new WheelEvent('wheel',{deltaY:16,bubbles:true,cancelable:true});
      const move = new Event('touchmove',{bubbles:true,cancelable:true});
      chapter.dispatchEvent(wheel);chapter.dispatchEvent(move);
      const blocked = wheel.defaultPrevented && move.defaultPrevented;
      window.addEventListener(keyboard?'keydown':'pointerdown', () => {
        window.returnInput = {blocked,held:chapter.hasAttribute('data-workflow-render-held'),
          idle:document.querySelector('#workflow-case-dialog').dataset.phase==='idle',y:scrollY};
      }, {once:true,capture:true});
    }, {keyboard});
    if (keyboard) await page.keyboard.press('Enter');
    else if (touch) await page.touchscreen.tap(x,y);
    else await page.mouse.click(x,y);
    const press = await page.evaluate(() => window.returnInput);
    assert.deepEqual(press,{blocked:true,held:true,idle:true,y:viewport.y},
      'A fresh press must land on the returned card while its wheel and touch tail is still contained');
    await page.waitForFunction(() => document.querySelector('#workflow-case-dialog[open]')?.dataset.phase==='open');
    assert.equal(await page.evaluate(() => new URLSearchParams(location.hash.split('?')[1]).get('project')),pick);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('#workflow-case-dialog[open]') && location.hash==='#/workflows');
  }
  await page.waitForTimeout(500);
  assert.equal(await page.evaluate(() => scrollY), viewport.y, 'Exact workflow entry position after return');
  if (!reduced) {
    assert.equal(await rail.locator('[data-workflow-current="true"]').getAttribute('data-workflow-card'),pick);
  }
  const counts = {};
  for (const phase of ['opening','closing']) {
    const part = frames.filter(f => f.phase===phase);
    const masks = new Set(part.filter(f => f.mask.startsWith('polygon(')).map(f=>f.mask));
    if (reduced) assert.equal(masks.size,0,'Reduced motion should settle immediately');
    else {
      assert.ok(masks.size>=2,phase+' must show a moving mask over the actual workflow modal');
      assert.ok(part.every(f => f.opacity===1),phase+' must preserve opaque glyphs throughout the wipe');
      const scenery = part.flatMap(f => f.framing ? [f.framing] : []);
      assert.ok(scenery.some(({railTop,sceneTop}) => Math.abs(railTop-sceneTop) >= 20),
        phase+' must exercise a partially scrolled rail');
      for (const {railTop,sceneTop,offset} of scenery) {
        assert.ok(Math.abs(sceneTop+offset-railTop)<.1,phase+' must keep the same photographic frame as the rail');
      }
    }
    counts[phase]=masks.size;
  }
  return {viewport,project:pick,reduced,masks:counts};
}

module.exports = {checkWorkflow};
if (require.main === module) {
  const browsers = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
  const engine = process.env.BROWSER || 'chromium';
  const base = process.env.PREVIEW_URL || 'http://127.0.0.1:4173/';
  (async() => {
    const browser = await browsers[engine].launch({
      channel:process.env.BROWSER_CHANNEL || undefined,executablePath:process.env.BROWSER_EXECUTABLE || undefined,
    });
    try {
      for (const [width,height] of [[1440,900],[390,844]]) {
        for (const reduced of [false,true]) {
          const ctx = await browser.newContext({viewport:{width,height},isMobile:width===390,hasTouch:width===390});
          try { console.log(JSON.stringify(await checkWorkflow(await ctx.newPage(),base,{touch:width===390,reduced}))); }
          finally { await ctx.close(); }
        }
      }
    } finally { await browser.close(); }
  })().catch(error => {console.error(error);process.exitCode=1;});
}
