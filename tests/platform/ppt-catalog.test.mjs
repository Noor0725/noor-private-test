import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {setup,id,sha,pdf} from '../upload/harness.mjs';
import worker,{BUSINESS_OWNER_ID as owner} from '../../worker/showcase.mjs';
import {machineWorkspace,machineCommand} from '../../lib/noor/service.mjs';
import {assetKey,catalogRecord} from '../../lib/noor/ppt-manifest.mjs';
import {UPLOAD_ROOT} from '../../public/js/upload-contract.js';
import {defaultPlan} from '../../public/js/order-policy.js';

const site='https://business.ethansilas.com',bot='grok-bot';
const example = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
const entry=(who,action)=>UPLOAD_ROOT+'/'+who+'/'+action;
const catalog=q=>entry(bot,'ppt/catalog?q='+encodeURIComponent(q));
const blank=()=>({name:'选材演练',category:'PPT',order:{channel:'direct',templateId:'standard-pitch',
  firstReview:'2027-03-01T10:00',dueTime:'15:00'},deadline:'2027-03-01',brief:'合成数据，三页样稿',acceptance:'PPTX'});

function fixture(){
  const {env,sql,objects}=setup();
  for(const file of ['0101_agent_uploads','0103_ppt_assets']){
    sql.exec(readFileSync(new URL('../../drizzle/'+file+'.sql',import.meta.url),'utf8'));
  }
  const privateObjects=new Map();
  const head=async key=>privateObjects.has(key)?{size:privateObjects.get(key).length}:null;
  const bucket={head,async get(key){
    const b=privateObjects.get(key);
    return b?{size:b.length,body:new Response(b).body}:null;
  }};
  Object.assign(env,{NOOR_DB:env.DB,NOOR_UPLOADS:env.BUCKET,NOOR_PPT_ASSETS:bucket});
  const names=['grok-bot','codex','antigravity'],tokens={};
  for(const who of names)env['NOOR_UPLOAD_TOKEN_'+who.toUpperCase().replace('-','_')]=tokens[who]=id();
  const get=(who,path,body,origin=site)=>worker.fetch(new Request(origin+path,{
    method:body?'POST':'GET',headers:{...(who?{Authorization:'Bearer '+tokens[who]}:{}),'Content-Type':'application/json'},
    body:body?JSON.stringify(body):undefined}),env);
  const json=async(who,path,status=200,body)=>{
    const resp=await get(who,path,body),obj=await resp.json();assert.equal(resp.status,status,JSON.stringify(obj.error));return obj;
  };
  const browse=async(q='创业路演')=>json(bot,catalog(q));
  const put=async(change={},raw={})=>{
    // Storage fixtures exercise transport and selection. They are not actual client decks.
    const contents={body:example,design:Buffer.from('# Type and spacing'),deck:Buffer.from('In-memory deck bytes'),...raw};
    const m={id:'folio',version:'r1',label:'创业项目路演',topic:'standard-pitch',usage:'从使用场景进入产品和成本',
      tags:['产品路径','同口径','证据页'],rights:'original',licenceRef:'internal-01',until:null,
      files:Object.keys(contents).map(k=>({kind:k,slot:k,mime:{body:'image/png',design:'text/markdown',
        deck:'application/vnd.openxmlformats-officedocument.presentationml.presentation'}[k],
        size:contents[k].length,sha256:sha(contents[k])})),...change};
    const row=await catalogRecord(m);
    const keys=Object.keys(row);
    sql.prepare('INSERT INTO noor_ppt_assets('+keys+',published_at) VALUES ('+keys.map(()=>'?').join(',')+',?)').run(...Object.values(row),Date.now());
    for(const f of m.files)privateObjects.set(assetKey(m,f),contents[f.slot]);
    return {m,pick:{id:m.id,version:m.version,sha256:row.digest},contents};
  };
  const order=(picks,agent='codex')=>{
    const project=blank(),plan={...defaultPlan(project),stage:'sample',mode:agent};
    return {...project,plan,pptAssets:picks,operationId:id(),assignments:[{agent,instruction:'用 PPT Master 生成样稿'}]};
  };
  const send=(body,status=201)=>json(bot,entry(bot,'dispatch'),status,body);
  const queue=async who=>(await json(who,entry(who,'rounds'))).queue;
  const dbCount=table=>sql.prepare('SELECT count(*) AS n FROM '+table).get().n;
  const dbRead=()=>machineWorkspace(env,owner);
  const decide=async args=>{
    const {revision:expectedRevision}=await dbRead();
    const r=await machineCommand(env,owner,{action:'roundDecide',args,operationId:id(),expectedRevision},{roundAuthority:'owner'});
    const payload=await r.json();assert.equal(r.status,200,payload.error);return payload.result;
  };
  return {env,sql,objects,privateObjects,put,get,json,browse,order,send,queue,dbRead,dbCount,decide};
}

