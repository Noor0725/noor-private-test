import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {it} from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import {handleUpload,handleActivity} from '../../lib/noor/agent-upload.mjs';
import {handleConnectText, CONNECT_TEXT_SCHEMA} from '../../lib/noor/connect-text.mjs';
import {BUSINESS_OWNER_ID} from '../../lib/noor/upload-workspace.mjs';
import {CONNECT_OWNER_ID} from '../../lib/noor/connect-auth.mjs';
import {strictPersonal} from '../../public/js/personal-schema.js';
import {classify} from '../../public/js/agent-activity-client.js';
import showcase from '../../worker/showcase.mjs';

const migration = readFileSync(new URL('../../drizzle/0101_agent_uploads.sql',import.meta.url),'utf8');
const secrets = {antigravity:'alpha-test-token',codex:'codex-test-token','grok-bot':'grok-test-token'};
const text = {title:'说明',content:'正文',idempotencyKey:'key-00001'};
const file = {title:'文件',file:{name:'a.txt',mime:'text/plain',base64:btoa('hi')},idempotencyKey:'file-0001'};

function fixture(t) {
  const sqlite = new DatabaseSync(':memory:');
  t.after(()=>sqlite.close());
  sqlite.exec(migration);
  sqlite.exec(CONNECT_TEXT_SCHEMA);
  sqlite.exec(readFileSync(new URL('../../scripts/showcase-d1-file-tables.sql',import.meta.url),'utf8'));
  const objects = new Map();
  const db = {
    prepare(sql) {
      const bind = (...args) => {
        const stmt = sqlite.prepare(sql);
        return {bind,
          first: async()=>stmt.get(...args) ?? null,
          all: async()=>({results:stmt.all(...args)}),
          run: async()=>stmt.run(...args),
          batch: ()=>{
            const rows=stmt.all(...args);
            return {results:rows,meta:{changes:sqlite.prepare('SELECT changes() AS n').get().n}};
          }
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
  const env = {DB:db,NOOR_DB:db, NOOR_UPLOADS:{put:async(k,v)=>objects.set(k,v),delete:async k=>objects.delete(k)},
    NOOR_UPLOAD_TOKEN_ANTIGRAVITY:secrets.antigravity,NOOR_UPLOAD_TOKEN_CODEX:secrets.codex,NOOR_UPLOAD_TOKEN_GROK_BOT:secrets['grok-bot'],
    NOOR_ACTIVITY_READ_TOKEN:'read-test-token'};
  const post = (agent,target,body,token=secrets[agent]) => handleUpload(new Request('https://test.invalid/api', {
    method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)
  }),env,agent,target);
  const activity = (query='',token='read-test-token',hooks={})=>handleActivity(new Request('https://test.invalid/api/activity'+query,{
    headers:token?{Authorization:'Bearer '+token}:{}}),env,hooks);
  const uploads = ()=>sqlite.prepare('SELECT * FROM agent_uploads ORDER BY rowid').all();
  const events = ()=>sqlite.prepare('SELECT * FROM agent_activity ORDER BY rowid').all();
  async function connect(path,body,projectId) {
    const url=new URL('https://business.ethansilas.com/api/noor/connect/v1'+path);
    if(projectId) url.searchParams.set('projectId',projectId);
    const request=new Request(url,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});
    const response=await handleConnectText(request,env,{ownerId:CONNECT_OWNER_ID,businessOwnerId:BUSINESS_OWNER_ID,csrfVerified:true});
    return {status:response.status,data:await response.json()};
  }
  const business=()=>strictPersonal(JSON.parse(sqlite.prepare('SELECT data FROM noor_workspaces WHERE owner_id=?').get(BUSINESS_OWNER_ID).data));
  return {env,objects,sqlite,uploads,events,post,activity,connect,business};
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

const published={visibility:'workspace',projectId:'project-abc',projectName:'编辑项目'};

it('opens shared activity, agent details and event links only on Business, without exposing private audit rows',async t=>{
  const f=fixture(t);
  const shared={...text,...published,title:'共享交件',idempotencyKey:'shared-test-01',model:'GPT-5.4',reasoningEffort:'xhigh'};
  assert.equal((await f.post('codex','handoff',shared)).status,201);
  assert.equal((await f.post('codex','library',{...file,...published,idempotencyKey:'shared-test-02'})).status,201);
  assert.equal((await f.post('codex','handoff',{...text,title:'私有标题',idempotencyKey:'private-test-01',model:'Private Model'})).status,201);
  assert.equal((await f.post('grok-bot','handoff',{...text,title:'另一私有标题'})).status,201);
  assert.equal((await f.post('codex','status',{status:'failed',target:'handoff',title:'私有故障',code:'task_failed'})).status,201);
  assert.equal((await f.post('codex','handoff',shared,secrets.antigravity)).status,401);
  const events=f.events();
  const handoff=events.find(row=>row.title===shared.title);
  const privateEvent=events.find(row=>row.title==='私有标题');
  const path='/api/noor/agent-upload/v1/activity';
  const business='https://business.ethansilas.com';
  const send=(query,origin=business,headers)=>showcase.fetch(new Request(origin+path+query,{headers}),f.env);
  const list=await send('?limit=1');
  assert.equal(list.status,200);
  assert.equal(list.headers.get('cache-control'),'no-store');
  const {items,latestSubmissions}=await list.json();
  assert.equal(items.length,1);
  assert.ok(items[0].workspace);
  assert.deepEqual(latestSubmissions.map(row=>row.agent),['codex']);
  const scoped=await (await send('?agent=codex&limit=10')).json();
  assert.deepEqual(new Set(scoped.items.map(row=>row.target)),new Set(['handoff','library']));
  assert.equal((await send('?view=event&id='+handoff.id)).status,200);
  assert.equal((await send('?view=event&id='+privateEvent.id)).status,404);
  const single=await (await send('?view=detail&agent=codex&limit=1')).json();
  assert.equal(single.latestSpecs[0].id,handoff.id);
  assert.equal(single.latestSpecs[0].model,'GPT-5.4');
  assert.equal(single.latestSpecs[0].reasoningEffort,'XHIGH');
  const {fetchAgentDetail}=await import('../../public/js/agent-detail-data.js');
  const detail=await fetchAgentDetail('CODEX',{fetchImpl:(input,init)=>showcase.fetch(new Request(business+input,init),f.env)});
  assert.equal(detail.scope,'workspace');
  assert.deepEqual(detail.stats,{uploads:2,handoffs:1});
  assert.equal(detail.items.length,2);
  assert.equal(detail.latestFailure,null);
  assert.equal(detail.latestSpecs[0].model,'GPT-5.4');
  assert.deepEqual(detail.channel,{configured:true,verifiedAt:detail.latestSuccess.at});
  assert.equal((await send('?view=detail&agent=codex','https://ethansilas.com')).status,401);
  assert.equal((await send('','https://noor-private-test.pages.dev')).status,401);
  const tokenRead=await send('?agent=codex',business,{Authorization:'Bearer read-test-token'});
  assert.ok((await tokenRead.json()).items.some(row=>row.id===privateEvent.id));
  const ownerRead=await f.activity('?view=event&id='+privateEvent.id,null,{ownerSession:async()=>true});
  assert.equal(ownerRead.status,200);
});

it('publishes a real project, reference and exact file version in one receipt; old private rows stay private',async t=>{
  const f=fixture(t);
  await f.post('codex','handoff',text);
  assert.equal((await f.post('codex','handoff',{...text,...published})).status,409);
  assert.deepEqual((await f.connect('/state')).data.jobs,[]);
  assert.equal((await f.post('codex','library',{...text,visibility:'workspace',projectId:'unknown',idempotencyKey:'unknown-01'})).status,404);
  const library=await f.post('antigravity','library',{...text,...published});
  assert.equal(library.status,201);
  const ref=(await library.json()).upload.workspace;
  assert.ok(f.business().workspace.references.some(r=>r.materialId===ref.materialId && r.projectId===published.projectId));
  const binary={...file,...published};
  const attempts=await Promise.all(Array.from({length:5},()=>f.post('grok-bot','artifact',binary)));
  assert.deepEqual(attempts.map(r=>r.status).sort(),[200,200,200,200,201]);
  const receipts=await Promise.all(attempts.map(r=>r.json()));
  const w=receipts[0].upload.workspace;
  assert.ok(receipts.every(r=>JSON.stringify(r.upload.workspace)===JSON.stringify(w)));
  const data=f.business(),j=data.agentWork.jobs[0],m=data.workspace.materials.find(m=>m.id===w.materialId);
  assert.equal(j.deliveries[0].materialId,m.id);
  assert.equal(j.deliveries[0].materialVersionId,m.currentVersionId);
  assert.equal(m.versions[0].attachment.fileId,w.attachmentId);
  assert.equal(data.approvals.find(a=>a.id===w.approvalId).status,'pending');
  const object=f.sqlite.prepare('SELECT object_key FROM noor_files WHERE file_id=?').get(w.attachmentId);
  assert.equal(new TextDecoder().decode(f.objects.get(object.object_key)),'hi');
  assert.equal(f.objects.size,1);
  const saved=(await (await f.activity()).json()).latestSubmissions;
  const shared=saved.find(row=>row.agent==='grok-bot');
  assert.equal(shared.detail,'');
  assert.equal(shared.workspace.approvalId,w.approvalId);
  assert.deepEqual(Object.keys(shared.workspace).sort(),['projectId','target','fileId','versionId','jobId','approvalId','materialId','materialVersionId','attachmentId'].sort());
  assert.equal(saved.find(row=>row.agent==='codex').workspace,undefined);
  const scoped=(await f.connect('/state',null,published.projectId)).data;
  assert.equal(scoped.jobs[0].review.id,w.approvalId);
  assert.equal(scoped.jobs[0].result.materialId,w.materialId);
  assert.equal(scoped.jobs[0].input,null);
  assert.deepEqual((await f.connect('/state?view=queue')).data.jobs,[]);
  assert.deepEqual((await f.connect('/state')).data.projects,[{id:published.projectId,name:published.projectName}]);
});

it('routes manual instructions to the authenticating agent and keeps each re-review version and decision',async t=>{
  const f=fixture(t);
  assert.equal((await f.post('codex','library',{...text,...published})).status,201);
  const scope=published.projectId;
  const job=(await f.connect('/jobs',{operationId:crypto.randomUUID(),expectedRevision:1,title:'核对稿件',instruction:'核对第二页'},scope)).data.jobs[0];
  const args={...text,...published,jobId:job.id,idempotencyKey:'delivery-0001'};
  const submitted=await f.post('antigravity','handoff',args);
  assert.equal(submitted.status,201);
  const w=(await submitted.json()).upload.workspace;
  const review=await f.connect('/reviews/'+w.approvalId,{operationId:crypto.randomUUID(),expectedRevision:3,decision:'returned',comment:'请校对第二段'},scope);
  assert.equal(review.status,200);
  assert.equal(review.data.jobs[0].input.content,'核对第二页');
  assert.equal(review.data.jobs[0].agent,'ANTIGRAVITY');
  const fix={...args,content:'校对后的正文',idempotencyKey:'delivery-0002'};
  assert.equal((await f.post('grok-bot','handoff',fix)).status,409);
  const second=await f.post('antigravity','handoff',fix);
  assert.equal(second.status,201);
  const b=(await second.json()).upload.workspace;
  assert.equal(b.fileId,w.fileId);assert.notEqual(b.versionId,w.versionId);assert.notEqual(b.approvalId,w.approvalId);
  const confirmed=await f.connect('/reviews/'+b.approvalId,{operationId:crypto.randomUUID(),expectedRevision:5,decision:'confirmed',comment:''},scope);
  assert.equal(confirmed.data.jobs[0].status,'confirmed');
  assert.deepEqual(f.business().approvals.map(a=>a.status),['returned','confirmed']);
  assert.equal((await f.post('antigravity','handoff',{...fix,content:'其他版本',idempotencyKey:'delivery-0003'})).status,409);
});

it('shares only explicitly published global text, includes no project jobs or bodies in the queue',async t=>{
  const f=fixture(t);
  const args={...text,visibility:'workspace'};
  const all=await Promise.all(Object.keys(secrets).map(agent=>f.post(agent,'handoff',args)));
  assert.deepEqual(all.map(r=>r.status),[201,201,201]);
  const global=(await f.connect('/state')).data;
  assert.equal(global.jobs.length,3);assert.ok(global.jobs.every(j=>j.status==='pending_review'&&j.input===null));
  assert.equal(global.projects.length,0);
  const queue=(await f.connect('/state?view=queue')).data.jobs;
  assert.ok(queue.every(j=>Object.keys(j).sort().join()==='agent,id,provenance,status,title'&&j.provenance==='upload'));
  assert.deepEqual(new Set(queue.map(j=>j.agent)),new Set(['CODEX','ANTIGRAVITY','GROK BOT']));
  assert.equal((await f.post('codex','library',text)).status,409);
  assert.equal((await f.post('codex','library',{...text,idempotencyKey:'private-00002'})).status,201);
  assert.equal((await f.connect('/state')).data.jobs.length,3);
  const before=(await f.connect('/state')).data;
  const handled=await f.connect('/reviews/'+before.jobs[0].review.id,{operationId:crypto.randomUUID(),expectedRevision:3,decision:'confirmed',comment:''});
  assert.equal(handled.status,200);assert.equal(handled.data.jobs[0].status,'confirmed');
});

it('rolls back file, workspace, receipt and review together on a database error and safely retries',async t=>{
  const f=fixture(t);
  f.sqlite.exec("CREATE TRIGGER fail_file BEFORE INSERT ON noor_files BEGIN SELECT RAISE(ABORT, 'unavailable'); END");
  const args={...file,...published};
  assert.equal((await f.post('grok-bot','artifact',args)).status,500);
  assert.deepEqual((await f.connect('/state')).data.projects,[]);
  assert.equal(f.uploads().length,0);assert.equal(f.objects.size,0);
  f.sqlite.exec('DROP TRIGGER fail_file');
  assert.equal((await f.post('grok-bot','artifact',args)).status,201);
  assert.equal(f.business().approvals.length,1);assert.equal(f.objects.size,1);
});

it('keeps per-agent lifetime counts and verified events separate from its recent page',async t=>{
  const f=fixture(t);
  const owner={ownerSession:async()=>({ownerId:'owner'})};
  const get=async(url,token=null)=>f.activity(url,token,owner);
  const query='?view=detail&agent=codex&limit=2';
  assert.equal((await f.post('codex','handoff',text)).status,201);
  assert.equal((await f.post('codex','handoff',text)).status,200);
  assert.equal((await f.post('grok-bot','handoff',text)).status,201);
  const failed=await f.post('codex','status',{status:'failed',target:'library',title:'network issue',code:'transfer_failed',idempotencyKey:'failure-key-abcd'});
  assert.equal(failed.status,201);
  const verified=(await failed.json()).activity.at;
  const unauthorizedAt=new Date(Date.parse(verified)+1000).toISOString();
  const insert=f.sqlite.prepare("INSERT INTO agent_activity (id,agent,target,outcome,detail,created_at) VALUES (?,'codex','library','unauthorized','unauthorized',?)");
  for(let i=0;i<205;i++)insert.run('act_'+crypto.randomUUID(),unauthorizedAt);
  const saved=f.events().find(r=>r.agent==='codex'&&r.outcome==='saved');
  const selected=await (await get(query)).json();
  assert.equal(selected.items.length,2);
  assert.equal(selected.latestSuccess.id,saved.id);
  assert.equal(selected.latestFailure.id,selected.items[0].id);
  assert.deepEqual(selected.stats,{total:208,uploads:1,success:1,failed:206,duplicates:1,lastEventAt:unauthorizedAt});
  assert.deepEqual(selected.channel,{configured:true,tokenConfigured:true,d1Bound:true,r2Bound:true,verifiedAt:verified});
  const event=await (await get('?view=event&id='+saved.id)).json();
  assert.equal(event.item.id,saved.id);
  assert.equal((await get('?view=event&id=act_'+crypto.randomUUID())).status,404);
  assert.equal((await get('?view=event&id=foo')).status,400);
  for(const route of [query,'?view=event&id='+saved.id]){
    for(const token of [null,secrets.codex,'read-test-token'])assert.equal((await f.activity(route,token)).status,401);
  }
  const empty=await (await get('?view=detail&agent=antigravity')).json();
  assert.equal(empty.stats.total,0);assert.equal(empty.stats.uploads,0);assert.equal(empty.channel.verifiedAt,null);
  assert.equal(empty.latestFailure,null);assert.equal(empty.latestSuccess,null);
  f.env.NOOR_UPLOAD_TOKEN_CODEX=secrets.antigravity;
  delete f.env.NOOR_UPLOADS;
  const unavailable=await (await get(query)).json();
  assert.deepEqual(unavailable.channel,{configured:false,tokenConfigured:false,r2Bound:false,d1Bound:true,verifiedAt:verified});
  delete f.env.NOOR_DB;
  assert.equal((await f.activity(query,null)).status,401);
  assert.equal((await get(query)).status,503);
});

it('resolves authenticated details and older event deep links without granting uploads or reads to other seats',async t=>{
  const {agentDetailIdentity,fetchAgentDetail,fetchAgentEvent}=await import('../../public/js/agent-detail-data.js');
  const {isAgentEventId}=await import('../../public/js/upload-contract.js');
  const f=fixture(t);
  await f.post('codex','handoff',{...text,visibility:'workspace'});
  const fetchImpl=(input,options)=>{
    assert.equal(options.method,'GET');assert.equal(options.credentials,'same-origin');
    return f.activity(new URL(input,'https://test.invalid').search,null,{ownerSession:async()=>({ownerId:'owner'})});
  };
  const detail=await fetchAgentDetail('CODEX',{fetchImpl});
  assert.equal(detail.state,'ok');assert.equal(detail.stats.uploads,1);assert.equal(detail.items.length,1);
  const item=detail.latestSuccess;assert(isAgentEventId(item.id));assert.match(item.href,/agentEvent=1/);
  assert.deepEqual((await fetchAgentEvent(item.id,{fetchImpl})).item,item);
  assert.deepEqual(await fetchAgentEvent('malformed',{fetchImpl}),{state:'missing',item:null});
  assert.equal((await fetchAgentEvent('act_'+crypto.randomUUID(),{fetchImpl})).state,'missing');
  assert.equal((await fetchAgentDetail('Codex',{fetchImpl:()=>f.activity('?view=detail&agent=codex',null)})).state,'unauthorized');
  const unexpected=()=>{throw Error('Unexpected network access');};
  for(const name of ['Claude Code','DeepSeek','Gemini','Lovable']){
    assert.equal((await fetchAgentDetail(name,{fetchImpl:unexpected})).state,'unsupported');
    assert.equal(agentDetailIdentity(name).upload,false);
  }
  assert.equal((await fetchAgentDetail('Grok Bot',{local:true,fetchImpl:unexpected})).state,'local');
  assert.equal(agentDetailIdentity('grok').slug,'grok-bot');assert.equal(agentDetailIdentity('KIMI'),null);
});

it('reads only real local Hermes runs, limits task reads, and drops private output',async()=>{
  const {fetchAgentDetail}=await import('../../public/js/agent-detail-data.js');
  const tasks=Array.from({length:11},(_,i)=>({id:'task-'+i}));
  const files=tasks.map(row=>({id:'text-'+row.id,type:'text'}));
  const calls=[];
  const fetchImpl=async path=>{
    const taskId=new URL(path,'http://localhost').searchParams.get('taskId');calls.push(taskId);
    return Response.json({job:taskId==='task-9'?{id:'run',taskId,status:'completed',startedAt:'2026-01-01T00:00:00Z',finishedAt:'2026-01-01T00:01:00Z',result:'private result'}:null});
  };
  const data=await fetchAgentDetail('HERMES',{local:true,data:{tasks,files},fetchImpl});
  assert.equal(calls.length,8);assert.equal(data.reportState,'ok');assert.equal(data.reports.length,1);
  assert.equal(data.reports[0].taskId,'task-9');assert.equal(data.stats,null);assert(!JSON.stringify(data).includes('private result'));
  const offline=await fetchAgentDetail('Hermes',{fetchImpl:async()=>Response.json({error:'closed'},{status:503})});
  assert.equal(offline.reportState,'unconfigured');assert.equal(offline.channel,null);
});

it('binds a completion and its original instruction to a single project handoff and review',async t=>{
  const f=fixture(t), instruction={title:'核对两种设备',content:'请复核本次交付的实际页面。'};
  const args={...text,...published,instruction,completionDigest:'a'.repeat(64)};
  for(const agent of Object.keys(secrets)){
    const body={...args,projectId:'finish-'+agent};
    const first=await f.post(agent,'handoff',body);
    assert.equal(first.status,201);
    const receipt=(await first.json()).upload.workspace;
    assert.equal(receipt.completionDigest,body.completionDigest);
    const {jobs:[job]}=(await f.connect('/state',null,body.projectId)).data;
    assert.equal(job.title,instruction.title);
    assert.equal(job.input.content,instruction.content);
    assert.equal(job.review.id,receipt.approvalId);
    assert.equal(job.status,'pending_review');
    assert.equal((await f.post(agent,'handoff',body)).status,200);
    assert.equal((await f.post(agent,'handoff',{...body,completionDigest:'b'.repeat(64)})).status,409);
    assert.equal((await f.post(agent,'handoff',{...body,instruction:{...instruction,content:'新指令'}})).status,409);
    const audit=f.events().find(e=>e.agent===agent&&e.outcome==='saved');
    assert.ok(!audit.detail.includes(instruction.content)&&!audit.detail.includes(instruction.title));
    assert.equal(f.uploads().filter(u=>u.agent===agent).length,1);
  }
  for (const body of [{...text,instruction},{...args,jobId:'ct_job_abc'},
    {...args,instruction:{...instruction,extra:1}},{...args,completionDigest:'unspecified'}])
    assert.equal((await f.post('codex','handoff',body)).status,400);
  assert.equal((await f.post('codex','artifact',args)).status,400);
});
