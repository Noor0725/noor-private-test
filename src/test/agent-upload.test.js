import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {it} from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import {handleUpload,handleActivity} from '../../lib/noor/agent-upload.mjs';
import {classify} from '../../public/js/agent-activity-client.js';

const migration = readFileSync(new URL('../../drizzle/0101_agent_uploads.sql',import.meta.url),'utf8');
const secrets = {antigravity:'alpha-test-token',codex:'codex-test-token','grok-bot':'grok-test-token'};
const text = {title:'说明',content:'正文',idempotencyKey:'key-00001'};
const file = {title:'文件',file:{name:'a.txt',mime:'text/plain',base64:btoa('hi')},idempotencyKey:'file-0001'};

function fixture(t) {
  const sqlite = new DatabaseSync(':memory:');
  t.after(()=>sqlite.close());
  sqlite.exec(migration);
  const objects = new Map();
  const db = {
    prepare(sql) {
      const bind = (...args) => {
        const stmt = sqlite.prepare(sql);
        return {bind,
          first: async()=>stmt.get(...args) ?? null,
          all: async()=>({results:stmt.all(...args)}),
          run: async()=>stmt.run(...args),
          batch: ()=>({results:stmt.all(...args)})
        };
      };
      return {bind};
    },
    async batch(statements) {
      sqlite.exec('BEGIN');
      try {
        const rows = statements.map(s=>s.batch());
        sqlite.exec('COMMIT');
        return rows;
      } catch (e) {
        sqlite.exec('ROLLBACK');
        throw e;
      }
    }
  };
  const env = {NOOR_DB:db, NOOR_UPLOADS:{put:async(k,v)=>objects.set(k,v),delete:async k=>objects.delete(k)},
    NOOR_UPLOAD_TOKEN_ANTIGRAVITY:secrets.antigravity,NOOR_UPLOAD_TOKEN_CODEX:secrets.codex,NOOR_UPLOAD_TOKEN_GROK_BOT:secrets['grok-bot'],
    NOOR_ACTIVITY_READ_TOKEN:'read-test-token'};
  const post = (agent,target,body,token=secrets[agent]) => handleUpload(new Request('https://test.invalid/api', {
    method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)
  }),env,agent,target);
  const activity = (query='',token='read-test-token',hooks={})=>handleActivity(new Request('https://test.invalid/api/activity'+query,{
    headers:token?{Authorization:'Bearer '+token}:{}}),env,hooks);
  const uploads = ()=>sqlite.prepare('SELECT * FROM agent_uploads ORDER BY rowid').all();
  const events = ()=>sqlite.prepare('SELECT * FROM agent_activity ORDER BY rowid').all();
  return {env,objects,sqlite,uploads,events,post,activity};
}

it('saves each agent’s text upload and links the saved event to its row',async t=>{
  const f=fixture(t);
  for(const agent of Object.keys(secrets)) {
    const r=await f.post(agent,'handoff',text);
    assert.equal(r.status,201);
    const {upload}=await r.json();
    assert.equal(upload.agent,agent);
    assert.equal(f.events().at(-1).upload_id,upload.id);
    assert.equal(f.events().at(-1).outcome,'saved');
  }
  assert.equal(f.uploads().length,3);
});

it('rejects all cross-agent token pairs and records the denied attempt',async t=>{
  const f=fixture(t);
  for(const agent of Object.keys(secrets)) for(const [owner,token] of Object.entries(secrets)) {
    if (owner===agent) continue;
    assert.equal((await f.post(agent,'library',text,token)).status,401);
  }
  assert.equal(f.uploads().length,0);
  assert.deepEqual(f.events().map(x=>x.outcome),Array(6).fill('unauthorized'));
});

it('handles unconfigured and accidentally shared secrets',async t=>{
  const f=fixture(t);
  delete f.env.NOOR_UPLOAD_TOKEN_GROK_BOT;
  assert.equal((await f.post('grok-bot','library',text)).status,503);
  f.env.NOOR_UPLOAD_TOKEN_GROK_BOT=secrets.codex;
  assert.equal((await f.post('codex','library',text)).status,503);
  assert.equal((await f.post('grok-bot','library',text,secrets.codex)).status,503);
});

it('requires projectId for an artifact',async t=>{
  const f=fixture(t);
  assert.equal((await f.post('codex','artifact',text)).status,400);
  assert.equal(f.events()[0].outcome,'rejected');
});

it('stores a library file in R2 and its receipt in D1',async t=>{
  const f=fixture(t);
  assert.equal((await f.post('antigravity','library',file)).status,201);
  assert.equal(f.objects.size,1);
  assert.equal(new TextDecoder().decode(f.objects.get(f.uploads()[0].r2_key)),'hi');
});

it('returns duplicates only for the same key, bytes and submission metadata',async t=>{
  const f=fixture(t);
  await f.post('codex','handoff',text);
  assert.equal((await f.post('codex','handoff',text)).status,200);
  for (const [target,changes] of [['handoff',{content:'别的'}],['library',{}],['handoff',{title:'另一标题'}]]) {
    assert.equal((await f.post('codex',target,{...text,...changes})).status,409);
  }
  assert.equal(f.uploads().length,1);
  assert.equal(f.events().filter(x=>x.outcome==='saved').length,1);
});