test('business browses an inner preview and design, then only the assigned CLI gets the pinned edition',async()=>{
  const f=fixture();
  const {pick,contents}=await f.put();
  const catalogPage=await f.browse();
  assert.equal(catalogPage.storage,'private');
  assert.equal(catalogPage.standards[0].id,'standard-pitch');
  assert.equal((await f.browse('创业 路演')).items[0].pick.sha256,pick.sha256);
  assert.equal((await f.browse('BP')).items[0].title,'创业项目路演');
  const [item]=catalogPage.items;
  assert.deepEqual(item.pick,pick);
  assert.deepEqual(item.files.map(t=>t.kind),['body','design']);
  assert.ok(!JSON.stringify(item).includes('internal-01'));
  const path=item.files[0].path;
  for(const t of item.files){
    const response=await f.get(bot,t.path);
    assert.equal(response.status,200);assert.equal(response.headers.get('x-content-sha256'),t.sha256);
    assert.match(response.headers.get('cache-control'),/no-store/);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()),contents[t.kind]);
  }
  await f.json(bot,path.replace('slot=body','slot=deck'),403);
  assert.equal((await f.get(null,catalog(''))).status,401);
  assert.equal((await f.get('codex',entry('codex','ppt/catalog'))).status,403);
  assert.equal((await f.get(bot,catalog(''),{},site)).status,405);
  const body=f.order([pick]);
  const {projectId}=await f.send(body);
  assert.ok((await f.send(body,200)).replayed);
  assert.equal(f.dbCount('noor_ppt_choices'),1);assert.equal(f.dbCount('noor_files'),0);
  assert.equal(f.objects.size,0);
  assert.deepEqual(await f.queue('antigravity'),[]);
  const [row]=await f.queue('codex');
  assert.equal(row.projectId,projectId);
  const [selected]=row.pptAssets;
  assert.deepEqual(selected.pick,pick);
  assert.equal(row.sources.length,0);
  const file=selected.files.find(t=>t.kind==='deck');
  const result=await f.get('codex',file.path);
  assert.equal(result.status,200);
  assert.deepEqual(Buffer.from(await result.arrayBuffer()),contents.deck);
  assert.match(result.headers.get('content-disposition'),/^attachment/);
  for(const [who,url] of [
    ['antigravity',file.path.replace('/codex/','/antigravity/')],
    ['codex',file.path.replace('round=1','round=2')],
    ['codex',file.path.replace(projectId,'other-project')],
  ])assert.equal((await f.get(who,url)).status,403);
  const state=await f.dbRead();
  assert.ok(!JSON.stringify(state.data).includes(pick.sha256));
  assert.ok(!JSON.stringify(state.data).includes('folio'));
});

test('workspace at 100 MiB still selects a private asset without adding work files',async()=>{
  const f=fixture(),{pick}=await f.put();
  f.sql.prepare('INSERT INTO noor_files VALUES(?,?,?,?,?,?,?,?,?,?)')
    .run(owner,'f_'+id(),'test','old.txt','text/plain',100*1024*1024,'a'.repeat(64),null,'pending',new Date().toISOString());
  await f.send(f.order([pick],'antigravity'));
  assert.deepEqual((await f.queue('antigravity'))[0].pptAssets[0].pick,pick);
  assert.equal(f.dbCount('noor_files'),1);assert.equal(f.objects.size,0);
  assert.equal(f.sql.prepare('SELECT sum(size) AS total FROM noor_files').get().total,100*1024*1024);
});

