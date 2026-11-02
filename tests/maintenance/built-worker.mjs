// Runs the actual compiled maintenance Worker against ephemeral local D1/R2 only.
import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';
import {Miniflare,Log,LogLevel} from 'miniflare';
import {READ_ONLY_MAINTENANCE} from '../../lib/noor/write-policy.mjs';
import {parseManifestFile} from '../../public/js/manifest-client.js';
import {eventHash} from '../../lib/status/contract.mjs';
assert.equal(READ_ONLY_MAINTENANCE,true,'Run in the generated maintenance checkout.');
const root=fileURLToPath(new URL('../../',import.meta.url)),config=JSON.parse(fs.readFileSync(path.join(root,'dist/server/wrangler.json'),'utf8'));
const fixture=await parseManifestFile(new File([fs.readFileSync(new URL('./fixtures/v052-synthetic-workspace.noor2',import.meta.url))],'synthetic.noor2'));
let outboundAttempts=0,disposed=false;
const serverDir=path.join(root,'dist/server'),modulePaths=[config.main,...fs.readdirSync(serverDir,{recursive:true}).filter(p=>p.endsWith('.js')&&p!==config.main)];
assert.deepEqual(config.d1_databases.map(b=>b.binding),['DB']);
const mf=new Miniflare({modulesRoot:serverDir,modules:modulePaths.map(p=>({type:'ESModule',path:path.join(serverDir,p)})),compatibilityDate:config.compatibility_date,compatibilityFlags:config.compatibility_flags,host:'127.0.0.1',port:0,log:new Log(LogLevel.ERROR),d1Databases:['DB'],r2Buckets:['BUCKET'],outboundService:()=>{outboundAttempts++;return new Response('LOCAL_TEST_OUTBOUND_BLOCKED',{status:503});}});
const checks=[];
const identity={'oai-authenticated-user-id':'synthetic-maintenance-owner','oai-authenticated-user-email':'synthetic@example.invalid'};
const call=(p,method='GET',body,headers=identity)=>mf.dispatchFetch('http://local.test'+p,{method,headers:{...headers,Origin:'http://local.test','X-Noor-Request':'1','Content-Type':'application/json'},...(['GET','HEAD'].includes(method)?{}:{body:JSON.stringify(body??{})})});
async function migration(db,file){const sql=fs.readFileSync(path.join(root,file),'utf8');for(const s of sql.split(';').map(s=>s.trim()).filter(Boolean))await db.prepare(s).run();}
async function dump(db,tables){const rows=[];for(const name of tables)rows.push({name,rows:(await db.prepare('SELECT * FROM '+name+' ORDER BY rowid').all()).results});return JSON.stringify(rows);}
async function customerSnapshot(db,tables){const all=[];for(const name of tables)all.push({name,schema:(await db.prepare('SELECT type,name,tbl_name,sql FROM sqlite_master WHERE tbl_name=? ORDER BY type,name').bind(name).all()).results,columns:(await db.prepare('PRAGMA table_info('+name+')').all()).results,rows:(await db.prepare('SELECT * FROM '+name+' ORDER BY rowid').all()).results});return JSON.stringify(all);}
let preservation;
try{
 const db=await mf.getD1Database('DB'),events=db,bucket=await mf.getR2Bucket('BUCKET');
 await migration(db,'drizzle/0000_pretty_punisher.sql');await migration(db,'drizzle/0001_purple_magdalene.sql');
 await db.prepare('INSERT INTO noor_workspaces(owner_id,revision,data,updated_at) VALUES(?,?,?,?)').bind(identity['oai-authenticated-user-id'],52,JSON.stringify(fixture.data),'2026-10-25T10:00:00.000Z').run();
 for(const a of fixture.entries){const bytes=await fixture.file.slice(a.offset,a.offset+a.size).arrayBuffer(),key='synthetic/'+a.fileId;await bucket.put(key,bytes);await db.prepare('INSERT INTO noor_files(owner_id,file_id,object_key,name,mime,size,sha256,content,status,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)').bind(identity['oai-authenticated-user-id'],a.fileId,key,a.name,a.mime,a.size,a.sha256,a.mime==='text/plain'?new TextDecoder().decode(bytes):null,'ready','2026-10-25T10:00:00.000Z').run();}
 const owner=identity['oai-authenticated-user-id'],at='2026-10-25T10:00:00.000Z';
 await db.prepare('INSERT INTO noor_operations VALUES(?,?,?,?,?,?)').bind(owner,'synthetic-operation','a'.repeat(64),52,'{"synthetic":true}',at).run();
 await db.prepare('INSERT INTO noor_backup_receipts VALUES(?,?,?,?,?)').bind(owner,'synthetic-receipt',52,1792922460000,0).run();
 await db.prepare('INSERT INTO noor_restore_history VALUES(?,?,?,?,?)').bind(owner,'synthetic-history',51,JSON.stringify(fixture.data),at).run();
 await db.prepare('INSERT INTO noor_uploads VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').bind(owner,'synthetic-upload','synthetic-key','SYNTHETIC.pdf','application/pdf',10,1,'synthetic-r2','pending',null,0,at).run();
 await db.prepare('INSERT INTO noor_upload_parts VALUES(?,?,?,?,?,?,?,?,?)').bind(owner,'synthetic-upload',1,10,'b'.repeat(64),'synthetic-etag','pending',null,0).run();
 const tables=['noor_workspaces','noor_files','noor_operations','noor_backup_receipts','noor_restore_history','noor_uploads','noor_upload_parts'];
 const before=await customerSnapshot(db,tables);
 await migration(db,'drizzle/0002_status_tables.sql');
 const afterMigration=await customerSnapshot(db,tables);assert.equal(afterMigration,before);
 assert.equal((await db.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE type='table' AND name LIKE 'noor_status_%'").first()).n,2);
 checks.push('The appended migration creates two status tables in the single DB; all seven populated customer tables, columns, indexes and rows are unchanged.');
 const statusEvent={schema:1,eventId:'synthetic-queued-event',taskId:'synthetic-task',sequence:2,status:'blocked',observedAt:'2026-10-25T09:59:58.000Z',evidenceCode:'synthetic-input-missing'},receivedAt='2026-10-25T10:00:00.000Z';
 await events.prepare('INSERT INTO noor_status_events VALUES(?,?,?,?,?,?,?,?,?,?,?)').bind(identity['oai-authenticated-user-id'],'synthetic-source',statusEvent.eventId,statusEvent.taskId,eventHash(statusEvent),statusEvent.sequence,statusEvent.observedAt,receivedAt,statusEvent.status,statusEvent.evidenceCode,'accepted').run();
 await events.prepare('INSERT INTO noor_status_heads VALUES(?,?,?,?,?,?,?,?,?)').bind(identity['oai-authenticated-user-id'],'synthetic-source',statusEvent.taskId,statusEvent.eventId,statusEvent.sequence,statusEvent.observedAt,receivedAt,statusEvent.status,statusEvent.evidenceCode).run();
 const eventsBefore=await dump(events,['noor_status_events','noor_status_heads']);
 for(const p of ['/api/noor/state','/api/noor/maintenance-backup','/api/status-report/view','/api/status-report/backup'])assert.equal((await call(p,'GET',undefined,{'OAI-Sites-Authorization':'Bearer SYNTHETIC_ONLY_PASSAGE'})).status,401);checks.push('No user identity: customer, owner-status and independent backup reads return 401 even with synthetic passage.');
 const state=await call('/api/noor/state');assert.equal(state.status,200);const s=await state.json();assert.equal(s.maintenanceReadOnly,true);assert.equal(s.revision,52);assert.deepEqual(s.data,fixture.data);checks.push('Built Worker reads all v052 task/report/delivery/approval fields.');
 for(const p of ['/api/noor/command','/api/noor/restore','/api/noor/backup','/api/noor/files','/api/noor/uploads/start','/api/noor/uploads/x/cancel','/api/status-report'])assert.equal((await call(p,'POST',{data:{schema:1},readOnly:false})).status,423);checks.push('Built Worker rejects customer writes, old restore and source ingestion with 423.');
 const backup=await call('/api/noor/maintenance-backup');assert.equal(backup.status,200);const saved=await parseManifestFile(new File([await backup.arrayBuffer()],'maintenance.noor2'));assert.deepEqual(saved.data,fixture.data);assert.deepEqual(saved.files,fixture.files);checks.push('Built maintenance backup round-trips new fields and attachment SHA-256.');
 const view=await call('/api/status-report/view');assert.equal(view.status,200);assert.deepEqual(await view.json(),{enabled:false,readOnly:true,reports:[]});checks.push('Built r2 owner-status route reports maintenance and keeps the hosted switch disabled.');
 const statusBackup=await call('/api/status-report/backup');assert.equal(statusBackup.status,503);assert.equal((await statusBackup.json()).error,'source_ingest_not_enabled');assert.equal((await call('/api/status-report/backup','POST')).status,405);checks.push('Built r2 independent backup route authenticates and fails closed while hosted status is disabled; POST is rejected.');
 const afterRequests=await customerSnapshot(db,tables);assert.equal(afterRequests,before);assert.equal(await dump(events,['noor_status_events','noor_status_heads']),eventsBefore);checks.push('Customer schemas, revisions, rows, receipts, uploads and separate status records remain byte-equivalent in the same DB.');
 const sha=v=>createHash('sha256').update(v).digest('hex');preservation={tables,customerBeforeSha256:sha(before),customerAfterMigrationSha256:sha(afterMigration),customerAfterRequestsSha256:sha(afterRequests),statusBeforeSha256:sha(eventsBefore),statusAfterSha256:sha(await dump(events,['noor_status_events','noor_status_heads'])),rowsPerCustomerTable:JSON.parse(before).map(t=>({table:t.name,rows:t.rows.length})),singleBinding:'DB'};
 const shell=await call('/');assert.equal(shell.status,200);assert.match(await shell.text(),/只读维护中：可查看和下载，所有写入已暂停/);checks.push('Built page contains maintenance notice and compatible backup link.');
 const ui=fs.readFileSync(path.join(root,'dist/client/js/source-status.js'),'utf8');assert.match(ui,/只读维护中/);assert.match(ui,/合成测试 · 未真实连接/);assert.match(ui,/observedAt/);assert.match(ui,/receivedAt/);assert.match(ui,/\/api\/status-report\/backup/);checks.push('Built r2 source-status UI retains source timestamps, synthetic labels and independent backup entry.');
 assert.equal(outboundAttempts,0);checks.push('No outbound requests attempted by the Worker.');
}finally{await mf.dispose();disposed=true;}
const result={passed:checks.length,checks,preservation,compiledWorkerSha256:createHash('sha256').update(fs.readFileSync(path.join(root,'dist/server',config.main))).digest('hex'),syntheticOnly:true,outboundAttempts,temporaryRuntimeDisposed:disposed,productionTouched:false};
fs.mkdirSync(path.join(root,'qa'),{recursive:true});fs.writeFileSync(path.join(root,'qa/built-worker-result.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
