import {Miniflare} from 'miniflare';import {build} from 'esbuild';import fs from 'node:fs';import {openAsBlob} from 'node:fs';import {createHash} from 'node:crypto';import {performance} from 'node:perf_hooks';import os from 'node:os';import assert from 'node:assert/strict';
import {multipartUpload} from '../public/js/multipart-client.js';
const root=new URL('../',import.meta.url),qa=new URL('qa/',root);process.chdir(root.pathname);
await build({entryPoints:['tests/upload/miniflare-worker.mjs'],bundle:true,format:'esm',platform:'neutral',external:['node:*'],outfile:'qa/miniflare-worker.mjs'});
const mf=new Miniflare({modules:true,scriptPath:'qa/miniflare-worker.mjs',compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],d1Databases:['DB'],r2Buckets:['BUCKET'],host:'127.0.0.1',port:0,inspectorPort:0});
const result={environment:{kind:'local Miniflare/workerd D1+R2 emulation, NOT remote R2',node:process.version,platform:os.platform(),arch:os.arch(),cpu:os.cpus()[0].model},runs:[],checks:[]};
try{
 const db=await mf.getD1Database('DB'),bucket=await mf.getR2Bucket('BUCKET');
 for(const file of ['0000_pretty_punisher.sql','0001_purple_magdalene.sql'])for(const sql of fs.readFileSync('drizzle/'+file,'utf8').split(';'))if(sql.replace(/--.*$/gm,'').trim())await db.prepare(sql.replace(/--> statement-breakpoint/g,'')).run();
 const manifest=JSON.parse(fs.readFileSync('qa/synthetic-manifest.json','utf8'));
 for(const concurrency of [1,2])for(const sample of manifest){const uploadId=crypto.randomUUID(),owner='synthetic-'+uploadId,mime=sample.name.endsWith('.pdf')?'application/pdf':'application/octet-stream';let peak=process.memoryUsage().rss;const timer=setInterval(()=>peak=Math.max(peak,process.memoryUsage().rss),5),begin=performance.now();
  const file=new File([await openAsBlob('qa/synthetic/'+sample.name)],sample.name,{type:mime});let partRequests=0;
  const fetcher=async(path,opts={})=>{if(path.includes('/parts/'))partRequests++;return mf.dispatchFetch('http://local.test'+path,{...opts,headers:{...opts.headers,Origin:'http://local.test','X-Test-Owner':owner}});};
  const saved=await multipartUpload(file,uploadId,{concurrency,fetcher}),uploadMs=performance.now()-begin;
  assert.equal(saved.attachment.sha256,sample.sha256);assert.equal(saved.attachment.size,sample.bytes);
  const readAt=performance.now(),r=await fetcher('/api/noor/files/'+saved.attachment.fileId,{method:'GET'});assert.equal(r.status,200);const h=createHash('sha256');let n=0;for await(const chunk of r.body){h.update(chunk);n+=chunk.length;}assert.equal(h.digest('hex'),sample.sha256);assert.equal(n,sample.bytes);
  if(mime!=='application/pdf'){assert.equal(r.headers.get('content-type'),'application/octet-stream');assert.match(r.headers.get('content-disposition'),/^attachment/);assert.equal(r.headers.get('x-content-type-options'),'nosniff');}
  const foreign=await mf.dispatchFetch('http://local.test/api/noor/files/'+saved.attachment.fileId,{headers:{'X-Test-Owner':'other'}});assert.equal(foreign.status,404);
  clearInterval(timer);const entry={name:sample.name,bytes:n,concurrency,partRequests,uploadAndVerifyMs:+uploadMs.toFixed(2),streamReadMs:+(performance.now()-readAt).toFixed(2),nodeClientRssPeakBytes:peak,sha256:sample.sha256};result.runs.push(entry);console.log(JSON.stringify(entry));
  // Remove only objects produced by this in-memory test owner; never production.
  const row=await db.prepare('SELECT object_key FROM noor_files WHERE owner_id=?').bind(owner).first();await bucket.delete(row.object_key);
 }
 const mp=await bucket.createMultipartUpload('synthetic-abort-repeat');await mp.abort();await mp.abort();result.checks.push('R2 binding repeated abort resolves');
 const mp2=await bucket.createMultipartUpload('synthetic-complete-then-abort');const p=await mp2.uploadPart(1,new Uint8Array([1,2,3]));await mp2.complete([p]);await mp2.abort();await bucket.delete('synthetic-complete-then-abort');result.checks.push('R2 binding abort after completion resolves');
 result.status='passed';
}catch(e){result.status='failed';result.error=String(e);process.exitCode=1;console.error(e);}finally{fs.writeFileSync(new URL('miniflare-benchmark.json',qa),JSON.stringify(result,null,2));await mf.dispose();}