test('no binding means standards only, no fallback into the project bucket',async()=>{
  const f=fixture(),{pick}=await f.put();
  f.env.NOOR_PPT_ASSETS=f.env.BUCKET;
  const p=await f.browse('BP');assert.equal(p.storage,'unbound');assert.deepEqual(p.items,[]);
  assert.equal(p.standards[0].id,'standard-pitch');
  await f.send(f.order([pick]),503);assert.equal(f.dbCount('noor_ppt_choices'),0);
  delete f.env.NOOR_PPT_ASSETS;
  const {pptAssets,...plain}=f.order([pick]);assert.ok(pptAssets);
  await f.send(plain);assert.equal((await f.queue('codex')).length,1);
});

test('PPT list contains twelve presentation directions plus the speech card, never the prose report',async()=>{
  const f=fixture();
  const ids=(await f.browse('')).standards.map(s=>s.id).sort();
  assert.deepEqual(ids,['pitch','proposal','defense','lesson','performance','retrospective','product','portfolio',
    'self-intro','school-report','finance','course','speech'].map(id=>'standard-'+id).sort());
  await assert.rejects(f.put({topic:'standard-report'}),/字段/);
});

test('expired, unlicensed, missing files, repeated and altered picks leave no project or assignment behind',async()=>{
  const f=fixture();
  await assert.rejects(f.put({rights:'local-only'}),/仅限本机/);
  await assert.rejects(f.put({files:[]}),/正文/);
  await assert.rejects(f.put({label:'/Users/person/private'}),/字段/);
  const expired=await f.put({id:'past',until:1});
  const {pick,m}=await f.put();
  assert.equal((await f.browse()).items.length,1);
  await f.send(f.order([expired.pick]),409);await f.send(f.order([pick,pick]),400);
  await f.send(f.order([{...pick,sha256:'0'.repeat(64)}]),409);
  await f.send(f.order([{...pick,location:'/private'}]),400);
  f.privateObjects.delete(assetKey(m,m.files[0]));
  await f.send(f.order([pick]),409);
  assert.equal((await f.dbRead()).data.projects.length,0);
  assert.equal(f.dbCount('noor_ppt_choices'),0);
  assert.equal(f.dbCount('noor_operations'),0);
});

test('a replacement edition never changes an assigned copy, withdrawal blocks only its job',async()=>{
  const f=fixture(),first=await f.put();
  await f.send(f.order([first.pick]));
  const path=(await f.queue('codex'))[0].pptAssets[0].files[0].path;
  f.sql.exec("UPDATE noor_ppt_assets SET status='retained'");
  const second=await f.put({version:'r2'});
  assert.deepEqual((await f.browse()).items[0].pick,second.pick);
  assert.deepEqual((await f.queue('codex'))[0].pptAssets[0].pick,first.pick);
  await f.send(f.order([first.pick]),409);
  await f.send(f.order([second.pick]));
  assert.equal((await f.get('codex',path)).status,200);
  f.sql.exec("UPDATE noor_ppt_assets SET status='withdrawn' WHERE version_id='r1'");
  assert.equal((await f.get('codex',path)).status,409);
  const rows=await f.queue('codex');
  assert.equal(rows.filter(x=>x.blocked).length,1);
  assert.equal(rows.filter(x=>x.pptAssets).length,1);
  assert.throws(()=>f.sql.exec("UPDATE noor_ppt_assets SET label='bad'"),/new version/);
});

test('withdrawal between preflight and D1 commit rolls the order and the choices back together',async()=>{
  const f=fixture(),{pick}=await f.put();
  const original=f.env.NOOR_PPT_ASSETS.head;
  f.env.NOOR_PPT_ASSETS.head=async k=>{
    f.sql.exec("UPDATE noor_ppt_assets SET status='withdrawn'");return original(k);
  };
  await f.send(f.order([pick]),503);
  assert.equal(f.dbCount('noor_ppt_choices'),0);
  assert.equal((await f.dbRead()).data.projects.length,0);
  assert.equal(f.dbCount('noor_operations'),0);
});

test('R2 digest errors, slot confusion and empty reads fail closed',async()=>{
  const f=fixture(),{m}=await f.put();
  const preview=(await f.browse()).items[0].files[0].path;
  f.privateObjects.set(assetKey(m,m.files[0]),Buffer.alloc(example.length,0));
  assert.equal((await f.get(bot,preview)).status,409);
  assert.equal((await f.get(bot,preview.replace('slot=body','slot=nope'))).status,403);
  f.privateObjects.clear();assert.equal((await f.get(bot,preview)).status,409);
});