it('reads private activity only with an independent read token or an owner session',async t=>{
  const f=fixture(t);
  assert.equal((await f.activity('',null)).status,401);
  assert.equal((await f.activity('',secrets.codex)).status,401);
  assert.equal((await f.activity()).status,200);
  assert.equal((await f.activity('',null,{ownerSession:async()=>({ownerId:'test-owner'})})).status,200);
  f.env.NOOR_ACTIVITY_READ_TOKEN=secrets.codex;
  assert.equal((await f.activity('',secrets.codex)).status,401);
});

it('maps HTTP responses to frontend activity states',()=>{
  assert.equal(classify(200,{ok:true,items:[]}).state,'empty');
  assert.equal(classify(401,null).state,'unauthorized');
  assert.equal(classify(404,null).state,'unconfigured');
  assert.equal(classify(500,{ok:false}).state,'error');
});

it('records explicit failure reports for all agents without creating uploads',async t=>{
  const f=fixture(t);
  const report={status:'failed',target:'library',title:'文件读取',code:'source_unavailable'};
  for (const agent of Object.keys(secrets)) {
    const r=await f.post(agent,'status',report);
    assert.equal(r.status,201);
    const {activity}=await r.json();
    assert.equal(activity.uploadId,null);
    assert.equal(activity.outcome,'error');
    assert.equal(activity.detail,'source_unavailable');
  }
  assert.equal((await f.post('codex','status',{...report,status:'saved'})).status,400);
  assert.equal((await f.post('codex','status',report,secrets.antigravity)).status,401);
  assert.equal(f.uploads().length,0);
  assert.equal(f.events().filter(row=>row.outcome==='error').length,3);
});

it('preserves one complete R2 object and one saved event when requests race',async t=>{
  const f=fixture(t);
  const requests=await Promise.all(Array.from({length:8},()=>f.post('codex','library',file)));
  assert.deepEqual(requests.map(r=>r.status).sort(),[200,200,200,200,200,200,200,201]);
  const receipts=await Promise.all(requests.map(r=>r.json()));
  assert.equal(new Set(receipts.map(r=>r.upload.id)).size,1);
  assert.equal(f.uploads().length,1);
  assert.equal(f.objects.size,1);
  assert.ok(f.objects.has(f.uploads()[0].r2_key));
  assert.equal(f.events().filter(e=>e.outcome==='saved').length,1);
});

it('rolls back receipts and removes the losing R2 file when D1 activity fails',async t=>{
  const f=fixture(t);
  f.sqlite.exec("CREATE TRIGGER fail_saved BEFORE INSERT ON agent_activity WHEN NEW.outcome='saved' BEGIN SELECT RAISE(ABORT, 'unavailable'); END");
  assert.ok((await f.post('codex','library',file)).status>=500);
  assert.equal(f.objects.size,0);
  assert.equal(f.uploads().length,0);
  assert.equal(f.events()[0].outcome,'error');
  f.sqlite.exec('DROP TRIGGER fail_saved');
  assert.equal((await f.post('codex','library',file)).status,201);
});

it('retains a committed file after a lost D1 response, and retries cleanly after an R2 failure',async t=>{
  const f=fixture(t);
  const put=f.env.NOOR_UPLOADS.put;
  f.env.NOOR_UPLOADS.put=async(k,v)=>{await put(k,v);throw Error('response lost')};
  assert.ok((await f.post('codex','library',file)).status>=500);
  assert.equal(f.uploads().length,0);
  assert.equal(f.objects.size,0);
  f.env.NOOR_UPLOADS.put=put;
  const batch=f.env.NOOR_DB.batch;
  f.env.NOOR_DB.batch=async(s)=>{await batch(s);throw Error('response lost')};
  assert.equal((await f.post('codex','library',file)).status,201);
  assert.ok(f.objects.has(f.uploads()[0].r2_key));
  assert.equal((await f.post('codex','library',file)).status,200);
});

it('returns each latest saved submission even when the activity limit is one',async t=>{
  const f=fixture(t);
  for(const agent of Object.keys(secrets)) await f.post(agent,'handoff',text);
  await f.post('codex','handoff',{...text,idempotencyKey:'key-00002',title:'最近提交'});
  await f.post('codex','status',{status:'failed',target:'library'});
  const all=await (await f.activity('?limit=1')).json();
  assert.equal(all.items.length,1);
  assert.equal(all.items[0].outcome,'error');
  assert.equal(all.latestSubmissions.length,3);
  assert.equal(all.latestSubmissions.find(x=>x.agent==='codex').title,'最近提交');
  const filtered=await (await f.activity('?agent=codex&limit=1')).json();
  assert.equal(filtered.items.length,1);
  assert.equal(filtered.items[0].agent,'codex');
  assert.equal(filtered.latestSubmissions,undefined);
});

it('deduplicates multiaction retries of the same failure report', async t => {
  const f=fixture(t);
  const report={status:'failed', target:'library', idempotencyKey:'status-key-030'};
  const attempts=await Promise.all([f.post('grok-bot','status',report),f.post('grok-bot','status',report)]);
  assert.deepEqual(attempts.map(r=>r.status).sort(),[200,201]);
  assert.equal(f.events().length,1);
  assert.equal((await f.post('grok-bot','status',{...report,target:'handoff'})).status,409);
});
