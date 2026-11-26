import test from 'node:test';
import assert from 'node:assert/strict';
import {openSqlite} from '../../lib/status/sqlite-db.mjs';
import {CONNECT_AUTH_SCHEMA,CONNECT_ORIGIN,CONNECT_OWNER_ID} from '../../lib/noor/connect-auth.mjs';
import {CONNECT_TEXT_SCHEMA} from '../../lib/noor/connect-text.mjs';
import worker from '../../worker/showcase.mjs';

const SID='S'.repeat(43); // Synthetic opaque session, not a real login or OAuth callback.
const SECRET='synthetic-client-secret-not-real';
let serial=0;
const op=()=>`00000000-0000-4000-8000-${(++serial).toString(16).padStart(12,'0')}`;
async function hash(value){const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));return [...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,'0')).join('');}
function fixture(){
 const sqlite=openSqlite(':memory:');sqlite.sql.exec(CONNECT_AUTH_SCHEMA+CONNECT_TEXT_SCHEMA);
 const assetCalls=[];
 const env={DB:sqlite.db,GITHUB_CLIENT_ID:'SyntheticClientId1234',GITHUB_CLIENT_SECRET:SECRET,
  ASSETS:{fetch:async request=>{assetCalls.push(new URL(request.url).pathname);return new Response('public synthetic asset',{headers:{'content-type':'text/plain'}});}}};
 const send=(path,{method='GET',origin=CONNECT_ORIGIN,headers={},body}={})=>worker.fetch(new Request(origin+path,{method,headers,...(body===undefined?{}:{body:typeof body==='string'?body:JSON.stringify(body)})}),env);
 const login=async()=>{
  const at=Date.now();sqlite.sql.prepare('INSERT INTO noor_connect_sessions(session_hash,owner_id,expires_at,created_at) VALUES(?,?,?,?)').run(await hash(SID),CONNECT_OWNER_ID,at+600000,at);
  return {cookie:`__Host-noor-session=${SID}`,csrf:await hash('csrf\n'+SID)};
 };
 return {...sqlite,env,assetCalls,send,login};
}
const post=(session,body,extra={})=>({method:'POST',headers:{cookie:session.cookie,origin:CONNECT_ORIGIN,'x-noor-csrf':session.csrf,'content-type':'application/json',...extra},body});

test('Worker keeps private routes closed without configuration or a session, while assets remain public',async()=>{
 const f=fixture();try{
  const absent=await f.send('/api/noor/connect/v1/state');assert.equal(absent.status,401);
  const withoutConfig={...f.env,GITHUB_CLIENT_SECRET:''};
  assert.equal((await worker.fetch(new Request(CONNECT_ORIGIN+'/api/noor/auth/session'),withoutConfig)).status,503);
  assert.equal((await worker.fetch(new Request(CONNECT_ORIGIN+'/api/noor/connect/v1/state'),withoutConfig)).status,401);
  assert.equal(f.sql.prepare('SELECT count(*) AS n FROM noor_workspaces').get().n,0);
  const display=await f.send('/#/agents');assert.equal(display.status,200);assert.equal(await display.text(),'public synthetic asset');
  const connect=await f.send('/connect/');assert.equal(connect.status,200);assert.equal(connect.headers.get('cache-control'),'private, no-store');
  assert.deepEqual(f.assetCalls,['/','/connect/']);
 }finally{f.close();}
});

test('Worker owner session enforces same-origin CSRF and persists synthetic input/result only',async()=>{
 const f=fixture();try{
  const session=await f.login();
  const state=await f.send('/api/noor/connect/v1/state',{headers:{cookie:session.cookie}});
  assert.equal(state.status,200);assert.equal((await state.json()).revision,0);
  const job={operationId:op(),expectedRevision:0,title:'合成任务',instruction:'非客户资料的测试文字'};
  const noCsrf=await f.send('/api/noor/connect/v1/jobs',{method:'POST',headers:{cookie:session.cookie,origin:CONNECT_ORIGIN,'content-type':'application/json'},body:job});
  assert.equal(noCsrf.status,403);
  const wrongOrigin=await f.send('/api/noor/connect/v1/jobs',post(session,job,{origin:'https://outside.invalid'}));assert.notEqual(wrongOrigin.status,200);
  const crossSite=await f.send('/api/noor/connect/v1/jobs',post(session,job,{'sec-fetch-site':'cross-site'}));assert.notEqual(crossSite.status,200);
  assert.equal(f.sql.prepare('SELECT count(*) AS n FROM noor_workspaces').get().n,0);
  const created=await f.send('/api/noor/connect/v1/jobs',post(session,job));assert.equal(created.status,200);
  const first=await created.json();assert.equal(first.revision,1);assert.equal(first.jobs[0].provenance,'synthetic');
  const submitted=await f.send(`/api/noor/connect/v1/jobs/${first.jobs[0].id}/result`,post(session,{operationId:op(),expectedRevision:1,name:'合成结果',content:'模拟文字结果',summary:'本人录入的测试结果'}));
  assert.equal(submitted.status,200);const result=await submitted.json();assert.equal(result.jobs[0].status,'pending_review');
  assert.equal(result.jobs[0].review.status,'pending');
  // This is a simulated owner click in an in-process test, not real approval.
  const reviewed=await f.send(`/api/noor/connect/v1/reviews/${result.jobs[0].review.id}`,post(session,{operationId:op(),expectedRevision:2,decision:'confirmed',comment:''}));
  assert.equal(reviewed.status,200);assert.equal((await reviewed.json()).jobs[0].status,'confirmed');
  const persisted=JSON.parse(f.sql.prepare('SELECT data FROM noor_workspaces WHERE owner_id=?').get(CONNECT_OWNER_ID).data);
  assert.equal(persisted.projects.length,1);assert.equal(persisted.agentWork.jobs[0].provenance,'synthetic');
 }finally{f.close();}
});