test('the shared catalogue and D1 select the same subjects for the seven required queries',async()=>{
  const f=fixture();
  const entries=[['self-intro','个人简历'],['school-report','学校汇报'],['finance','财务报告'],
    ['pitch','创业路演'],['pitch','创业 路演'],['pitch','BP'],['lesson','公开课']];
  for(const id of new Set(entries.map(([slug])=>slug)))await f.put({id,topic:'standard-'+id,label:'示意正文',tags:['清晰构图']});
  for(const [slug,q] of entries){
    const page=await f.browse(q);
    assert.equal(page.standards[0].id,'standard-'+slug,q);
    assert.deepEqual(page.items.map(x=>x.pick.id),[slug],q);
  }
  assert.deepEqual((await f.browse('不存在的修饰词 财务报告')).items,[]);
  assert.equal(f.dbCount('noor_operations'),0);assert.equal(f.dbCount('noor_files'),0);
  assert.equal(f.dbCount('noor_ppt_choices'),0);assert.equal(f.dbCount('noor_workspaces'),0);
});
test('catalogue returns stable pages of limited metadata with no cross-project records',async()=>{
  const f=fixture();
  for(let i=0;i<23;i++)await f.put({id:'d'+i});
  const a=await f.browse('BP'),b=await f.json(bot,catalog('BP')+'&page=2');
  assert.equal(a.more,true);assert.equal(b.more,false);
  assert.equal(a.items.length,20);assert.equal(b.items.length,3);
  assert.equal(new Set([...a.items,...b.items].map(t=>t.pick.id)).size,23);
  assert.equal(f.dbCount('noor_operations'),0);
});
test('large files stream with a verified digest; changing their body fails client completion',async()=>{
  const f=fixture(),bytes=Buffer.alloc(4*1024*1024+1,9);
  const {m,pick}=await f.put({},{deck:bytes});
  await f.send(f.order([pick]));
  const file=(await f.queue('codex'))[0].pptAssets[0].files.find(t=>t.slot==='deck');
  assert.equal(sha(new Uint8Array(await (await f.get('codex',file.path)).arrayBuffer())),file.sha256);
  f.privateObjects.set(assetKey(m,m.files.find(x=>x.slot==='deck')),Buffer.alloc(bytes.length,0));
  const response=await f.get('codex',file.path);
  await assert.rejects(response.arrayBuffer(),/校验失败/);
});

test('an approved sample keeps its exact version through a new issue and round change, never a silent swap',async()=>{
  const f=fixture(),first=await f.put();
  const {projectId}=await f.send(f.order([first.pick]));
  const [initial]=await f.queue('codex');
  const path=initial.pptAssets[0].files[0].path;
  await assert.rejects(f.decide({projectId,round:1,decision:'advanced'}));
  for(const role of ['main','preview']){
    const file=role==='main'?{name:'example.txt',mime:'text/plain',base64:btoa('Synthetic checkout')}:
      {name:'sample.pdf',mime:'application/pdf',base64:pdf(184).toString('base64')};
    await f.json('codex',entry('codex','artifact'),201,{file,title:'合成测试',visibility:'workspace',
      projectId,round:1,role,idempotencyKey:id()});
  }
  f.sql.exec("UPDATE noor_ppt_assets SET status='retained'");
  const next=await f.put({version:'r2'});
  assert.deepEqual((await f.browse()).items[0].pick,next.pick);
  await f.decide({projectId,round:1,decision:'advanced'});
  assert.equal((await f.get('codex',path)).status,403);
  const [entry2]=await f.queue(bot);
  assert.equal(entry2.plan.stage,'full');
  assert.deepEqual(entry2.previous.pptAssets,[first.pick]);
  const body={operationId:id(),projectId,round:2,pptAssets:entry2.previous.pptAssets,
    assignments:[{agent:'codex',instruction:'沿用已确认的样稿制作全稿'}]};
  assert.deepEqual(entry2.approvedSample.pptAssets,[first.pick]);
  await f.send({...body,pptAssets:undefined,operationId:id()},409);
  await f.send({...body,pptAssets:[next.pick],operationId:id()},409);
  assert.equal(f.dbCount('noor_ppt_choices'),1);
  await f.send(body);
  const [task]=await f.queue('codex');
  assert.deepEqual(task.pptAssets[0].pick,first.pick);
  assert.equal(task.approvedSample.round,1);
  assert.equal(task.approvedSample.outputs.length,2);
  assert.doesNotMatch(task.productionGuidance,/quick-generate/);
  assert.match(task.productionGuidance,/Create Template/);
  assert.ok(!task.order&&!task.description);
  for(const role of ['main','preview']){
    const file=role==='main'?{name:'full.txt',mime:'text/plain',base64:btoa('Synthetic full demo')}:
      {name:'full.pdf',mime:'application/pdf',base64:pdf(292).toString('base64')};
    await f.json('codex',entry('codex','artifact'),201,{file,title:'合成全稿',visibility:'workspace',
      projectId,round:2,role,idempotencyKey:id()});
  }
  await f.decide({projectId,round:2,decision:'returned',resample:'sample',comment:'更换设计'});
  const [third]=await f.queue(bot);
  assert.equal(third.plan.stage,'sample');
  assert.equal(third.approvedSample,undefined);
  await f.send({...body,operationId:id(),round:3,pptAssets:[next.pick]});
  const [fresh]=await f.queue('codex');
  assert.deepEqual(fresh.pptAssets[0].pick,next.pick);
  assert.match(fresh.productionGuidance,/quick-generate/);
});

