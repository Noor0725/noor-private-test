// Synthetic compatibility checks for the generated r2 maintenance checkout only.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {READ_ONLY_MAINTENANCE} from '../../lib/noor/write-policy.mjs';
import {openQueue} from '../../lib/status/queue.mjs';
import {runQueuedReport} from '../../lib/status/queued-report.mjs';
import {handleSourceStatus,handleStatusView} from '../../lib/status/service.mjs';
import {eventHash} from '../../lib/status/contract.mjs';
import {exportStatusBackup,validateStatusBackup,handleStatusBackup} from '../../lib/status/backup.mjs';
import {saveStatusBackup,restoreStatusBackupNewDatabase} from '../../lib/status/local-backups.mjs';
import {runtimeFromBindings} from '../../lib/status/runtime.mjs';
import {renderSourceReports} from '../../public/js/source-status.js';
import {setupStatus,TEST_NOW,KEYS} from '../status/fixtures.mjs';
import {temp,observation,credentials,reportChild} from '../closure/helpers.mjs';
import {projectRoot} from '../../lib/status/local-paths.mjs';

const sources=['hermes','codex','grok','deepseek'];
const owner='synthetic-owner-a';
const observed=new Date(TEST_NOW-2000).toISOString();
const received=new Date(TEST_NOW).toISOString();
const sha=b=>createHash('sha256').update(b).digest('hex');
const disk=dir=>Object.fromEntries(fs.readdirSync(dir).sort().map(n=>[n,sha(fs.readFileSync(path.join(dir,n)))]));
const rows=sql=>JSON.stringify(['noor_status_events','noor_status_heads'].map(t=>({table:t,rows:sql.prepare('SELECT * FROM '+t+' ORDER BY rowid').all()})));

async function seeded(){
  assert.equal(READ_ONLY_MAINTENANCE,true);
  const directory=temp('maintenance-r2-'),h=setupStatus(),queues={};
  for(const source of sources){
    const q=openQueue({directory,sourceId:source});
    const first=q.allocate(observation(source,'first',{observedAt:observed}));
    const claim=q.claim('first');
    // Test fixture: server committed; Codex lost its receipt and remains pending.
    await h.runtime.store.commit(h.runtime.registry.get(source),first,eventHash(first),received);
    q.finish('first',claim.lease,source==='codex'?{ok:false,code:'connection_lost'}:{ok:true,disposition:'accepted'});
    q.allocate(observation(source,'offline',{status:'blocked',observedAt:new Date(TEST_NOW-1000).toISOString(),evidenceCode:'synthetic-input-missing'}));
    queues[source]=q.list();q.close();
  }
  return {h,directory,queues,close(){h.close();fs.rmSync(directory,{recursive:true});}};
}

function backupChild(directory,control,backup){
  return new Promise((resolve,reject)=>{
    const child=spawn(process.execPath,['scripts/manage-status-backups.mjs','--restore-new','--state-dir',directory,'--name','forbidden-restore'],{cwd:projectRoot,env:{PATH:process.env.PATH,NODE_NO_WARNINGS:'1'},stdio:['ignore','pipe','pipe','pipe','pipe']});
    let stdout='',stderr='';
    child.stdout.on('data',b=>stdout+=b);child.stderr.on('data',b=>stderr+=b);
    child.on('error',reject);
    const timeout=setTimeout(()=>{child.kill('SIGTERM');reject(Error('operator_timeout'));},10000);
    child.stdio[3].end(JSON.stringify(control));child.stdio[4].end(JSON.stringify(backup));
    child.on('exit',code=>{clearTimeout(timeout);try{resolve({code,result:JSON.parse(stdout),stdout,stderr});}catch{reject(Error('invalid_operator_output'));}});
  });
}

