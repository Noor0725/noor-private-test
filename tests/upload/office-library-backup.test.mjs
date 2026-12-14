import {MANIFEST_MAGIC} from '../../public/js/manifest-format.js';
import {parseManifestFile} from '../../public/js/manifest-client.js';
import test from 'node:test';import assert from 'node:assert/strict';
import {setup,req,fill,sha,id} from './harness.mjs';
import {validateFileBytes} from '../../public/js/local-files.js';
import {exportManifest,importManifest} from '../../lib/noor/manifest-offline.mjs';
import {emptyPersonalWorkspace} from '../../public/js/personal-workspace.js';
import {saveFileSource} from '../../public/js/workspace-model.js';
import {libraryPage,libraryIndex} from '../../public/js/library-index.js';
import {downloadBackup} from '../../public/js/cloud-client.js';
const restricted=(env,name,b,u=id())=>req(env,'uploads/start',{uploadId:u,name,mime:'application/octet-stream',size:b.length,restricted:true});
// Deliberately opaque ZIP-marker samples. Tests prove storage policy, not Office validity.
const opaque=(tail='unverified package')=>Buffer.concat([Buffer.from([80,75,3,4]),Buffer.from(tail)]);
for(const ext of ['pptx','docx'])test('restricted '+ext+' is opaque download-only; raw upload whitelist unchanged',async()=>{const {env}=setup(),b=opaque(),u=id();assert.throws(()=>validateFileBytes('x.'+ext,'',b),/不支持/);assert.equal((await restricted(env,'x.'+ext,b,u)).status,200);await fill(env,u,b);const saved=await req(env,`uploads/${u}/complete`,{});assert.equal(saved.status,200);assert.equal(saved.value.attachment.mime,'application/octet-stream');const r=await req(env,'files/f_'+u+'?preview=1');assert.equal(r.r.headers.get('content-type'),'application/octet-stream');assert.match(r.r.headers.get('content-disposition'),/^attachment/);assert.equal(r.r.headers.get('x-content-type-options'),'nosniff');assert.equal(sha(r.value),sha(b));assert.equal((await req(env,'files/f_'+u,undefined,'other')).status,404);const d=emptyPersonalWorkspace();saveFileSource(d,{name:'Office',source:'合成',summary:'未经扫描',attachment:saved.value.attachment},'test');assert.equal(d.workspace.materials[0].type,'restricted');});
test('macro extensions, old binary formats, arbitrary zip and disguised HTML stay unsupported',async()=>{const {env}=setup();for(const ext of ['pptm','docm','ppt','doc','zip','html'])assert.equal((await restricted(env,'x.'+ext,opaque())).status,400);const u=id(),b=Buffer.from('<html>not a package</html>');await restricted(env,'x.docx',b,u);await fill(env,u,b);assert.equal((await req(env,`uploads/${u}/complete`,{})).status,400);});
test('known boundary: renamed active payload is not inspected, only quarantined as opaque attachment',async()=>{const {env}=setup(),b=opaque('vbaProject.bin /JavaScript active-content-not-executed'),u=id();await restricted(env,'renamed.docx',b,u);await fill(env,u,b);assert.equal((await req(env,`uploads/${u}/complete`,{})).status,200);const r=await req(env,'files/f_'+u+'?preview=1');assert.match(r.r.headers.get('content-disposition'),/^attachment/);assert.equal(r.r.headers.get('content-type'),'application/octet-stream');});
import {records} from './metadata-fixture.mjs';
for(const count of [100,500,1000])test('pagination '+count+' preserves filters, selected links and references',()=>{const d=records(count),index=libraryIndex(d);assert.equal(libraryIndex(d),index);assert.equal(libraryPage(d,new URLSearchParams()).items.length,50);const last=libraryPage(d,new URLSearchParams({selected:'m'+(count-1)}));assert.equal(last.page,count/50);assert.equal(last.selected.id,'m'+(count-1));assert.equal(libraryPage(d,new URLSearchParams({project:'p'})).total,count/2);assert.equal(libraryPage(d,new URLSearchParams({q:'0099',project:'p'})).total,0);assert.equal(libraryPage(d,new URLSearchParams({page:'9999999'})).page,count/50);assert.equal(libraryPage(d,new URLSearchParams({type:'image'})).total,0);const copy=structuredClone(d);copy.workspace.materials[0].name='changed';assert.notEqual(libraryIndex(copy),index);assert.equal(index.materials.get('m0').name,'资料 0000');});
async function makeBackup(){const data=records(1),bytes=opaque(),a={fileId:'f_'+id(),name:'x.docx',mime:'application/octet-stream',size:bytes.length,sha256:sha(bytes)};data.workspace.materials[0]={id:'m0',name:'Office',source:'合成',type:'restricted',currentVersionId:'v0',versions:[{id:'v0',label:'v1.0',summary:'合成',attachment:a}]};const chunks=[];await exportManifest(data,async()=>[bytes],async b=>chunks.push(Buffer.from(b)));return {data,bytes,packed:Buffer.concat(chunks)};}
async function* source(b){for(let p=0;p<b.length;p+=17)yield b.subarray(p,p+17);}
function sink(){return {committed:false,aborted:false,bytes:0,async begin(){},async open(){},async write(b){this.bytes+=b.length;},async close(){},async commit(){this.committed=true;},async abort(){this.aborted=true;}};}
test('stream manifest roundtrip with opaque file and original references',async()=>{const {data,bytes,packed}=await makeBackup(),s=sink();assert.deepEqual(await importManifest(source(packed),s),data);assert.equal(s.bytes,bytes.length);assert.equal(s.committed,true);assert.equal(s.aborted,false);});
test('stream backup corruption, truncation, trailing bytes never commit staging',async()=>{const {packed}=await makeBackup();const changed=Buffer.from(packed);changed[changed.length-1]^=1;for(const b of [changed,packed.subarray(0,packed.length-1),Buffer.concat([packed,Buffer.from([1])])]){const s=sink();await assert.rejects(importManifest(source(b),s));assert.equal(s.committed,false);assert.equal(s.aborted,true);}});
test('legacy full backup refuses restricted or large file before downloading any file',async()=>{const {data}=await makeBackup();const old=globalThis.fetch;let calls=0;globalThis.fetch=async()=>{calls++;return Response.json({data,receiptId:id(),revision:1});};try{await assert.rejects(downloadBackup(1),/旧完整备份/);assert.equal(calls,1);}finally{globalThis.fetch=old;}});

test('browser preview accepts reordered keys while offline staging preserves the exact v2 index',async()=>{
 const {packed}=await makeBackup();
 const offset=Buffer.byteLength(MANIFEST_MAGIC);
 const length=packed.readUInt32BE(offset);
 const start=offset+4;
 const value=JSON.parse(packed.subarray(start,start+length).toString());
 value.files[0]=Object.fromEntries(Object.entries(value.files[0]).reverse());
 const reordered=Buffer.from(JSON.stringify(value));
 assert.equal(reordered.length,length);
 const file=Buffer.concat([packed.subarray(0,start),reordered,packed.subarray(start+length)]);
 const staged=sink();
 await assert.rejects(importManifest(source(file),staged),/文件关系/);
 assert.equal(staged.aborted,true);
 assert.equal(staged.committed,false);
 assert.deepEqual((await parseManifestFile(new File([file],'reordered.noor2'))).files,value.files);
});
