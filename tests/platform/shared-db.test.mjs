import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {openSqlite} from '../../lib/status/sqlite-db.mjs';
import {runtimeFromBindings} from '../../lib/status/runtime.mjs';
import {handleSourceStatus,handleStatusView} from '../../lib/status/service.mjs';
import {handleStatusBackup,validateStatusBackup} from '../../lib/status/backup.mjs';
import {handleNoor} from '../../lib/noor/service.mjs';
import {READ_ONLY_MAINTENANCE} from '../../lib/noor/write-policy.mjs';
import {eventHash} from '../../lib/status/contract.mjs';
import {registry,KEYS,TEST_NOW,event,statusRequest} from '../status/fixtures.mjs';
import {parseManifestFile} from '../../public/js/manifest-client.js';

const read=p=>fs.readFileSync(new URL('../../'+p,import.meta.url),'utf8');
const migration=read('drizzle/0002_status_tables.sql');
const owner='synthetic-owner-a',at=new Date(TEST_NOW).toISOString();
const original=await parseManifestFile(new File([fs.readFileSync(new URL('../maintenance/fixtures/v052-synthetic-workspace.noor2',import.meta.url))],'synthetic.noor2'));
const customerTables=['noor_workspaces','noor_files','noor_operations','noor_backup_receipts','noor_restore_history','noor_uploads','noor_upload_parts'];
const sha=v=>createHash('sha256').update(v).digest('hex');

function customerSnapshot(sql){
  return JSON.stringify(customerTables.map(name=>({name,
    schema:sql.prepare('SELECT type,name,tbl_name,sql FROM sqlite_master WHERE tbl_name=? ORDER BY type,name').all(name),
    columns:sql.prepare('PRAGMA table_info('+name+')').all(),
    rows:sql.prepare('SELECT * FROM '+name+' ORDER BY rowid').all()
  })));
}

function setup({migrate=true}={}){
  const h=openSqlite(':memory:');
  for(const file of ['0000_pretty_punisher.sql','0001_purple_magdalene.sql'])h.sql.exec(read('drizzle/'+file));
  const value=JSON.stringify(original.data);
  h.sql.prepare('INSERT INTO noor_workspaces VALUES(?,?,?,?,?)').run(owner,52,value,'SYNTHETIC_CUSTOMER_OPERATION',at);
  h.sql.prepare('INSERT INTO noor_operations VALUES(?,?,?,?,?,?)').run(owner,'synthetic-operation','a'.repeat(64),52,'{"synthetic":true}',at);
  h.sql.prepare('INSERT INTO noor_backup_receipts VALUES(?,?,?,?,?)').run(owner,'synthetic-receipt',52,TEST_NOW+60000,0);
  h.sql.prepare('INSERT INTO noor_restore_history VALUES(?,?,?,?,?)').run(owner,'synthetic-history',51,value,at);
  h.sql.prepare('INSERT INTO noor_uploads VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').run(owner,'synthetic-upload','synthetic-key','SYNTHETIC.pdf','application/pdf',10,1,'synthetic-r2','pending',null,0,at);
  h.sql.prepare('INSERT INTO noor_upload_parts VALUES(?,?,?,?,?,?,?, ?,?)').run(owner,'synthetic-upload',1,10,'b'.repeat(64),'synthetic-etag','pending',null,0);
  for(const file of original.files)h.sql.prepare('INSERT INTO noor_files VALUES(?,?,?,?,?,?,?,?,?,?)').run(owner,file.fileId,'synthetic/'+file.fileId,file.name,file.mime,file.size,file.sha256,'SYNTHETIC_CUSTOMER_FILE','ready',at);
  const before=customerSnapshot(h.sql);
  if(migrate)h.sql.exec(migration);
  const env={DB:h.db,BUCKET:{get(){throw Error('Unexpected bucket read');},put(){throw Error('Unexpected bucket write');}},NOOR_STATUS_CONFIGURATION:JSON.stringify(registry()),...Object.fromEntries(Object.entries(KEYS).map(([k,v])=>['NOOR_STATUS_KEY_'+k.toUpperCase(),v]))};
  Object.defineProperty(env,'STATUS_DB',{get(){throw Error('Second binding must never be accessed');}});
  const runtime=runtimeFromBindings(env,{enabled:true});assert.ok(runtime);runtime.clock=()=>TEST_NOW;
  return {...h,env,runtime,before};
}
const view=(h,who=owner)=>handleStatusView(new Request('https://synthetic.invalid/api/status-report/view'),h.runtime,who);
async function populated(){
  const h=setup();
  for(const source of Object.keys(KEYS)){
    if(READ_ONLY_MAINTENANCE){const e=event(source);await h.runtime.store.commit(h.runtime.registry.get(source),e,eventHash(e),at);}
    else assert.equal((await handleSourceStatus(statusRequest(source),h.runtime)).status,202);
  }
  return h;
}