test('r2 maintenance retains per-source IDs, sequence, receipts and pending retry state byte-for-byte',async()=>{
  const f=await seeded();
  try{
    const before=disk(f.directory),events=rows(f.h.sql);let attempts=0;
    for(const source of sources){
      const q=openQueue({directory:f.directory,sourceId:source,readOnly:true});
      assert.deepEqual(q.list(),f.queues[source]);
      assert.deepEqual(q.list().map(r=>r.sequence),[1,2]);
      assert.equal(q.list()[0].state,source==='codex'?'pending':'sent');
      assert.throws(()=>q.allocate(observation(source,'third')),/queue_read_only/);
      assert.throws(()=>q.claim('offline'),/queue_read_only/);
      assert.throws(()=>q.finish('first','forbidden',{ok:true}),/queue_read_only/);q.close();
      for(const input of [{action:'retry',observationId:'first'},{action:'retry',observationId:'offline'},{action:'submit',observation:observation(source,'third')}]){
        const result=await runQueuedReport({directory:f.directory,credential:credentials(source),input,readOnly:false,requestImpl:()=>{attempts++;throw Error('forbidden_network');}});
        assert.equal(result.code,'maintenance_read_only');assert.equal(result.attempted,false);
      }
    }
    assert.equal(attempts,0);assert.deepEqual(disk(f.directory),before);assert.equal(rows(f.h.sql),events);
    const absent=path.join(f.directory,'must-not-create');
    assert.equal((await runQueuedReport({directory:absent,readOnly:false})).code,'maintenance_read_only');
    assert.equal(fs.existsSync(absent),false);
  }finally{f.close();}
});

test('real one-shot executable rejects synthetic submit and retry before queue or network changes',async()=>{
  const f=await seeded();
  try{
    const before=disk(f.directory);
    for(const input of [{action:'retry',observationId:'first'},{action:'submit',observation:observation('codex','new')}]){
      const result=await reportChild(f.directory,input,'codex');
      assert.equal(result.code,65);assert.equal(result.result.code,'maintenance_read_only');
      assert.equal(result.result.attempted,false);assert.equal(result.result.mode,'local-synthetic');
      assert.equal(result.stderr,'');for(const secret of Object.values(KEYS))assert.ok(!result.stdout.includes(secret));
    }
    assert.deepEqual(disk(f.directory),before);
  }finally{f.close();}
});

test('r2 owner view and independent backup preserve source IDs and both timestamps without changing events',async()=>{
  const f=await seeded();
  try{
    const before=rows(f.h.sql),queueBefore=disk(f.directory);
    const req=new Request('https://synthetic.invalid/api/status-report/view');
    const response=await handleStatusView(req,f.h.runtime,owner,{readOnly:false});
    const view=await response.json();assert.equal(response.status,200);assert.equal(view.readOnly,true);
    assert.deepEqual(view.reports.map(r=>r.sourceId),['codex','hermes']);
    for(const r of view.reports){
      assert.equal(r.eventId,f.queues[r.sourceId][0].event.eventId);assert.equal(r.sequence,1);
      assert.equal(r.observedAt,observed);assert.equal(r.receivedAt,received);
      assert.equal(r.synthetic,true);assert.equal(r.verifiedAgent,false);assert.equal(r.sourceBound,true);
    }
    const markup=renderSourceReports(view);
    assert.match(markup,/只读维护中/);assert.match(markup,/合成测试 · 未真实连接/);
    assert.ok(markup.includes(observed)&&markup.includes(received));assert.match(markup,/下载独立事件备份/);
    const backupReq=new Request('https://synthetic.invalid/api/status-report/backup');
    assert.equal((await handleStatusBackup(backupReq,f.h.runtime,null)).status,401);
    assert.equal((await handleStatusBackup(new Request(backupReq.url,{method:'POST',body:'{}'}),f.h.runtime,owner)).status,405);
    const backup=await(await handleStatusBackup(backupReq,f.h.runtime,owner)).json();
    validateStatusBackup(backup,{owner,registry:f.h.runtime.registry});
    assert.equal(backup.events.length,2);assert.equal(backup.heads.length,2);
    assert.ok(backup.events.every(e=>e.owner_id===owner&&e.observed_at===observed&&e.received_at===received));
    const other=await(await handleStatusBackup(backupReq,f.h.runtime,'synthetic-owner-b')).json();
    assert.deepEqual(other.events.map(r=>r.source_id),['deepseek','grok']);
    assert.equal(rows(f.h.sql),before);assert.deepEqual(disk(f.directory),queueBefore);
  }finally{f.close();}
});

