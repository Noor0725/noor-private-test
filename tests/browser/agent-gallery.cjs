const {chromium} = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const base = process.env.PREVIEW_URL;
const seats = [
 ['GROK','Grok Bot','#181A20','#F3F4F6'], ['CODEX','Codex','#111E1A','#34D399'],
 ['ANTIGRAVITY','Antigravity','#111A2E','#60A5FA'], ['HERMES','Hermes','#1E1B13','#E5C158','自适应技能演进'],
 ['CLAUDE-CODE','Claude Code','#221814','#E58565','重型工程架构'], ['GEMINI','Gemini','#15182B','#7CACF8','长文脉络复盘'],
 ['DEEPSEEK','DeepSeek','#0F1D33','#4D7CFE','本土文稿与开题'], ['LOVABLE','Lovable','#22151D','#FF6B8B','视觉原型沙箱']
];
(async () => {
 const browser = await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true});
 const errors=[];
 const trace=async(page,step,id,expected)=>{
  if(!process.env.GALLERY_TRACE&&step!=='mismatch')return;
  const positions=await page.evaluate(id=>{
   const card=document.querySelector('#chapter-agents [data-agent-entry="'+id+'"]');
   const h=history.state?.noorPage;
   return {route:location.hash.split('?')[0],detail:document.documentElement.dataset.detailPage,
    seat:card?.dataset.agentEntry,top:card?.getBoundingClientRect().top,scroll:scrollY,
    anchor:h?.agentList,entry:h?.index,parent:h?.parent?.index,width:innerWidth};
  },id);
  console.log('POSITION',step,id,JSON.stringify({expected,...positions}));
 };
 for(const [width,height,mobile] of [[1440,900,false],[390,844,true]]) {
  const context=await browser.newContext({viewport:{width,height},isMobile:mobile,hasTouch:mobile});
  const page=await context.newPage();
  page.setDefaultTimeout(18000);
  try {
   await page.goto(base+'/#/overview',{waitUntil:'domcontentloaded'});
   const cards=page.locator('#chapter-agents [data-agent-entry]');
   await cards.first().waitFor({state:'attached'});
   const chapters=await page.locator('#route-view section[id^=chapter-]').evaluateAll(nodes=>nodes.filter(n=>!n.hidden && n.getBoundingClientRect().height>0 && !['fixed','absolute'].includes(getComputedStyle(n).position)).map(n=>n.id));
   console.log(width,chapters);
   assert.deepEqual(chapters.slice(-2),['chapter-library','chapter-agents']);
   await page.locator('#chapter-overview [data-action="open-control"]').click();
   const desk=page.locator('#control-screen');
   const connections=desk.locator('.cc-matrix [data-cc-agent] strong');
   await connections.first().waitFor();
   assert.deepEqual((await connections.allTextContents()).sort(),['Antigravity','Codex','Grok Bot'].sort());
   await desk.locator('[data-action="close-control"]').click();
   await desk.waitFor({state:'hidden'});
   const previous=page.locator('#chapter-library');
   await previous.scrollIntoViewIfNeeded();
   const bounds=await page.evaluate(()=>[innerWidth,innerHeight]);assert.deepEqual(bounds,[width,height]);
   const touchSession=mobile?await context.newCDPSession(page):null;
   let before=await page.evaluate(()=>scrollY);
   for(let n=0;n<32;n++){
    const r=await cards.first().boundingBox();
    if(r&&r.y<height-40&&r.y+r.height>5)break;
    const delta=r&&r.y<0?-height*.55:height*.62;
    if(!mobile)await page.mouse.wheel(0,Math.round(delta));
    else {
     const start=height*(delta>0?.8:.2),end=height*(delta>0?.24:.76);
     await touchSession.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:20,y:start}]});
     for(let step=1;step<=8;step++){
      await touchSession.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:20,y:start+(end-start)*step/8}]});
      await page.waitForTimeout(18);
     }
     await touchSession.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    }
    await page.waitForTimeout(80);
   }
   assert.notEqual(await page.evaluate(()=>scrollY),before,'wheel from library');
   const grid=await cards.evaluateAll(nodes=>nodes.map(n=>{
    const im=n.querySelector('.night-agent-image'),s=getComputedStyle(im),r=n.getBoundingClientRect();
    const link=n.querySelector('.reference-agent-primary');
    return {id:n.dataset.agentEntry,x:Math.round(r.x),y:Math.round(r.y),w:r.width,opacity:s.opacity,filter:s.filter,
     frame:[getComputedStyle(n).borderTopWidth,getComputedStyle(n).borderRadius,getComputedStyle(n).boxShadow,getComputedStyle(n).backdropFilter],
     name:link.textContent.trim(),label:link.getAttribute('aria-label'),portraitRadius:s.borderRadius,
     caption:n.querySelector('.night-agent-copy').textContent.trim()};
   }));
   console.log(width,JSON.stringify(grid));
   const backdrop=await page.locator('#chapter-agents').evaluate(n=>getComputedStyle(n).backgroundColor);
   assert.equal(backdrop,'rgb(20, 8, 9)');
   assert.deepEqual(grid.map(x=>x.id),seats.map(s=>s[0]));
   assert.equal(new Set(grid.map(x=>x.x)).size,mobile?2:4);
   assert.equal(new Set(grid.map(x=>x.y)).size,mobile?4:2);
   assert.equal(await page.locator('#chapter-agents details').count(),0);
   for(const [i,seat] of seats.entries()){
    assert.deepEqual(grid[i].frame,['0px','0px','none','none']);
    assert.equal(grid[i].portraitRadius,'14px');
    assert.equal(grid[i].name,seat[1]);
    assert.equal(grid[i].caption,String(i+1).padStart(2,'0')+seat[1]);
    assert.equal(Number(grid[i].opacity),i<3?1:.42);
    if(i<3)assert.equal(grid[i].filter,'none');
    else {assert.match(grid[i].filter,/saturate\(0\.55\).*brightness\(0\.76\)/);assert.equal(grid[i].label,'查看 '+seat[1]+' · '+seat[4]);}
   }
   await cards.first().scrollIntoViewIfNeeded();
   await page.screenshot({path:'evidence/gallery-'+width+'.png'});
   assert(await cards.evaluateAll(nodes=>nodes.every(n=>{const img=n.querySelector('img');return img.src.includes('/assets/v-')&&!img.hasAttribute('data-chapter-src');})));
   await page.waitForFunction(()=>[...document.querySelectorAll('#chapter-agents [data-agent-entry] img')].every(img=>img.complete&&img.naturalWidth>0));
   await page.locator('#chapter-agents .reference-agent-fan').screenshot({path:'evidence/grid-'+width+'.png'});
   for(const [index,[id,name,baseColor,accent]] of seats.entries()){
    try{
     const card=page.locator('#chapter-agents [data-agent-entry="'+id+'"]');
     const hit=card.locator('.reference-agent-hit').or(card.locator('.reference-agent-primary:not([aria-hidden=true])')).first();
     await hit.scrollIntoViewIfNeeded();
     await page.waitForFunction(id=>{const img=document.querySelector('#chapter-agents [data-agent-entry="'+id+'"] img');return img&&img.complete&&img.naturalWidth>0;},id);
     if(!mobile&&index>=3){
      await hit.hover();
      await page.waitForFunction(id=>getComputedStyle(document.querySelector('[data-agent-entry="'+id+'"] .night-agent-image')).opacity==='0.88',id);
      assert.equal(await card.locator('.night-agent-image').evaluate(n=>getComputedStyle(n).filter),'none');
      assert.notEqual(await card.locator('.night-agent-image').evaluate(n=>getComputedStyle(n).boxShadow),'none');
     }
     const before=(await card.boundingBox()).y;
     const pointer=page.evaluate(id=>new Promise(resolve=>{
      document.addEventListener('pointerdown',e=>{
       const seat=e.target.closest('[data-agent-entry]');
       resolve(seat?.dataset.agentEntry===id?seat.getBoundingClientRect().top:null);
      },{capture:true,once:true});
     }),id);
     if(mobile)await hit.tap();else await hit.click();
     const y=await pointer;assert.notEqual(y,null);
     if(process.env.GALLERY_TRACE)console.log('POINTER',width,id,before,y);
     await trace(page,'opened',id,y);
     // Fetching an active seat replaces the loading article, including its
     // ancestors inside the detail panel. Measure the mounted result.
     const detail=page.locator('#detail-page [data-agent-detail="'+id+'"][data-read-state]:not([data-read-state="loading"])');
     await detail.waitFor();
     assert.equal(await detail.locator('h2').innerText(),name);
     assert.equal(await detail.locator('.ad-person>.ad-state').innerText(),index<3?'实时在线':'通道预留 · 待接入');
     const metrics=await detail.locator('.ad-metrics dt').allTextContents();
     assert.deepEqual(metrics.slice(-2),['主力模型','思考强度']);
     assert.match(await detail.locator('.ad-spec-effort').innerText(),/^(LOW|MEDIUM|HIGH|XHIGH)$/);
     if(index<3)assert.equal(await detail.locator('.ad-identity > .ad-refresh').getAttribute('aria-label'),'刷新记录');
     const appearance=await detail.evaluate(el=>{
      const host=el.closest('#detail-page'),css=getComputedStyle(host),card=getComputedStyle(el.querySelector('.ad-progress'));
      return {base:css.getPropertyValue('--desk-base').trim().toUpperCase(),accent:css.getPropertyValue('--desk-accent').trim().toUpperCase(),
       head:getComputedStyle(el.querySelector('h2')).color,body:getComputedStyle(el.querySelector('.ad-role')).color,
       bg:css.backgroundImage,radius:card.borderRadius,stroke:card.borderTopWidth,overflow:document.documentElement.scrollWidth-innerWidth};
     });
     assert.equal(appearance.base,baseColor);assert.equal(appearance.accent,accent);
     assert.equal(appearance.head,'rgb(245, 247, 250)');assert.equal(appearance.body,'rgba(245, 247, 250, 0.85)');
     assert.equal(appearance.radius,'14px');assert.equal(appearance.stroke,'1px');assert(appearance.overflow<=1);
     const visible=await detail.innerText();assert.doesNotMatch(visible,/POST \/api\/|登记任务/);
     if(index>=3)assert.match(visible,/GitHub Webhook 或 CLI/);
     if(index<3&&new URL(base).hostname==='business.ethansilas.com'){
      const progress=detail.locator('.ad-progress');
      const rows=progress.locator('[data-progress-project]');
      await rows.first().or(progress.getByText('暂无关联项目',{exact:true})).waitFor();
      const listing=await rows.evaluateAll(entries=>entries.map(entry=>({
       id:entry.dataset.progressProject,name:entry.querySelector('strong').textContent.trim(),
       phase:entry.querySelector('.ad-phase').textContent.trim(),round:entry.querySelector('.ad-round').textContent.trim(),
       href:entry.querySelector('.ad-link').getAttribute('data-noor-route')||entry.querySelector('.ad-link').getAttribute('href')
      })));
      for(const row of listing){assert(row.name&&row.phase);assert.match(row.round,/Round [0-9]+|尚未分轮/);assert(row.href.startsWith('#/projects/'+encodeURIComponent(row.id)));}
      console.log('LIVE',width,id,listing.length,'review targets');
      if(listing.length){
       const expected=listing[0].href;
       await rows.first().locator('.ad-link').first().click();
       await page.waitForFunction(hash=>location.hash===hash,expected);
       await page.goBack();
       await detail.waitFor();
      }
     }
     await page.waitForFunction(id=>{const img=document.querySelector('[data-agent-detail="'+id+'"] .ad-portrait img');return img&&img.complete&&img.naturalWidth>0;},id);
     const fields=await detail.evaluate(el=>['h2','.ad-role','.ad-metrics dt','.ad-reserved-note'].flatMap(selector=>{
      const el2=el.querySelector(selector);if(!el2)return [];
      const r=el2.getBoundingClientRect(),s=getComputedStyle(el2);
      return [{selector,color:s.color,point:[Math.round(r.left+4),Math.round(r.top+r.height/2)]}];
     }));
     await page.screenshot({path:'evidence/'+width+'-'+id+'.png'});
     if(new URL(base).hostname!=='business.ethansilas.com'){
      await page.screenshot({path:'evidence/textless-'+width+'-'+id+'.png',style:'.ad-page h2,.ad-page .ad-role,.ad-page .ad-metrics dt,.ad-page .ad-reserved-note{visibility:hidden!important}'});
      fs.appendFileSync('evidence/contrast.jsonl',JSON.stringify({width,id,fields})+'\n');
     }
     await detail.locator('.ad-back').click();
     await hit.waitFor();
     await trace(page,'back',id,y);
     try {
      await page.waitForFunction(({id,y})=>Math.abs(document.querySelector('#chapter-agents [data-agent-entry="'+id+'"]').getBoundingClientRect().y-y)<=4,{id,y},{timeout:7500});
     }catch(error){await trace(page,'mismatch',id,y);throw error;}
     console.log('PASS',width,id,appearance.base,'return delta',(await card.boundingBox()).y-y);
    }catch(e){errors.push([width,id,e.message]);console.log('FAIL',width,id,e.message);await page.goto(base+'/#/agents',{waitUntil:'domcontentloaded'});await cards.first().waitFor({state:'attached'});}
   }
     {
    const direct=await context.newPage();
    await direct.goto(base+'/#/agents?agent=DEEPSEEK',{waitUntil:'domcontentloaded'});
    await direct.locator('[data-agent-detail=DEEPSEEK] .ad-back').click();
    const target=direct.locator('#chapter-agents [data-agent-entry=DEEPSEEK]');
    await target.waitFor();
    await direct.waitForFunction(h=>{const r=document.querySelector('#chapter-agents [data-agent-entry=DEEPSEEK]').getBoundingClientRect();return r.top<h&&r.bottom>0;},height);
    await direct.close();
   }
  }catch(e){errors.push([width,'gallery',e.message]);console.log('FAIL',width,'gallery',e.message);await page.screenshot({path:'evidence/error-'+width+'.png'});}
  await context.close();
 }
 await browser.close();if(errors.length){console.error(JSON.stringify(errors));process.exitCode=1;}
})().catch(e=>{console.error(e);process.exitCode=1});