test('platform append-only migration creates only two status tables and their unique index',()=>{
  const statements=migration.replace(/--> statement-breakpoint/g,'').split(';').map(s=>s.trim()).filter(Boolean);
  assert.equal(statements.length,3);
  assert.ok(statements.every(s=>/^CREATE (TABLE `noor_status_(events|heads)`|UNIQUE INDEX `noor_status_events_source_sequence_unique` ON `noor_status_events`)/.test(s)));
  assert.doesNotMatch(migration,/\b(ALTER|DROP|INSERT|UPDATE|DELETE|TRIGGER|REFERENCES)\b/i);
  const baseline=JSON.parse(read('tests/platform/legacy-migrations.json'));
  for(const [file,hash]of Object.entries(baseline.hashes))assert.equal(sha(fs.readFileSync(new URL('../../'+file,import.meta.url))),hash,file);
  const journal=JSON.parse(read('drizzle/meta/_journal.json'));
  assert.deepEqual(journal.entries.slice(0,2),baseline.journalEntries);
  assert.equal(journal.entries.length,3);assert.equal(journal.entries[2].tag,'0002_status_tables');
});

test('migration preserves every existing customer table schema, row and index',()=>{
  const h=setup();try{
    assert.equal(customerSnapshot(h.sql),h.before);
    assert.equal(h.sql.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE type='table' AND name LIKE 'noor_status_%'").get().n,2);
    assert.equal(h.sql.prepare('SELECT COUNT(*) n FROM noor_status_events').get().n,0);
    assert.equal(h.sql.prepare('SELECT COUNT(*) n FROM noor_status_heads').get().n,0);
  }finally{h.close();}
});

test('the status adapter uses only the shared DB and closes before binding access during maintenance',()=>{
  const h=setup();try{
    assert.equal(Boolean(runtimeFromBindings(h.env)),!READ_ONLY_MAINTENANCE);
    assert.equal(runtimeFromBindings({get DB(){throw Error('disabled access');}},{enabled:false}),null);
    assert.equal(runtimeFromBindings({STATUS_DB:h.db,NOOR_STATUS_CONFIGURATION:h.env.NOOR_STATUS_CONFIGURATION},{enabled:true}),null);
    assert.ok(runtimeFromBindings(h.env,{enabled:true}));
    assert.doesNotMatch(read('cloudflare-env.d.ts'),/STATUS_DB/);
    assert.equal(customerSnapshot(h.sql),h.before);
  }finally{h.close();}
});

test('shared DB preserves owner/source isolation, idempotency and both times without customer writes',async()=>{
  const h=await populated();try{
    assert.equal(h.sql.prepare('SELECT COUNT(*) n FROM noor_status_events').get().n,4);
    const a=await(await view(h)).json(),b=await(await view(h,'synthetic-owner-b')).json();
    assert.deepEqual(a.reports.map(r=>r.sourceId),['codex','hermes']);assert.deepEqual(b.reports.map(r=>r.sourceId),['deepseek','grok']);
    assert.deepEqual((await(await view(h,'foreign')).json()).reports,[]);assert.equal((await view(h,null)).status,401);
    assert.equal(a.readOnly,READ_ONLY_MAINTENANCE);
    for(const r of [...a.reports,...b.reports]){assert.equal(r.observedAt,event(r.sourceId).observedAt);assert.equal(r.receivedAt,at);assert.equal(r.verifiedAgent,false);}
    const before=h.sql.prepare('SELECT * FROM noor_status_events ORDER BY owner_id,source_id').all();
    const replay=await handleSourceStatus(statusRequest(),h.runtime,{readOnly:false});
    assert.equal(replay.status,READ_ONLY_MAINTENANCE?423:200);
    if(!READ_ONLY_MAINTENANCE)assert.equal((await replay.json()).disposition,'duplicate');
    assert.equal((await handleSourceStatus(statusRequest('codex',event('codex'),{key:KEYS.hermes}),h.runtime)).status,READ_ONLY_MAINTENANCE?423:401);
    assert.equal((await handleSourceStatus(statusRequest('hermes',event('codex')),h.runtime)).status,READ_ONLY_MAINTENANCE?423:403);
    assert.deepEqual(h.sql.prepare('SELECT * FROM noor_status_events ORDER BY owner_id,source_id').all(),before);
    assert.equal(customerSnapshot(h.sql),h.before);
  }finally{h.close();}
});

test('maintenance-compatible reads and event backup remain scoped after shared DB migration',async()=>{
  const h=await populated();try{
    const req=new Request('https://synthetic.invalid/api/noor/state');
    const response=await handleNoor(req,h.env,owner,{readOnly:true});
    assert.equal(response.status,200);
    const state=await response.json();
    assert.equal(state.maintenanceReadOnly,true);assert.equal(state.revision,52);assert.deepEqual(state.data,original.data);
    const backupReq=new Request('https://synthetic.invalid/api/status-report/backup');
    const backup=await(await handleStatusBackup(backupReq,h.runtime,owner)).json();validateStatusBackup(backup,{owner,registry:h.runtime.registry});
    assert.equal(backup.events.length,2);assert.ok(backup.events.every(r=>r.owner_id===owner));
    assert.ok(!JSON.stringify(backup).includes('SYNTHETIC_CUSTOMER_FILE'));
    const events=JSON.stringify(h.sql.prepare('SELECT * FROM noor_status_events ORDER BY owner_id,source_id').all());
    for(const p of ['command','restore','backup','uploads/start'])assert.equal((await handleNoor(new Request('https://synthetic.invalid/api/noor/'+p,{method:'POST',body:'{}'}),h.env,owner,{readOnly:true})).status,423);
    assert.equal((await handleSourceStatus(statusRequest('hermes',event('hermes',{eventId:'forbidden',sequence:2})),h.runtime,{readOnly:true})).status,423);
    assert.equal(JSON.stringify(h.sql.prepare('SELECT * FROM noor_status_events ORDER BY owner_id,source_id').all()),events);
    assert.equal(customerSnapshot(h.sql),h.before);
  }finally{h.close();}
});

test('missing customer bucket still returns an explicit storage error without changing data',async()=>{
  const h=setup();try{
    const response=await handleNoor(new Request('https://synthetic.invalid/api/noor/state'),{DB:h.db},owner,{readOnly:true});
    assert.equal(response.status,503);
    assert.deepEqual(await response.json(),{error:'云端存储尚未就绪'});
    assert.equal(customerSnapshot(h.sql),h.before);
  }finally{h.close();}
});

test('missing append migration fails closed and request handlers never create tables',async()=>{
  const h=setup({migrate:false});try{
    assert.equal((await view(h)).status,503);
    assert.equal((await handleSourceStatus(statusRequest(),h.runtime)).status,READ_ONLY_MAINTENANCE?423:503);
    assert.equal(h.sql.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE name LIKE 'noor_status_%'").get().n,0);
    assert.equal(customerSnapshot(h.sql),h.before);
  }finally{h.close();}
});