test('maintenance independent backups append safely and never rotate or delete prior evidence',async()=>{
  const f=await seeded(),directory=temp('maintenance-backups-');
  try{
    const backup=await exportStatusBackup(f.h.runtime,owner),eventBefore=rows(f.h.sql);
    const other=await exportStatusBackup(f.h.runtime,'synthetic-owner-b');
    saveStatusBackup({backup:other,directory,owner:'synthetic-owner-b',registry:f.h.runtime.registry});
    fs.writeFileSync(path.join(directory,'unrelated.json'),'SYNTHETIC_KEEP');
    const prefix='status-'+sha(owner).slice(0,16)+'-';
    fs.writeFileSync(path.join(directory,prefix+'0-00000000-0000-0000-0000-000000000000.json'),'SYNTHETIC_CORRUPT_KEEP');
    const prior=disk(directory);let saved;
    for(let i=0;i<5;i++){
      saved=saveStatusBackup({backup,directory,owner,registry:f.h.runtime.registry,keep:2,readOnly:false});
      assert.deepEqual(saved.removed,[]);assert.equal(saved.retained.length,i+1);
      validateStatusBackup(JSON.parse(fs.readFileSync(saved.file)),{owner,registry:f.h.runtime.registry});
      assert.equal(fs.statSync(saved.file).mode&0o777,0o600);
    }
    const after=disk(directory);for(const [name,hash]of Object.entries(prior))assert.equal(after[name],hash);
    assert.equal(Object.keys(after).length,Object.keys(prior).length+5);
    const tampered=structuredClone(backup);tampered.events[0].status='failed';
    assert.throws(()=>saveStatusBackup({backup:tampered,directory,owner}),/backup_digest_mismatch/);
    assert.deepEqual(disk(directory),after);assert.equal(rows(f.h.sql),eventBefore);
  }finally{f.close();fs.rmSync(directory,{recursive:true});}
});

test('maintenance refuses restore through both library and offline operator, including false override',async()=>{
  const f=await seeded();
  try{
    const backup=await exportStatusBackup(f.h.runtime,owner),before=disk(f.directory),events=rows(f.h.sql);
    const args={backup,directory:f.directory,name:'forbidden-restore',owner,registry:f.h.runtime.registry,readOnly:false};
    assert.throws(()=>restoreStatusBackupNewDatabase(args),/maintenance_read_only/);
    const result=await backupChild(f.directory,{ownerId:owner,registry:[...f.h.runtime.registry.values()]},backup);
    assert.equal(result.code,65);assert.equal(result.result.code,'backup_operation_refused');assert.equal(result.stderr,'');
    assert.deepEqual(disk(f.directory),before);assert.equal(rows(f.h.sql),events);
  }finally{f.close();}
});

test('maintenance rejects ingest before body or credential reads; hosted status stays disabled',async()=>{
  let credentialReads=0;
  const body=new Request('https://synthetic.invalid/api/status-report',{method:'POST',body:'not-json'});
  const hostile={get keyForSource(){credentialReads++;throw Error('must_not_read');}};
  assert.equal((await handleSourceStatus(body,hostile,{readOnly:false})).status,423);
  assert.equal(body.bodyUsed,false);assert.equal(credentialReads,0);
  const runtime=runtimeFromBindings({get DB(){throw Error('must_not_access_binding');}});
  assert.equal(runtime,null);
  const view=await(await handleStatusView(new Request('https://synthetic.invalid/api/status-report/view'),runtime,owner,{readOnly:false})).json();
  assert.deepEqual(view,{enabled:false,readOnly:true,reports:[]});
  assert.equal((await handleStatusBackup(new Request('https://synthetic.invalid/api/status-report/backup'),runtime,owner)).status,503);
});