test('legacy APIs stay closed, pages.dev cannot access private routes, logout revokes the current session',async()=>{
 const f=fixture();try{
  const session=await f.login();
  for(const path of ['/api/noor/maintenance-backup','/api/noor/public/files','/api/noor/agent/v1/input','/api/status-report','/api/status-report/view']){
   const response=await f.send(path,{method:'POST',headers:{cookie:session.cookie,origin:CONNECT_ORIGIN,'content-type':'application/json','x-noor-request':'1','x-noor-csrf':session.csrf},body:{}});assert.equal(response.status,503,path);
  }
  assert.equal((await f.send('/api/noor/state')).status,401);
  assert.equal((await f.send('/api/noor/connect/v1/state',{origin:'https://noor.pages.dev',headers:{cookie:session.cookie}})).status,403);
  assert.equal((await f.send('/api/noor/auth/session',{origin:'https://noor.pages.dev',headers:{cookie:session.cookie}})).status,400);
  const gone=await f.send('/api/noor/auth/logout',post(session,{}));assert.equal(gone.status,200);
  assert.equal((await f.send('/api/noor/connect/v1/state',{headers:{cookie:session.cookie}})).status,401);
  assert.equal(f.sql.prepare('SELECT count(*) AS n FROM noor_connect_sessions').get().n,0);
  assert.equal((await f.send('/assets/synthetic.css',{origin:'https://noor.pages.dev'})).status,200);
 }finally{f.close();}
});

test('business text handoff reads the same records and saves without a GitHub session',async()=>{
 const f=fixture(),origin='https://business.ethansilas.com';
 const send=(path,body)=>f.send('/api/noor/connect/v1/'+path,body?{origin,method:'POST',headers:{origin,'x-noor-request':'1','content-type':'application/json'},body}:{origin});
 try{
  const open=await f.send('/connect/',{origin});
  assert.equal(open.status,200);
  assert.equal((await send('state')).status,200);
  const created=await send('jobs',{operationId:op(),expectedRevision:0,title:'共享交接测试',instruction:'合成测试文字'});
  assert.equal(created.status,200);
  const {jobs,revision}=await created.json();
  const result=await send('jobs/'+jobs[0].id+'/result',{operationId:op(),expectedRevision:revision,name:'测试结果',content:'合成结果',summary:'测试摘要'});
  assert.equal(result.status,200);
  const submitted=await result.json();
  const reviewed=await send('reviews/'+submitted.jobs[0].review.id,{operationId:op(),expectedRevision:submitted.revision,decision:'confirmed',comment:''});
  assert.equal(reviewed.status,200);
  const session=await f.login();
  const original=await f.send('/api/noor/connect/v1/state',{headers:{cookie:session.cookie}});
  assert.equal((await original.json()).jobs[0].status,'confirmed');
 }finally{f.close();}
});

test('D1 faults fail closed and server-only configuration does not enter responses',async()=>{
 const f=fixture();try{
  const session=await f.login();
  const original=f.env.DB;f.env.DB={prepare(){throw Error(SECRET)}};
  const failed=await f.send('/api/noor/connect/v1/state',{headers:{cookie:session.cookie}});
  assert.equal(failed.status,503);assert.doesNotMatch(await failed.text(),/synthetic-client-secret/);
  f.env.DB=original;
  const response=await f.send('/api/noor/auth/session',{headers:{cookie:session.cookie}});
  assert.equal(response.status,200);assert.doesNotMatch(await response.text(),/synthetic-client-secret/);
 }finally{f.close();}
});
