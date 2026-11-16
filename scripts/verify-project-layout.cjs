// Geometry acceptance for the project-only layout. No workspace data is written.
const {chromium,webkit}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const base=process.env.PREVIEW_URL||'http://127.0.0.1:4173/';
const dir=process.env.EVIDENCE_DIR||'qa/project-background-transform';
const safari=process.env.BROWSER==='webkit';
const close=(actual,expected,label)=>assert(Math.abs(actual-expected)<1,`${label}: ${actual} != ${expected}`);
(async()=>{
 const browser=await(safari?webkit:chromium).launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined});
 const result={base,engine:safari?'WebKit':'Chromium',cases:[],errors:[]};
 for(const width of(safari?[390]:[1440,390])){
  const mobile=width===390,context=await browser.newContext({viewport:{width,height:mobile?844:900},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1});
  const page=await context.newPage();page.on('pageerror',e=>result.errors.push(e.message));
  await page.goto(base+'#/projects',{waitUntil:'domcontentloaded'});await page.waitForSelector('.bt-project');await page.waitForTimeout(1200);await page.evaluate(()=>document.fonts.ready);
  for(const height of(mobile?[667,844,1000]:[700,900,1100])){
   await page.setViewportSize({width,height});
   for(const count of[6,2,1]){
    // Exercise intrinsic layout at several row counts without touching app records.
    await page.locator('.bt-projects > li').evaluateAll((rows,count)=>rows.forEach((row,i)=>{row.hidden=i>=count;}),count);
    await page.locator('#chapter-projects').evaluate(section=>section.scrollIntoView({block:'start',behavior:'instant'}));await page.waitForTimeout(350);
    const m=await page.locator('#chapter-projects').evaluate(section=>{
     const rect=node=>node.getBoundingClientRect().toJSON(),style=getComputedStyle(section);
     return {section:rect(section),heading:rect(section.querySelector('.demo-heading')),title:rect(section.querySelector('.demo-title')),list:rect(section.querySelector('.bt-projects')),nav:rect(document.querySelector('.stream-nav')),display:style.display,pad:parseFloat(style.paddingLeft),bottomPad:parseFloat(style.paddingBottom),overflow:document.documentElement.scrollWidth>innerWidth};
    });
    assert.equal(m.display,'grid');close(m.title.x,mobile?16:24,'source left padding');close(m.title.y-m.section.y,54,'heading top');
    close(m.nav.y,8,'unchanged navigation top');close(m.nav.height,38,'unchanged navigation height');close(m.nav.x,width-46,'unchanged navigation right');
    assert(m.title.y>=m.nav.bottom);assert(m.list.top>=m.title.bottom+m.pad-1);assert(!m.overflow);
    const center=(m.list.top+m.list.bottom)/2;
    const expected=mobile?(m.heading.bottom+m.section.bottom-m.bottomPad)/2:(m.section.top+m.section.bottom)/2;
    close(center,expected,mobile?'center below heading':'viewport center');
    assert(m.list.bottom<=m.section.bottom+1);assert(m.section.height>=height-1);
    result.cases.push({width,height,count,center,expected,...m});
   }
  }
  await context.close();
 }
 assert.deepEqual(result.errors,[]);fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(`${dir}/layout-${safari?'webkit':'chromium'}.json`,JSON.stringify(result,null,2));
 console.log(`${result.engine}: ${result.cases.length} viewport/row-count cases passed`);await browser.close();
})().catch(e=>{console.error(e);process.exit(1);});
