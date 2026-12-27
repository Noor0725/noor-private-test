import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID,createHash} from 'node:crypto';
import test from 'node:test';
import {Log,LogLevel,Miniflare} from 'miniflare';
import {catalogRecord,assetKey,slidesMime} from '../../lib/noor/ppt-manifest.mjs';
import {UPLOAD_ROOT} from '../../public/js/upload-contract.js';
import {BUSINESS_ORIGIN as site} from '../../lib/noor/connect-auth.mjs';

const digest=b=>createHash('sha256').update(b).digest('hex');
const agents=['grok-bot','codex','antigravity'];
const keys=Object.fromEntries(agents.map(a=>[a,randomUUID()]));
const bindings=Object.fromEntries(agents.map(a=>['NOOR_UPLOAD_TOKEN_'+a.toUpperCase().replace('-','_'),keys[a]]));
const picture=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');

async function migrate(db,file){
  const sql=readFileSync('drizzle/'+file+'.sql','utf8').replace(/--[^\n]*/g,'');
  for(const stmt of sql.split(/;\s*(?=CREATE|$)/i).filter(s=>s.trim()))await db.prepare(stmt.trim()).run();
}

// The built Worker, real D1/R2 emulators and an outbound deny stub. Never a cloud account.
test('Pages build, private R2 and D1: browse, preview, dispatch, deliver and revoke in isolation',async()=>{
  let outbound=0;
  const mf=new Miniflare({
    modules:true,scriptPath:'dist-showcase/_worker.js',compatibilityDate:'2026-05-15',
    host:'127.0.0.1',port:0,log:new Log(LogLevel.ERROR),bindings,
    d1Databases:{DB:'workspace',NOOR_DB:'workspace'},
    r2Buckets:{BUCKET:'work',NOOR_UPLOADS:'work',NOOR_PPT_ASSETS:'materials'},
    outboundService:()=>{outbound++;return new Response('disabled',{status:503});},
  });
  try {
    const db=await mf.getD1Database('NOOR_DB'),bucket=await mf.getR2Bucket('NOOR_PPT_ASSETS');
    for(const file of ['0000_pretty_punisher','0001_purple_magdalene','0101_agent_uploads','0103_ppt_assets',
      '0103_ppt_assets'])await migrate(db,file);
    const parts=[
      ['body','image/png',picture],
      ['design','text/markdown',Buffer.from('# 课堂\\n\\n问题与材料同屏。')],
      ['deck',slidesMime,Buffer.from('SYNTHETIC transport check only')],
    ];
    const manifest={id:'edu',version:'sample-1',topic:'standard-lesson',label:'课堂问题',usage:'对照批注与原文',
      tags:['课文','取证'],licenceRef:'synthetic',rights:'original',until:null,
      files:parts.map(([kind,mime,b])=>({slot:kind,kind,mime,size:b.length,sha256:digest(b)}))};
    const row=await catalogRecord(manifest);
    for(let i=0;i<parts.length;i++){
      const f=manifest.files[i];await bucket.put(assetKey(manifest,f),parts[i][2],{sha256:f.sha256});
    }
    const columns=Object.keys(row);
    await db.prepare('INSERT INTO noor_ppt_assets('+columns.join(',')+',published_at) VALUES ('+
      columns.map(()=>'?').join(',')+',?)').bind(...Object.values(row),Date.now()).run();
    const request=(agent,path,body)=>mf.dispatchFetch(site+path,{method:body?'POST':'GET',
      headers:{Authorization:'Bearer '+keys[agent],'Content-Type':'application/json'},
      ...(body?{body:JSON.stringify(body)}:{})});
    const json=async(agent,op,code=200,body)=>{
      const r=await request(agent,UPLOAD_ROOT+'/'+agent+'/'+op,body);
      const value=await r.json();assert.equal(r.status,code,JSON.stringify(value));return value;
    };
    const page=await json('grok-bot','ppt/catalog?q='+encodeURIComponent('公开课'));
    assert.deepEqual(page.items.map(x=>x.pick.id),['edu']);
    const thumb=await request('grok-bot',page.items[0].files[0].path);
    assert.equal(thumb.status,200);assert.equal(digest(Buffer.from(await thumb.arrayBuffer())),digest(picture));
    const order={operationId:randomUUID(),name:'样稿检查',category:'PPT',brief:'教学投影',deadline:'2027-06-30',
      plan:{stage:'sample',mode:'codex',host:'grok',preview:true},
      order:{channel:'direct',templateId:'standard-lesson',firstReview:'',dueTime:''},
      assignments:[{agent:'codex',instruction:'核对指定版本'}],pptAssets:[page.items[0].pick]};
    const submitted=await json('grok-bot','dispatch',201,order);
    assert.equal(submitted.round,1);
    const [row1]=(await json('codex','rounds')).queue;
    const deck=row1.pptAssets[0].files.find(f=>f.kind==='deck');
    const data=await request('codex',deck.path);
    assert.equal(data.status,200);assert.equal(digest(Buffer.from(await data.arrayBuffer())),deck.sha256);
    assert.deepEqual((await json('antigravity','rounds')).queue,[]);
    assert.equal((await (await mf.getR2Bucket('BUCKET')).list()).objects.length,0);
    assert.equal((await db.prepare('SELECT count(*) AS n FROM noor_files').first()).n,0);
    await db.prepare("UPDATE noor_ppt_assets SET status='withdrawn' WHERE asset_id='edu'").run();
    assert.equal((await request('codex',deck.path)).status,409);
    assert.equal((await json('codex','rounds')).queue[0].blocked,true);
    assert.equal(outbound,0);
  }finally{await mf.dispose();}
});
