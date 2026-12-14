import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import worker,{BUSINESS_OWNER_ID} from '../../worker/showcase.mjs';
import {openSqlite} from '../../lib/status/sqlite-db.mjs';
import {CONNECT_AUTH_SCHEMA,CONNECT_ORIGIN,CONNECT_OWNER_ID} from '../../lib/noor/connect-auth.mjs';
import {CONNECT_TEXT_SCHEMA} from '../../lib/noor/connect-text.mjs';
import {renderNightBusiness} from '../../public/js/night-business.js';
const SID='S'.repeat(43);
async function hash(value){const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));return [...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,'0')).join('');}
function bucket(){const objects=new Map();return {objects,async put(key,body){objects.set(key,new Uint8Array(body));},async get(key){if(!objects.has(key))return null;const body=objects.get(key);return {body:new ReadableStream({start(c){c.enqueue(body);c.close();}})};},async delete(key){objects.delete(key);}};}
function fixture(){const sqlite=openSqlite(':memory:');sqlite.sql.exec(CONNECT_AUTH_SCHEMA+CONNECT_TEXT_SCHEMA+fs.readFileSync(new URL('../../scripts/showcase-d1-file-tables.sql',import.meta.url),'utf8'));sqlite.sql.exec(fs.readFileSync(new URL('../../scripts/showcase-d1-file-tables.sql',import.meta.url),'utf8'));const env={DB:sqlite.db,BUCKET:bucket(),GITHUB_CLIENT_ID:'SyntheticClientId1234',GITHUB_CLIENT_SECRET:'synthetic-client-secret-not-real',ASSETS:{fetch:async()=>new Response('asset')}};return {...sqlite,env};}
test('anonymous and closed showcase routes never reach the business workspace',async()=>{for(const [path,method] of [['/api','GET'],['/api/noor/public/files','POST'],['/api/noor/agent/v1/input','POST'],['/api/status-report','GET'],['/api/status-report/view','GET'],['/api/noor/maintenance-backup','GET']]){const res=await worker.fetch(new Request('https://ethansilas.com'+path,{method}));assert.equal(res.status,503,path);assert.equal(res.headers.get('cache-control'),'no-store');}assert.equal((await worker.fetch(new Request('https://example.test/api/noor/state'))).status,403);assert.equal((await worker.fetch(new Request('https://ethansilas.com/api/noor/state'))).status,401);assert.equal((await worker.fetch(new Request('https://ethansilas.com/api/noor/command',{method:'POST',body:'{}'}))).status,401);});
test('logged-in owner state, command, upload and backup use a separate workspace row',async()=>{const f=fixture();try{const at=Date.now();f.sql.prepare('INSERT INTO noor_connect_sessions(session_hash,owner_id,expires_at,created_at) VALUES(?,?,?,?)').run(await hash(SID),CONNECT_OWNER_ID,at+600000,at);const csrf=await hash('csrf\n'+SID);const headers={cookie:`__Host-noor-session=${SID}`,origin:CONNECT_ORIGIN,'x-noor-csrf':csrf,'x-noor-request':'1'};const send=(path,method='GET',body,extra)=>worker.fetch(new Request(CONNECT_ORIGIN+path,{method,headers:{...headers,...extra},...(body===undefined?{}:{body})}),f.env);f.sql.prepare('INSERT INTO noor_workspaces(owner_id,revision,data,updated_at) VALUES(?,?,?,?)').run(CONNECT_OWNER_ID,3,'{"connect":"preserve"}','2026-01-01T00:00:00.000Z');const state=await send('/api/noor/state');assert.equal(state.status,200);const opened=await state.json();assert.equal(opened.revision,0);assert.equal(opened.authenticated,true);assert.equal(opened.data.isDemo,false);assert.equal(f.sql.prepare('SELECT data,revision FROM noor_workspaces WHERE owner_id=?').get(CONNECT_OWNER_ID).revision,3);const denied=await send('/api/noor/command','POST',JSON.stringify({operationId:crypto.randomUUID(),expectedRevision:0,action:'projectCreate',args:{name:'合成项目',category:'软件开发',owner:'本人'}}),{'content-type':'application/json','x-noor-csrf':'0'.repeat(64)});assert.equal(denied.status,403);assert.equal(f.sql.prepare('SELECT count(*) n FROM noor_workspaces WHERE owner_id=?').get(BUSINESS_OWNER_ID).n,0);const created=await send('/api/noor/command','POST',JSON.stringify({operationId:crypto.randomUUID(),expectedRevision:0,action:'projectCreate',args:{name:'合成项目',category:'软件开发',owner:'本人'}}),{'content-type':'application/json'});assert.equal(created.status,200);assert.equal((await created.json()).data.projects[0].name,'合成项目');assert.equal(f.sql.prepare('SELECT data FROM noor_workspaces WHERE owner_id=?').get(CONNECT_OWNER_ID).data,'{"connect":"preserve"}');assert.equal(f.sql.prepare('SELECT revision FROM noor_workspaces WHERE owner_id=?').get(BUSINESS_OWNER_ID).revision,1);const uploadId=crypto.randomUUID();const bytes=new TextEncoder().encode('本人云端附件');const uploaded=await send('/api/noor/files','POST',bytes,{'content-type':'text/plain','x-upload-id':uploadId,'x-file-name':encodeURIComponent('note.txt')});assert.equal(uploaded.status,200);const file=await uploaded.json();const download=await send('/api/noor/files/'+file.attachment.fileId);assert.equal(download.status,200);assert.equal(new TextDecoder().decode(await download.arrayBuffer()),'本人云端附件');const receipt=await send('/api/noor/backup','POST',JSON.stringify({expectedRevision:1}),{'content-type':'application/json'});assert.equal(receipt.status,200);assert.match((await receipt.json()).receiptId,/^[a-f0-9-]{36}$/);assert.equal(f.sql.prepare('SELECT count(*) n FROM noor_files WHERE owner_id=?').get(CONNECT_OWNER_ID).n,0);assert.equal(f.sql.prepare('SELECT data FROM noor_workspaces WHERE owner_id=?').get(CONNECT_OWNER_ID).data,'{"connect":"preserve"}');const anonymous=await worker.fetch(new Request(CONNECT_ORIGIN+'/api/noor/files/'+file.attachment.fileId),f.env);assert.equal(anonymous.status,401);}finally{f.close();}});
test('bundled input is synthetic and the public build serves only dynamic',()=>{
 const sample=JSON.parse(fs.readFileSync('public/data/workflow-v3.json'));assert.equal(sample.isDemo,true);
 const html=fs.readFileSync('dist-showcase/index.html','utf8');assert.match(html,/dataset\.displayMode='dynamic'/);
 assert.match(html,/data-showcase="true" data-dynamic-only="true"/);const entry=html.match(/<script type="module" src="(\/noor-visual\/[a-f0-9]{24}\/workspace\.js)"><\/script>/);
 assert.ok(entry&&fs.existsSync('dist-showcase'+entry[1]));
 assert.doesNotMatch(html,/data-static-css|boot-static\.js|<template id="shell-/);
 assert.equal(fs.existsSync('dist-showcase/static.html'),false);assert.equal(fs.existsSync('public/js/boot-static.js'),true);
 for(const rel of ['js/boot-static.js','js/boot-legacy.js','js/static-business.js','js/static-agent-entry.js','js/static-workspace-views.js','css/page-themes.css','css/style-variants.css']){
  assert.equal(fs.existsSync('dist-showcase/'+rel),false,rel);
  for(const release of fs.readdirSync('dist-showcase/noor-visual'))assert.equal(fs.existsSync('dist-showcase/noor-visual/'+release+'/'+rel),false,release+'/'+rel);
 }
 assert.equal(fs.existsSync('dist-showcase/js/legacy/night-business-list.js'),true);
});
test('the published HTML uses the live chapter order and a neutral JavaScript prompt',async()=>{
 const html=fs.readFileSync('dist-showcase/index.html','utf8');
 const embedded=JSON.parse(html.match(/const pages=(\{.+?\}),valid=/)[1]);
 const {chapters}=await import('../../public/js/dynamic-stream.js');
 const labels=['总览','项目','工作流','活动记录','项目产物','资料库','智能体','设置'];
 assert.deepEqual(chapters.map(([,label])=>label),labels);
 assert.deepEqual(Object.entries(embedded).map(([route,{label}])=>[route,label]),chapters);
 assert.deepEqual(Object.values(embedded).map(page=>page.chapter),['01','02','03','04','05','06','07',null]);
 assert.match(html,/<noscript><div class="noscript">请启用 JavaScript 以查看工作台。<\/div><\/noscript>/);
 assert.doesNotMatch(html,/本地交互原型|未连接任何真实服务/);
});
test('physical project paths permanently redirect to the corresponding SPA route',async()=>{
 const paths=[['/projects','/#/projects'],['/projects/','/#/projects'],['/projects/index.html','/#/projects'],
  ['/projects/project-1?round=2','/#/projects/project-1?round=2'],['/projects/p%20%26%202/','/#/projects/p%20%26%202']];
 for(const method of ['GET','HEAD'])for(const [path,to] of paths){
  const response=await worker.fetch(new Request('https://business.ethansilas.com'+path,{method}));
  assert.equal(response.status,308);assert.equal(response.headers.get('Location'),to);
  assert.equal(await response.text(),'');
  assert.equal(response.headers.get('Cache-Control'),'no-store');
 }
});
test('the letter cover can queue a click while its versioned controller is downloading',async()=>{
 const html=fs.readFileSync('dist-showcase/connect/index.html','utf8');
 const press=html.match(/<script>([^<]*data-open-requested[^<]*)<\/script>/)?.[1];
 assert(press);
 const cover=html.match(/data-cover-entry="(\/connect\/bundles\/cover-[A-Z0-9]+\.js)"/)?.[1];
 assert(cover&&fs.existsSync('dist-showcase'+cover));
 const response=await worker.fetch(new Request('https://business.ethansilas.com/connect/?projectId=p',{method:'HEAD'}),
  {ASSETS:{fetch:async()=>new Response(null,{headers:{'Content-Type':'text/html'}})}});
 assert(response.headers.get('Content-Security-Policy').includes("'sha256-"+createHash('sha256').update(press).digest('base64')+"'"));
});
test('retired entry redirects without replacing the client-side route and retired code is unavailable',async()=>{
 for(const old of ['/static','/static/','/static.html','/?display=static','/index.html?display=static']){
  const response=await worker.fetch(new Request('https://ethansilas.com'+old+(old.includes('?')?'&':'?')+'keep=yes'));
  assert.equal(response.status,308);assert.equal(response.headers.get('Location'),'/?keep=yes');
 }
 for(const old of ['/js/boot-static.js','/noor-visual/a6f2493f03eea981a94c289f/js/static-business.js']){
  assert.equal((await worker.fetch(new Request('https://ethansilas.com'+old))).status,404);
 }
});
test('the business domain shares the existing cloud workspace without a login',async()=>{
 const origin='https://business.ethansilas.com';
 const f=fixture();
 const send=(path,init)=>worker.fetch(new Request(origin+path,init),f.env);
 const jsonPost=body=>({method:'POST',headers:{origin,'x-noor-request':'1','content-type':'application/json'},body:JSON.stringify(body)});
 try{
  const signIn=await send('/api/noor/auth/github/start');
  assert.equal(signIn.status,404);
  assert.equal((await send('/api/noor/auth/session')).status,404);
  assert.equal((await send('/api/noor/state')).status,200);
  const input={operationId:crypto.randomUUID(),expectedRevision:0,action:'projectCreate',args:{name:'共享测试项目',category:'软件开发',owner:'测试'}};
  const crossOrigin=jsonPost(input);
  crossOrigin.headers.origin=CONNECT_ORIGIN;
  assert.equal((await send('/api/noor/command',crossOrigin)).status,403);
  const create=await send('/api/noor/command',jsonPost(input));
  assert.equal(create.status,200);
  const state=await create.json();
  assert.equal(state.revision,1);
  assert.equal(f.sql.prepare('SELECT revision FROM noor_workspaces WHERE owner_id=?').get(BUSINESS_OWNER_ID).revision,1);
  const uploaded=await send('/api/noor/files',{method:'POST',headers:{origin,'x-noor-request':'1','x-upload-id':crypto.randomUUID(),'x-file-name':'sample.txt','content-type':'text/plain'},body:'shared sample'});
  assert.equal(uploaded.status,200);
  const {attachment}=await uploaded.json();
  assert.equal(await (await send('/api/noor/files/'+attachment.fileId)).text(),'shared sample');
  const backup=await send('/api/noor/backup',jsonPost({expectedRevision:1}));
  assert.equal(backup.status,200);
  const {receiptId}=await backup.json();
  assert.equal((await send('/api/noor/backup-stream/'+receiptId)).status,200);
  const restore=await send('/api/noor/restore',jsonPost({operationId:crypto.randomUUID(),expectedRevision:1,data:state.data,receiptId,confirmed:true}));
  assert.equal(restore.status,200);
  assert.equal((await restore.json()).revision,2);
  const projectId=state.data.projects[0].id;
  const edit=await send('/api/noor/command',jsonPost({operationId:crypto.randomUUID(),expectedRevision:2,action:'projectEdit',args:{projectId,values:{name:'更新共享测试项目',category:'软件开发',owner:'测试'}}}));
  assert.equal(edit.status,200);
  assert.equal((await edit.json()).data.projects[0].name,'更新共享测试项目');
  const start=await send('/api/noor/command',jsonPost({operationId:crypto.randomUUID(),expectedRevision:3,action:'roundStart',args:{projectId,brief:'合成需求'}}));
  assert.equal(start.status,200);
  const botOnly=await send('/api/noor/command',jsonPost({operationId:crypto.randomUUID(),expectedRevision:4,action:'roundAssign',args:{projectId,round:1,assignments:[]}}));
  assert.equal(botOnly.status,403);
 }finally{f.close();}
});
test('public submission links return to the workbench without an upload form',async()=>{
 const html=fs.readFileSync('dist-showcase/public-submit.html','utf8');
 assert.match(html,/<meta http-equiv="refresh" content="0;url=\/">/);
 assert.match(html,/<a href="\/">返回工作台<\/a>/);assert.doesNotMatch(html,/<form/i);
 const redirect=await worker.fetch(new Request('https://business.ethansilas.com/public-submit.html'));
 assert.equal(redirect.status,302);assert.equal(redirect.headers.get('location'),'/#/library');
});

test('an empty shared project list keeps its empty state without a create action',()=>{
 const markup=renderNightBusiness({page:'projects',d:{projects:[]},q:new URLSearchParams(),list:[],parts:{showCreate:true,filters:''}});
 const visible=markup.replace(/<template[\s\S]*?<\/template>/g,'');
 assert.match(visible,/还没有项目/);
 assert.doesNotMatch(markup,/data-action="new-project"/);
});

test('normal display assets are delegated to the hosting platform',async()=>{const result=await worker.fetch(new Request('https://example.test/'),{ASSETS:{fetch:async()=>new Response('asset',{status:200})}});assert.equal(await result.text(),'asset');assert.equal((await worker.fetch(new Request('https://example.test/',{method:'POST'}),{})).status,405);});

test('workbench lists the eight requested agents without claiming online status',async()=>{
 const {renderAgentCards}=await import('../../public/js/agent-status.js');
 const {emptyPersonalWorkspace}=await import('../../public/js/personal-workspace.js');
 const data=emptyPersonalWorkspace(),html=renderAgentCards(data);
 const ids=[...html.matchAll(/data-agent-entry="([^"]+)"/g)].map(match=>match[1]).sort();
 assert.deepEqual(ids,['ANTIGRAVITY','CLAUDE-CODE','CODEX','DEEPSEEK','GEMINI','GROK','HERMES','LOVABLE']);
 assert.doesNotMatch(html,/登录后可在本人云端保存任务登记|正在读取 HERMES|实时在线|正在执行任务/);
 for(const id of ids)assert.match(html,new RegExp('href="#/agents\\?agent='+id+'"'));
 assert.match(renderAgentCards(data,new URLSearchParams('agent=HERMES')),/data-agent-scope="HERMES"/);
});
test('built showcase worker loads without node:crypto',async()=>{const source=fs.readFileSync('dist-showcase/_worker.js','utf8');assert.doesNotMatch(source,/node:crypto/);assert.match(source,/github:298165262#business|BUSINESS_OWNER_ID/);const bundled=await import('../../dist-showcase/_worker.js');const res=await bundled.default.fetch(new Request('https://ethansilas.com/api/noor/command',{method:'POST',body:'{}'}));assert.equal(res.status,401);assert.equal((await bundled.default.fetch(new Request('https://ethansilas.com/api/status-report'))).status,503);});
