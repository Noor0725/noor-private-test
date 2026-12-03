import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import test from 'node:test';
import worker from '../../worker/showcase.mjs';
import {handleNoor} from '../../lib/noor/service.mjs';
import {serveOfficeLink,readLetterFile} from '../../lib/noor/letter-preview.mjs';
import {attachmentKind} from '../../public/connect/letter-attachment.js';
import {validateFileBytes} from '../../public/js/local-files.js';
import {setup,sha} from '../upload/harness.mjs';

const origin='https://business.ethansilas.com';
const migration=readFileSync(new URL('../../drizzle/0102_letter_preview_signer.sql',import.meta.url),'utf8');

test('Office grants bind the origin, immutable file and workspace for ten minutes',async()=>{
 const {env,sql}=setup(),owner='test-owner',id='f_'+crypto.randomUUID(),fileName="第一稿 (rev'2).docx";
 sql.exec(migration);
 const secret=()=>sql.prepare('SELECT hex(secret) AS s FROM noor_letter_signer').get().s;
 const initial=secret();sql.exec(migration);assert.equal(secret(),initial);
 const bytes=readFileSync(new URL('../../public/assets/samples/manual-v1.docx',import.meta.url));
 sql.prepare("INSERT INTO noor_files VALUES (?,?,?,?,?,?,?,NULL,'ready',?)").run(owner,id,'fixture',fileName,'application/octet-stream',bytes.length,sha(bytes),new Date().toISOString());
 await env.BUCKET.put('fixture',bytes);
 const issue=async(who,headers)=>handleNoor(new Request(origin+'/api/noor/files/'+id+'/office-preview',{method:'POST',headers}),env,who);
 const headers={Origin:origin,'X-Noor-Request':'1','Content-Type':'application/json'};
 assert.equal((await issue(owner,{})).status,403);assert.equal((await issue('other',headers)).status,404);
 const grant=await issue(owner,headers);assert.equal(grant.status,200);assert.match(grant.headers.get('cache-control'),/no-store/);
 const {url,expires}=await grant.json();assert.ok(expires-Math.floor(Date.now()/1000)<=600&&expires-Math.floor(Date.now()/1000)>=598);
 const read=(url,method='GET',who=owner)=>serveOfficeLink(new Request(url,{method}),env,who);
 const file=await read(url);assert.match(file.headers.get('content-type'),/wordprocessingml/);assert.match(file.headers.get('content-disposition'),/^inline/);
 assert.equal(sha(Buffer.from(await file.arrayBuffer())),sha(bytes));
 assert.equal((await read(url,'HEAD')).status,200);assert.equal((await read(url,'POST')).status,405);
 assert.equal((await read(url,'GET','other')).status,403);
 for(const change of [u=>u.hostname='ethansilas.com',u=>u.pathname=u.pathname.replace('docx','pptx'),
  u=>u.searchParams.set('expires',expires+60),u=>u.searchParams.set('expires',Math.floor(Date.now()/1000)-1),
  u=>u.searchParams.set('sig','0'.repeat(64))]){
  const changed=new URL(url);change(changed);assert.equal((await read(changed)).status,403);
 }
 sql.prepare("UPDATE noor_files SET status='pending' WHERE file_id=?").run(id);
 assert.equal((await read(url)).status,403);
});

test('native inline media handles byte ranges and HEAD without transferring the full object',async()=>{
 const bytes=new TextEncoder().encode('0123456789');
 const bucket={async get(key,options){assert.equal(key,'clip');const {offset=0,length=bytes.length}=options?.range||{};return {body:bytes.slice(offset,offset+length)};}};
 const f={name:'片段.mp4',object_key:'clip',size:bytes.length,sha256:sha(bytes)};
 const fetchRange=(range,method='GET')=>readLetterFile(new Request(origin,{method,headers:range?{Range:range}:{}}),bucket,f,'video/mp4');
 for(const [range,value] of [['bytes=2-4','234'],['bytes=-3','789'],['bytes=8-','89'],['bytes=7-20','789']]){
  const r=await fetchRange(range);assert.equal(r.status,206);assert.equal(r.headers.get('content-length'),String(value.length));assert.equal(await r.text(),value);
 }
 assert.equal(await (await fetchRange(null,'HEAD')).text(),'');
 for(const range of ['bytes=9-3','bytes=10-','bytes=-0','bytes=1-2,5-6'])assert.equal((await fetchRange(range)).status,416);
});