test('every channel enforces a real sample before full work and isolates operating fields from both writers',async()=>{
  for(const channel of ['direct','qwj','other']){
    const f=fixture();
    try{
      const project=blank();
      Object.assign(project.order,{channel,externalId:'D00031',templateId:'standard-finance'});
      project.brief='核实应收和本期回款 12 万元。\n委托费用：另见私信\n【商务运营】结算节点待确认';
      const plan=defaultPlan(project),tasks=[{agent:'codex',instruction:'复算收入差异\n对外水印：内部约定'}];
      const intake=override=>({...project,operationId:id(),plan:{...plan,...override},assignments:tasks});
      for(const override of [{stage:'full'},{mode:'team'},{mode:'both'},{preview:false},{host:'mac'}]){
        await f.send(intake(override),400);
      }
      assert.equal((await f.dbRead()).data.projects.length,0);
      for(const [writer,peer] of [['codex','antigravity'],['antigravity','codex']]){
        project.order.externalId=writer==='codex'?'D00031':'D00032';
        const body=intake({mode:writer+'-peer'});
        body.assignments=[{...tasks[0],agent:peer}];
        await f.send(body,400);
        body.assignments=[{...tasks[0],agent:writer}];
        const receipt=await f.send(body);
        assert.equal(receipt.reviewTask.reviewer,peer);
        assert.equal(receipt.reviewTask.readOnly,true);
        const task=(await f.queue(writer)).find(t=>t.projectId===receipt.projectId);
        assert.equal(task.plan.stage,'sample');
        assert.deepEqual(task.missingRoles,['main','preview']);
        assert.equal(task.originalBrief,'核实应收和本期回款 12 万元。');
        assert.equal(task.instruction,'复算收入差异');
        assert.match(task.scope,/最长标题.*图表.*实物.*后半段/);
        assert.match(task.productionGuidance,/核币种、期间、合并范围/);
        assert.match(task.productionGuidance,/quick-generate/);
        assert.doesNotMatch(JSON.stringify(task),/D0003|委托费用|结算节点|对外水印|平台报酬|接单倒排|代为审批/);
        assert.equal((await f.queue(peer)).some(t=>t.projectId===receipt.projectId),false);
        await assert.rejects(f.decide({projectId:receipt.projectId,round:1,decision:'confirmed',receipt:true}));
        await assert.rejects(f.decide({projectId:receipt.projectId,round:1,decision:'advanced',receipt:true}));
      }
      assert.equal(f.dbCount('noor_ppt_choices'),0);
    }finally{f.sql.close();}
  }
});

test('no implicit opening of full work when the order object is absent',async()=>{
  const f=fixture();
  try{
    const body={name:'模拟汇报',category:'PPT',deadline:'2027-03-14',brief:'按给定记录制作',operationId:id(),
      assignments:[{agent:'codex',instruction:'做样稿'}]};
    await f.send({...body,plan:{mode:'codex',stage:'full',host:'grok',preview:true}},400);
    const {projectId}=await f.send(body);
    const [job]=await f.queue('codex');
    assert.equal(job.projectId,projectId);
    assert.equal(job.plan.stage,'sample');
    assert.equal(job.plan.preview,true);
  }finally{f.sql.close();}
});
