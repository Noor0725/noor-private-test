// Run against a populated showcase preview with Playwright installed.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');

async function checkFirstPaint(page, url, output) {
  const held = new Map();
  for (const file of ['bg-01.webp','bg-02.webp']) {
    let release, start;
    const gate = new Promise(resolve => { release=resolve; });
    const requested = new Promise(resolve => { start=resolve; });
    held.set(file,{release,requested});
    await page.route('**/workflow/'+file,async route => { start();await gate;await route.fallback(); });
  }
  const rows=[];
  await fs.mkdir(output,{recursive:true});
  try {
    await page.addInitScript(() => {
      const state = {bad:0,seen:0,first:null,draws:[]}; window.workflowFirstPaint=state;
      window.workflowProbeIndex=0;
      let pending=false;
      const reference=[];
      function record(gl){
        pending=false;
        const mesh=gl.canvas,index=window.workflowProbeIndex,s=mesh.workflowState;
        if(index<0 || mesh.hidden || !s || Math.abs(s.outputProgress-index)>1e-8)return;
        const box=mesh.closest('#chapter-workflows').querySelectorAll('[data-workflow-card]')[index].getBoundingClientRect();
        const viewport=mesh.getBoundingClientRect(),dx=gl.drawingBufferWidth/viewport.width,dy=gl.drawingBufferHeight/viewport.height;
        const x=Math.max(0,Math.floor((box.left-viewport.left-2)*dx)),y=Math.max(0,Math.floor((viewport.bottom-box.bottom-2)*dy));
        const w=Math.min(gl.drawingBufferWidth-x,Math.ceil((box.width+5)*dx)),h=Math.min(gl.drawingBufferHeight-y,Math.ceil((box.height+5)*dy));
        const pixels=new Uint8Array(w*h*4);gl.readPixels(x,y,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        if(!reference[index]){
          reference[index]=pixels;state.draws[index]={entry:s.entry,firstNontransparent:pixels.filter((v,i)=>i%4===3&&v).length,
            samples:0,maxChanged:0,pixels:w*h};
        }
        const row=state.draws[index],first=reference[index];
        let differences=0;
        for(let i=0;i<pixels.length;i+=4)if(pixels[i]!==first[i]||pixels[i+1]!==first[i+1]||pixels[i+2]!==first[i+2]||pixels[i+3]!==first[i+3])differences++;
        row.samples++;row.maxChanged=Math.max(row.maxChanged,differences);
      }
      for(const ctor of [window.WebGLRenderingContext,window.WebGL2RenderingContext].filter(Boolean)){
        const proto=ctor.prototype,draw=proto.drawArrays;
        proto.drawArrays=function(...args){
          const r=draw.apply(this,args);
          if(this.canvas.classList.contains('workflow-case-canvas')&&!pending){
            pending=true;queueMicrotask(()=>record(this));
          }
          return r;
        };
      }
      function sample() {
        const canvas=document.querySelector('.workflow-case-canvas');
        if(canvas && !canvas.hidden && getComputedStyle(canvas).display!=='none'){
          const photos=[...document.querySelectorAll('.workflow-scene-background img')].slice(0,2);
          const widths=photos.map(im=>im.complete && !im.currentSrc.startsWith('data:')?im.naturalWidth:0);
          state.seen++;
          if(!state.first)state.first=widths;
          if(widths.length!==2 || widths.some(w=>!w))state.bad++;
        }
        requestAnimationFrame(sample);
      }
      requestAnimationFrame(sample);
    });
    await page.goto(new URL('#/workflows',url).href,{waitUntil:'domcontentloaded'});
    const chapter=page.locator('#chapter-workflows'),cards=chapter.locator('[data-workflow-card]');
    await cards.first().waitFor({state:'attached'});
    await chapter.locator('.workflow-cases-space').evaluate(n=>scrollBy({top:n.getBoundingClientRect().top+.5,behavior:'instant'}));
    await page.mouse.move(6,90);
    await Promise.race([Promise.all([...held.values()].map(h=>h.requested)),new Promise((_,reject)=>{const t=setTimeout(()=>reject(Error('Missing catalog requests')),25000);t.unref();})]);
    const settled=i=>page.waitForFunction(i=>{
      const c=document.querySelector('#chapter-workflows'),s=c.querySelector('.workflow-case-canvas')?.workflowState;
      return c.dataset.workflowMotion==='webgl' && c.hasAttribute('data-workflow-settled') && s?.entry===1 && Math.abs(s.outputProgress-i)<.00001;
    },i,{timeout:30000});
    // Deliver the first full-size image, then keep the adjacent original blocked.
    held.get('bg-01.webp').release();
    await page.waitForFunction(()=>{const n=document.querySelector('.workflow-scene-background img');return n?.currentSrc.includes('bg-01.webp') && n.complete && n.naturalWidth>1000;});
    await page.waitForTimeout(950);
    const beforeRelease=await page.evaluate(()=>({...window.workflowFirstPaint}));
    held.get('bg-02.webp').release();
    for(let i=0;i<2;i++) {
      if(i)await chapter.locator('.workflow-cases-space').evaluate(n=>{
        window.workflowProbeIndex=1;
        scrollBy({top:n.getBoundingClientRect().top+n.querySelector('.workflow-cases-stage').clientHeight*.76+.5,behavior:'instant'});
      });
      await settled(i);
      const box=await cards.nth(i).boundingBox();
      const clip={x:Math.floor(box.x)-2,y:Math.floor(box.y)-2,width:Math.ceil(box.width)+5,height:Math.ceil(box.height)+5};
      const first=await page.screenshot({clip});await page.waitForTimeout(800);
      const last=await page.screenshot({clip});
      await fs.writeFile(path.join(output,'card-'+i+'-first.png'),first);
      await fs.writeFile(path.join(output,'card-'+i+'-settled.png'),last);
      const delta=await page.evaluate(async pair=>{
        const read=async data=>{
          const im=new Image();im.src='data:image/png;base64,'+data;await im.decode();
          const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const g=c.getContext('2d');g.drawImage(im,0,0);
          return g.getImageData(0,0,im.width,im.height);
        };
        const [a,b]=await Promise.all(pair.map(read));let changes=0,corners=0;
        const size=Math.ceil(18*devicePixelRatio);
        for(let i=0;i<a.data.length;i+=4){
          if(a.data[i]===b.data[i] && a.data[i+1]===b.data[i+1] && a.data[i+2]===b.data[i+2])continue;
          changes++;const x=(i/4)%a.width,y=Math.floor(i/4/a.width);
          if((x<size||x>=a.width-size)&&(y<size||y>=a.height-size))corners++;
        }
        return {pixels:a.width*a.height,cornerPixels:4*size*size,changes,corners};
      },[first.toString('base64'),last.toString('base64')]);
      rows.push({card:i,...delta});
    }
    const frames=await page.evaluate(()=>({...window.workflowFirstPaint}));
    const result={viewport:page.viewportSize(),beforeRelease,frames,rows};
    await fs.writeFile(path.join(output,'first-paint.json'),JSON.stringify(result,null,2));
    assert.equal(beforeRelease.seen,0,'A cold card became visible before the neighboring original decoded');
    assert.equal(frames.bad,0);assert.ok(frames.seen>0);assert.equal(frames.draws.length,2);
    for(const draw of frames.draws){assert.equal(draw.entry,1);assert.ok(draw.firstNontransparent>draw.pixels*.85,'The complete card must be painted on its first draw');assert.equal(draw.maxChanged,0);}
    for(const row of rows)assert.equal(row.changes,0,JSON.stringify(row));
    return result;
  } finally { for(const hold of held.values())hold.release(); }
}

async function checkStaticGlass(page, url, output) {
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto(new URL('#/workflows',url).href,{waitUntil:'domcontentloaded'});
  const cards=page.locator('[data-workflow-motion=static] [data-workflow-card]');
  await cards.first().waitFor({state:'attached'});
  const rows=[];
  for(let i=0;i<await cards.count();i++){
    const card=cards.nth(i);
    await card.evaluate(n=>n.scrollIntoView({block:'center',behavior:'instant'}));
    await card.waitFor({state:'visible'});
    await page.waitForFunction(i=>+document.querySelector('.workflow-scene-background .is-active')?.dataset.scene===i,i);
    const surface=await card.evaluate((n,i)=>{
      const scene=document.querySelectorAll('.workflow-scene-background [data-scene]')[i];
      return {plate:scene.querySelector('.workflow-static-glass')?.toDataURL(),active:+document.querySelector('.workflow-scene-background .is-active').dataset.scene,
        viewport:scene.getBoundingClientRect().height,fill:getComputedStyle(n).backgroundColor,border:getComputedStyle(n).borderTopColor,
        photo:scene.querySelector('img').currentSrc,ready:n.hasAttribute('data-workflow-neighbors-ready')};
    },i);
    assert.ok(surface.ready && surface.plate && surface.active===i && Math.abs(surface.viewport-page.viewportSize().height)<=2,JSON.stringify({...surface,plate:Boolean(surface.plate)}));
    assert.equal(surface.fill,'rgba(24, 19, 16, 0.56)');assert.equal(surface.border,'rgba(255, 240, 228, 0.16)');
    await card.locator('.workflow-current-link').click();
    await page.waitForFunction(()=>document.querySelector('#workflow-case-dialog[open]')?.dataset.phase==='open');
    const detail=await page.locator('#workflow-case-dialog').evaluate(d=>({
      plate:d.querySelector('.workflow-panel-photo canvas')?.toDataURL(),photo:d.querySelector('.round-scene>img').currentSrc,
      surfaces:[...d.querySelectorAll('.round-overview,.round-panel,.round-disclosures')].map(n=>[getComputedStyle(n).backgroundColor,getComputedStyle(n).borderTopColor])
    }));
    assert.equal(detail.plate,surface.plate,'Static rail and all expanded windows use the same filtered photograph');
    assert.equal(detail.photo,surface.photo);assert.ok(detail.surfaces.length>0 && detail.surfaces.every(([fill,border])=>fill===surface.fill && border===surface.border));
    rows.push({i,panels:detail.surfaces.length,viewport:surface.viewport});
    await page.locator('#workflow-case-dialog .workflow-dial').click();
    await page.waitForFunction(()=>!document.querySelector('#workflow-case-dialog[open]'));
    await page.waitForTimeout(350); // The reader holds the returning native scroll position for 320ms.
  }
  await fs.writeFile(path.join(output,'static-material.json'),JSON.stringify(rows,null,2));
  return rows;
}

module.exports={checkFirstPaint,checkStaticGlass};

if(require.main===module){
  const browsers=require(process.env.PLAYWRIGHT_MODULE||'playwright');
  (async()=>{
    const browser=await browsers[process.env.BROWSER||'chromium'].launch({channel:process.env.BROWSER_CHANNEL||undefined,executablePath:process.env.BROWSER_EXECUTABLE||undefined});
    try{
      for(const [width,height] of [[1440,900],[390,844]]){
        const context=await browser.newContext({viewport:{width,height},hasTouch:width===390,isMobile:width===390,deviceScaleFactor:2,serviceWorkers:'block'});
        try {
          const base=process.env.PREVIEW_URL||'http://localhost:4173/',output=path.join(process.env.QA_OUTPUT||'artifacts/workflow',String(width));
          console.log(await checkFirstPaint(await context.newPage(),base,output));
          console.log(await checkStaticGlass(await context.newPage(),base,output));
        } finally{await context.close();}
      }
    }finally{await browser.close();}
  })().catch(error=>{console.error(error);process.exitCode=1;});
}