test('signed preview streams map legacy binary MIME to the exact file extension',async()=>{
 const {env,sql}=setup(),owner='test-owner',bytes=new Uint8Array([1,2,3,4]);
 sql.exec(migration);
 const formats={PPTX:'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  DOCX:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  XLSX:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',PDF:'application/pdf'};
 for(const [ext,mime] of Object.entries(formats)){
  const id='f_'+crypto.randomUUID();
  sql.prepare("INSERT INTO noor_files VALUES (?,?,?,?,?,?,?,NULL,'ready',?)").run(owner,id,id,'delivery.'+ext,'application/octet-stream',bytes.length,sha(bytes),new Date().toISOString());
  await env.BUCKET.put(id,bytes);
  const path=origin+'/api/noor/files/'+id;
  const grant=await handleNoor(new Request(path+'/office-preview',{method:'POST',headers:{Origin:origin,'X-Noor-Request':'1'}}),env,owner);
  assert.equal(grant.status,200);
  const {url}=await grant.json();
  const head=await serveOfficeLink(new Request(url,{method:'HEAD'}),env,owner);
  assert.equal(head.headers.get('content-type'),mime);
  const range=await serveOfficeLink(new Request(url,{headers:{Range:'bytes=1-2'}}),env,owner);
  assert.equal(range.status,206);assert.equal(range.headers.get('content-type'),mime);
  assert.equal(range.headers.get('content-range'),'bytes 1-2/4');
  const raw=await handleNoor(new Request(path,{method:'HEAD'}),env,owner);
  assert.equal(raw.headers.get('content-type'),'application/octet-stream');
  assert.match(raw.headers.get('content-disposition'),/^attachment/);
 }
});

test('text code remains plain text and all review formats select their drawer renderer',()=>{
 const bytes=new TextEncoder().encode('const option = "--config";\n');
 const code=validateFileBytes('review.js','application/javascript',bytes);assert.equal(code.mime,'text/plain');
 assert.equal(attachmentKind(code),'text');assert.equal(attachmentKind({...code,name:'README.md'}),'markdown');
 for(const name of ['review.docx','review.pptx','review.xlsx'])assert.equal(attachmentKind({name,mime:'application/octet-stream'}),'office');
 for(const [ext,kind] of [['PDF','pdf'],['MD','markdown'],['TXT','text']])assert.equal(attachmentKind({name:'delivery.'+ext,mime:'application/octet-stream'}),kind);
 for(const [mime,kind] of [['application/pdf','pdf'],['video/mp4','video'],['image/png','image'],['application/octet-stream','other']])assert.equal(attachmentKind({name:'file',mime}),kind);
 assert.throws(()=>validateFileBytes('fake.mp4','video/mp4',bytes));
});

test('the standalone cover opts into navigation before its first stylesheet and admits only the matching inline style',async()=>{
 const html=readFileSync(new URL('../../public/connect/index.html',import.meta.url),'utf8');
 const critical=html.match(/<style>(@view-transition[^<]+)<\/style>/)[1];
 assert.ok(html.indexOf(critical)<html.indexOf('rel="stylesheet"'));
 const hash=createHash('sha256').update(critical).digest('base64');
 const response=await worker.fetch(new Request(origin+'/connect/',{method:'HEAD'}),{ASSETS:{fetch:()=>new Response(null,{headers:{'Content-Type':'text/html'}})}});
 const style=response.headers.get('Content-Security-Policy').split(';').find(d=>d.trim().startsWith('style-src'));
 assert.ok(style.includes("'sha256-"+hash+"'"));assert.ok(!style.includes("'unsafe-inline'"));
});
