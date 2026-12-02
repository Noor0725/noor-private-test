// Optional browser acceptance runner. Supply an installed Playwright/browser.
const {chromium,webkit}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const base=process.env.PREVIEW_URL||'http://127.0.0.1:4173/';
const dir=process.env.EVIDENCE_DIR||'qa/project-background-transform';
const safari=process.env.BROWSER==='webkit';
fs.mkdirSync(dir,{recursive:true});
(async()=>{
 const browser=await (safari?webkit:chromium).launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined});
 const result={base,engine:safari?'WebKit':'Chromium',checks:[],errors:[],sizes:[]};
 for(const mobile of (safari?[true]:[false,true])){
  const width=mobile?390:1440,height=mobile?844:900;
  const context=await browser.newContext({viewport:{width,height},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1});
  const page=await context.newPage();
  page.on('pageerror',e=>result.errors.push(e.message));
  const go=async(hash='#/projects')=>{await page.goto(base+hash,{waitUntil:'domcontentloaded'});await page.waitForSelector('.bt-project');await page.waitForTimeout(1200);if(await page.locator('[data-stream-menu]').getAttribute('aria-expanded')==='true')await page.locator('[data-stream-menu]').click();};
  const shot=name=>page.screenshot({path:`${dir}/${width}-${name}.png`});
  const rowEdge=async(index)=>{const row=page.locator('.bt-project').nth(index),rect=await row.boundingBox();return {row,position:{x:rect.width-3,y:rect.height/2}};};
  const activate=async(index)=>{const {row,position}=await rowEdge(index);await (mobile?row.tap({position}):row.hover({position}));await page.waitForTimeout(950);};
  const blank=async()=>{const rect=await page.locator('.bt-project').first().boundingBox();await (mobile?page.touchscreen.tap(width-5,rect.y-16):page.mouse.move(width-5,rect.y-16));};
  const openFilters=async()=>{
   if(await page.locator('[data-stream-menu]').getAttribute('aria-expanded')!=='true')await page.locator('[data-stream-menu]').click();
   if(await page.locator('[data-project-filter-toggle]').getAttribute('aria-expanded')!=='true')await page.locator('[data-project-filter-toggle]').click();
   await page.locator('[data-project-filter-panel]').waitFor({state:'visible'});
  };
  const restored=async()=>{await page.waitForTimeout(450);assert.equal(await page.locator('.bt-home.is-active').count(),0);assert.equal(await page.locator('.bt-home-base').evaluate(n=>getComputedStyle(n).opacity),'1');};
  await go();
  const metrics=await page.locator('#chapter-projects').evaluate(section=>{
   const title=section.querySelector('.demo-english'),row=section.querySelector('.bt-project'),band=section.querySelector('.bt-hover-band'),bg=section.querySelector('.bt-home-bg');
   const type=getComputedStyle(title),bar=getComputedStyle(band);
   return {heading:{text:title.textContent,size:type.fontSize,family:type.fontFamily,color:type.color,rect:title.getBoundingClientRect().toJSON()},rowFont:getComputedStyle(row).fontSize,band:{height:bar.height,display:bar.display,blend:bar.mixBlendMode,filter:bar.backdropFilter||bar.webkitBackdropFilter,color:bar.backgroundColor,transition:bar.transitionDuration},background:bg.getBoundingClientRect().toJSON(),images:[...bg.querySelectorAll('img')].map(i=>({src:i.getAttribute('src'),loaded:i.complete&&i.naturalWidth>0})),veil:getComputedStyle(bg.querySelector('.bt-home-bg-veil')).backgroundColor};
  });
  assert.equal(metrics.heading.text,'PROJECTS');assert(Math.abs(parseFloat(metrics.heading.size)-(mobile?46.8:83.52))<0.001);assert(metrics.heading.family.includes('Cosmic Solace'));
  const heading=page.locator('#chapter-projects > .demo-heading');
  assert.deepEqual(await heading.locator('.demo-eyebrow span').allTextContents(),['02 / 08','PROJECTS FOR A BIGGER TOMORROW']);
  assert.deepEqual(await heading.locator('.demo-title > *').evaluateAll(items=>items.map(n=>n.classList.contains('demo-english')?'title':'eyebrow')),['title','eyebrow']);assert.equal(await heading.locator('.demo-title > *').count(),2);assert.equal(await heading.locator('h2,.demo-description').count(),0);
  assert.equal(await page.locator('#stream-title-projects').getAttribute('role'),'heading');
  assert.equal(await page.locator('.bt-project a,.bt-project button,.bt-project svg,.bt-project-trigger').count(),0);assert(!(await page.locator('.bt-projects').textContent()).includes('↗'));
  const bounds=await page.locator('.bt-project').first().boundingBox();assert(Math.abs(bounds.x)<1);assert(Math.abs(bounds.width-width)<1);
  assert.equal(metrics.rowFont,mobile?'12px':'15px');
  assert.notEqual(metrics.band.display,'none');
  assert.equal(metrics.veil,'rgba(0, 0, 0, 0.16)');
  const activeBand=async()=>page.locator('#chapter-projects').evaluate(section=>{
   const band=section.querySelector('.bt-hover-band'),rect=band.getBoundingClientRect();
   const row=section.querySelector('.bt-project.is-hovered');
   const text=[...row.children].map(node=>node.getBoundingClientRect()).sort((a,b)=>b.height-a.height)[0];
   return {above:text.top-rect.top,below:rect.bottom-text.bottom,fill:getComputedStyle(band).backgroundColor};
  });
  const checkFit=band=>{
   assert.ok(Math.abs(band.above-4)<.6&&Math.abs(band.below-4)<.6,JSON.stringify(band));
  };
  assert.equal(metrics.background.width,width);assert.equal(metrics.background.height,height);assert(metrics.images.every(i=>i.loaded));assert.equal(metrics.images[0].src,'/assets/projects/revelation/scene-03.jpg');
  assert.deepEqual(metrics.images.slice(1).map(i=>i.src),['/assets/projects/revelation/clean-01.png','/assets/projects/revelation/clean-02.jpg','/assets/projects/revelation/clean-03.jpg','/assets/projects/revelation/clean-04.png','/assets/projects/revelation/clean-05.png','/assets/projects/revelation/clean-06.png']);assert.equal(await page.locator('.project-transform-tools').count(),0);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  result.sizes.push({width,height,...metrics});await shot('idle');
  await activate(0);assert.equal(await page.locator('.bt-project.is-hovered').getAttribute('data-project-id'),await page.locator('.bt-project').first().getAttribute('data-project-id'));assert.equal(new URL(page.url()).hash,'#/projects');await shot('warm');const firstBand=await activeBand();checkFit(firstBand);
  if(!mobile){
   const rect=await page.locator('.bt-project').first().boundingBox(),x=rect.x+rect.width-3,y=rect.y+rect.height/2;
   const initial=await page.locator('.bt-project').first().getAttribute('data-project-id');
   for(const delta of [10,10,10,10,10,10,10,5]){await page.mouse.wheel(0,delta);await page.waitForTimeout(45);assert.equal(await page.locator('.bt-home-bg img[data-bg-project].is-active').getAttribute('data-bg-project'),initial,'stationary pointer must not switch during scrolling');}
   await page.waitForTimeout(400);
   const underPointer=await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('.bt-project')?.dataset.projectId||null,{x,y});
   const current=await page.locator('.bt-home-bg img[data-bg-project].is-active').count()?await page.locator('.bt-home-bg img[data-bg-project].is-active').getAttribute('data-bg-project'):null;
   assert.equal(current,underPointer,'scroll end selects the row under the pointer');
   await page.locator('.bt-project').nth(1).hover();assert.equal(await page.locator('.bt-home-bg img[data-bg-project].is-active').getAttribute('data-bg-project'),await page.locator('.bt-project').nth(1).getAttribute('data-project-id'),'moving the mouse updates immediately');
   await go();
  }
  await activate(1);assert.equal(await page.locator('.bt-home-bg img[data-bg-project].is-active').getAttribute('src'),'/assets/projects/revelation/clean-02.jpg');await shot('cool');const nextBand=await activeBand();checkFit(nextBand);assert.notEqual(firstBand.fill,nextBand.fill);
  await blank();await restored();await shot('reset');
  await activate(0);const destination=await page.locator('.bt-project').first().getAttribute('data-noor-route');
  const edge=await rowEdge(0);await (mobile?edge.row.tap({position:edge.position}):edge.row.click({position:edge.position}));
  await page.waitForSelector('.night-detail-view');assert.equal(new URL(page.url()).hash,destination);assert.equal(await page.locator('.bt-home.is-active').count(),0);
  await shot('detail');await page.goBack();await page.waitForSelector('.bt-project');await page.waitForTimeout(600);
  if(mobile){await blank();await page.locator('.bt-project-title').first().tap();assert.equal(await page.locator('.night-detail-view').count(),0);assert.equal(await page.locator('.bt-project.is-hovered').count(),1);await page.locator('.bt-project-client').first().tap();await page.waitForSelector('.night-detail-view');await go();}
  else {await page.locator('.bt-project').first().focus();await page.locator('.bt-project').first().press('Enter');await page.waitForSelector('.night-detail-view');await go();}
  result.checks.push(`${width}: only eyebrow/PROJECTS title, no arrows or nested actions, viewport-wide row hit area, ${mobile?'first tap previews / second tap opens (edge, name and description)':'hover previews / whole-row click and keyboard Enter open'}, blank restores, back navigation, photo-derived strip at four pixels from the text`);
  await openFilters();await page.waitForTimeout(600);await shot('filters');
  await page.locator('[data-project-filter-panel] select[name=category]').selectOption('文案');
  await page.waitForFunction(()=>document.querySelectorAll('.bt-project').length===2);assert((await page.locator('.bt-project-title').allTextContents()).includes('操作手册'));
  await openFilters();await page.locator('[data-project-filter-panel] select[name=status]').selectOption('已归档');
  await page.waitForFunction(()=>document.querySelectorAll('.bt-project').length===1);assert.equal(await page.locator('.bt-project-title').textContent(),'品牌文案归档');
  await go();await openFilters();await page.locator('[data-project-filter-panel] input[name=q]').fill('NOOR');await page.locator('[data-project-filter-panel] input[name=q]').press('Enter');
  await page.waitForFunction(()=>document.querySelectorAll('.bt-project').length===1);assert.equal(await page.locator('.bt-project-title').textContent(),'NOOR 控制中心');
  await go();await openFilters();await page.locator('[data-project-filter-panel] [data-action=new-project]').click();await page.waitForFunction(()=>document.querySelector('#toast')?.textContent.includes('示例项目只读'));assert.equal(await page.locator('dialog[open]').count(),0);
  result.checks.push(`${width}: business type, status and search filters work; new-project action retains the existing anonymous read-only guard`);
  await go();await activate(0);await page.locator('#chapter-library').evaluate(n=>n.scrollIntoView({block:'start'}));await page.waitForTimeout(700);assert.equal(await page.locator('.bt-home.is-active').count(),0);assert.equal(await page.locator('.bt-home-bg').evaluate(n=>getComputedStyle(n).visibility),'hidden');assert.equal(await page.locator('[data-project-menu]').isVisible(),false);
  assert(await page.locator('#chapter-projects > .demo-heading').evaluate(el=>el.getBoundingClientRect().bottom<=0));
  result.checks.push(`${width}: detail navigation and leaving the project chapter clear the preview and project-only controls`);
  await context.close();
 }
 assert.deepEqual(result.errors,[]);fs.writeFileSync(`${dir}/verification.json`,JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));await browser.close();
})().catch(error=>{console.error(error);process.exit(1);});
