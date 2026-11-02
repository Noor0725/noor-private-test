import test from 'node:test';import assert from 'node:assert/strict';
import {setup,req,id,pdf,sha,start,fill} from '../upload/harness.mjs';
import {handlePublicNoor,PUBLIC_WORKSPACE_OWNER as owner} from '../../lib/noor/public-access.mjs';
const origin='https://local.test';
async function pub(env,p,body={},headers={},method='POST'){const raw=body instanceof Uint8Array;const r=await handlePublicNoor(new Request(origin+'/api/noor/public/'+p,{method,headers:{Origin:origin,'X-Noor-Request':'1','Content-Type':raw?'text/plain':'application/json',...headers},...(!['GET','HEAD'].includes(method)?{body:raw?body:JSON.stringify(body)}:{})}),env,null);return {r,status:r.status,b:await r.json()};}
const read=async h=>(await req(h.env,'state',undefined,owner)).value;
async function seed(h){const r=await req(h.env,'command',{operationId:id(),expectedRevision:0,action:'sourceCreate',args:{name:'original',source:'owner',content:'original content'}},owner);assert.equal(r.status,200);return structuredClone(r.value.data);}
test('new anonymous small file and material succeeds, repeat is idempotent, existing data preserved',async()=>{
 const h=setup();try{const before=await seed(h),uid=id(),bytes=new TextEncoder().encode('public test');const headers={'X-Upload-Id':uid,'X-File-Name':'new.txt'};
 const a=await pub(h.env,'files',bytes,headers);assert.equal(a.status,200,JSON.stringify(a.b));assert.ok(a.b.attachment.fileId);assert.equal(a.b.result.source,'公开浏览器上传 · 未核验');
 const b=await pub(h.env,'files',bytes,headers);assert.equal(b.status,200);assert.equal(b.b.replayed,true);
 const after=await read(h);assert.deepEqual(after.data.workspace.materials[0],before.workspace.materials[0]);assert.equal(after.data.workspace.materials.length,2);
 assert.equal((await pub(h.env,'files',new TextEncoder().encode('replacement'),headers)).status,409);
 assert.deepEqual((await read(h)).data,after.data);
 }finally{h.sql.close();}
});
test('anonymous multipart PDF completes and appends a material; existing owner uploads cannot be taken over',async()=>{
 const h=setup();try{await seed(h);const uid=id(),bytes=pdf(1024);
 assert.equal((await pub(h.env,'uploads/start',{uploadId:uid,name:'new.pdf',mime:'application/pdf',size:bytes.length})).status,200);
 assert.equal((await pub(h.env,`uploads/${uid}/parts/1`,bytes,{'Content-Type':'application/octet-stream','X-Part-Sha256':sha(bytes)})).status,200);
 const done=await pub(h.env,`uploads/${uid}/complete`,{});assert.equal(done.status,200,JSON.stringify(done.b));assert.equal(done.b.attachment.name,'new.pdf');assert.equal((await pub(h.env,`uploads/${uid}/complete`,{})).b.replayed,true);
 const own=id();assert.equal((await start(h.env,bytes.length,own,owner)).status,200);assert.equal((await pub(h.env,`uploads/${own}/parts/1`,bytes,{'X-Part-Sha256':sha(bytes)})).status,403);assert.equal((await pub(h.env,'uploads/start',{uploadId:own,name:'synthetic.pdf',mime:'application/pdf',size:bytes.length})).status,409);
 assert.equal((await pub(h.env,`uploads/${uid}/cancel`,{})).status,403);
 assert.equal((await pub(h.env,'uploads/start',{uploadId:id(),name:'huge.pdf',mime:'application/pdf',size:51*1024*1024})).status,413);
 }finally{h.sql.close();}
});
test('browser self report is a new unverified record, does not overwrite prior materials or signed service data',async()=>{
 const h=setup();try{const before=await seed(h),report={reportId:id(),agent:'GROK BOT',taskId:'synthetic-browser-task',status:'completed',observedAt:new Date().toISOString(),summary:'synthetic only'};
 const a=await pub(h.env,'report',report);assert.equal(a.status,200,JSON.stringify(a.b));assert.equal(a.b.result.source,'公开浏览器状态自报 · 未核验');assert.match(a.b.result.versions[0].content,/不是签名服务上报/);
 assert.equal((await pub(h.env,'report',report)).b.replayed,true);assert.equal((await pub(h.env,'report',{...report,summary:'changed'})).status,409);
 assert.equal((await pub(h.env,'report',{...report,ownerId:owner})).status,400);
 const after=await read(h);assert.deepEqual(after.data.workspace.materials[0],before.workspace.materials[0]);assert.equal(after.data.workspace.materials.length,2);assert.equal(after.data.agentWork?.jobs?.length||0,0);
 }finally{h.sql.close();}
});
test('destructive/general writes, arbitrary ownership, cross-site requests and file takeover remain refused',async()=>{
 const h=setup();try{await seed(h);const uid=id(),bytes=new TextEncoder().encode('owner file');const old=await req(h.env,'files',bytes,owner,{'X-Upload-Id':uid,'X-File-Name':'owner.txt','Content-Type':'text/plain'});assert.equal(old.status,200);
 const before=JSON.stringify((await read(h)).data),objects=[...h.objects].map(([k,b])=>[k,sha(b)]);
 assert.equal((await pub(h.env,'files',bytes,{'X-Upload-Id':uid,'X-File-Name':'owner.txt'})).status,409);
 for(const p of ['command','restore','reviewDecide','delete','uploads/reclaim',`uploads/${uid}/cancel`])assert.equal((await pub(h.env,p,{})).status,403);
 assert.equal((await pub(h.env,'report',{}, {},'DELETE')).status,405);
 assert.equal((await pub(h.env,'report',{}, {Origin:'https://foreign.invalid'})).status,403);
 assert.equal((await pub(h.env,'files',bytes,{'X-Upload-Id':id(),'X-File-Name':'x.txt','X-Owner-Id':owner})).status,400);
 assert.equal((await pub(h.env,'files',new Uint8Array(5*1024*1024+1),{'X-Upload-Id':id(),'X-File-Name':'big.txt'})).status,413);
 assert.equal(JSON.stringify((await read(h)).data),before);assert.deepEqual([...h.objects].map(([k,b])=>[k,sha(b)]),objects);
 }finally{h.sql.close();}
});
