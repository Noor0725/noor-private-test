import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { promisify } from 'node:util';
import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { once } from 'node:events';
import test from 'node:test';
import { setup, pdf } from '../upload/harness.mjs';
import worker,{ BUSINESS_OWNER_ID } from '../../worker/showcase.mjs';
import { machineWorkspace } from '../../lib/noor/service.mjs';
import { projectRoundMarkup } from '../../public/js/project-round-view.js';
import { projectPhase } from '../../public/js/project-rounds.js';
import { archiveEntries } from '../../public/js/source-archive.js';
import { workspaceLetters } from '../../public/js/letter-state.js';
import { replyDraft } from '../../public/js/order-replies.js';
import { orderTemplates } from '../../public/js/order-templates.js';
import { intakePacket, orderPacket, rolePackets } from '../../public/js/order-packet.js';
import { channels, defaultPlan, intakeFormat, suggestedTasks } from '../../public/js/order-policy.js';

const origin='https://business.ethansilas.com';
const channel={channel:'qwj',templateId:'standard-pitch',firstReview:'2027-01-21T09:00',dueTime:'20:00'};
const order={name:'演练 · 样稿',category:'PPT',order:channel,deadline:'2027-01-21',description:'虚构场景',acceptance:'可编辑演示文稿'};
const brief='按约定出样稿';
const plan=defaultPlan(order);
// Exercise the paired supporting-file contract on a category that actually uses it.
const teamOrder={...order,category:'CAD',order:{...channel,templateId:'standard-drawing'},acceptance:'尺寸复核'};
const agentNames=['codex','antigravity','grok-bot'];
const tokenName=n=>'NOOR_UPLOAD_TOKEN_'+n.toUpperCase().replace('-','_');
function checkNotice(message){
  assert.equal(message.split('只发一条简短看稿通知').length-1,1);
  assert.match(message,/型号、回执和复核明细留在内部/);
  assert.match(message,/确需本人决定时再集中询问/);
  assert.doesNotMatch(message,/汇报各任务型号|逐项汇报|只汇报已收件/);
}
function example(){
  const {env,sql,objects}=setup();
  sql.exec(readFileSync(new URL('../../drizzle/0101_agent_uploads.sql',import.meta.url),'utf8'));
  Object.assign(env,{NOOR_DB:env.DB,NOOR_UPLOADS:env.BUCKET});
  for(const agent of agentNames) env[tokenName(agent)]=crypto.randomUUID();
  const read=()=>machineWorkspace(env,BUSINESS_OWNER_ID);
  async function send(path,body,agent){
    const headers={'Content-Type':'application/json','X-Noor-Request':'1',Origin:origin};
    if(agent)headers.Authorization='Bearer '+env[tokenName(agent)];
    const resp=await worker.fetch(new Request(origin+'/api/noor/'+path,{
      method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined}),env);
    return {status:resp.status,...await resp.json()};
  }
  const call=(agent,route,body)=>send('agent-upload/v1/'+agent+'/'+route,body,agent);
  const command=async(action,args)=>send('command',{action,args,operationId:crypto.randomUUID(),expectedRevision:(await read()).revision});
  const upload=(agent,projectId,round,role,overrides={})=>call(agent,'artifact',{
    title:'演练收件',visibility:'workspace',projectId,round,role,idempotencyKey:crypto.randomUUID(),
    file:role==='main'?{name:'正文.txt',mime:'text/plain',base64:btoa('Example')}:
    {name:'sample.pdf',mime:'application/pdf',base64:pdf(184).toString('base64')},...overrides,
  });
  return {command,call,read,objects,env,upload,sql};
}

function status(result,expected=200){
  assert.equal(result.status,expected,JSON.stringify(result).slice(0,250));
  return result;
}

test('compact project keeps one primary handoff, device transfer and the actual deadline on the right round', async()=>{
  const {command,read,call}=example();
  const projectId=status(await command('projectCreate',order)).result.id;
  const view=async compact=>{
    const data=(await read()).data;
    return projectRoundMarkup(data,data.projects[0],{compact});
  };
  assert.match(await view(true),/data-compact-order[\s\S]+待发起[\s\S]+发起 Round 01/);
  status(await command('roundStart',{projectId,brief,plan}));
  const mobile=await view(true),desktop=await view(false);
  const first=mobile.split('class="round-disclosures"')[0];
  assert.equal((first.match(/Round 01/g)||[]).length,1);
  assert.doesNotMatch(first,/round-id|暂无交付成果|转到本机|协同智能体|企微草稿/);
  assert.match(first,/样稿[\s\S]+2027-01-21 09:00[\s\S]+2027-01-21 20:00[\s\S]+交给 business/);
  assert.match(mobile,/data-order-info[\s\S]+round-id[\s\S]+企微草稿[\s\S]+data-order-progress[\s\S]+转到本机/);
  assert.equal((mobile.match(/data-action="round-packet"/g)||[]).length,1);
  assert.doesNotMatch(desktop,/data-compact-order/);
  assert.match(desktop,/智能体协作流水线/);
  status(await command('roundTransfer',{projectId,round:1,reason:'CLI 不可用'}));
  const moved=await view(true);
  assert.match(moved,/Round 01[\s\S]+本机接手单/);
  assert.doesNotMatch(moved,/转到本机|交给 business|Round 02/);
  assert.equal(status(await call('grok-bot','rounds?host=mac')).queue[0].round,1);
});

test('business validates stages, role ownership, device transfer, advance, revision, selection and archive',async()=>{
  const order=teamOrder,plan=defaultPlan(order),channel=order.order;
  const {call,command,read,objects,upload}=example();
  const grok=(route,body)=>call('grok-bot',route,body);
  const queue=async(agent,filter='')=>status(await call(agent,'rounds'+filter)).queue;
  status(await command('projectCreate',{...order,order:{...channel,firstReview:'2027-01-21T20:01'}}),400);
  status(await command('projectCreate',{...order,order:{...channel,templateId:'standard-pitch'}}),400);
  const projectId=status(await command('projectCreate',order)).result.id;
  const start=plan=>command('roundStart',{projectId,brief,plan});
  for(const change of [{stage:'full'},{host:'mac'},{preview:false},{mode:'bogus'}])status(await start({...plan,...change}),400);
  status(await start(plan));
  const [row]=await queue('grok-bot');
  assert.equal(row.coordinator,'business');
  assert.match(row.template.outline,/尺寸/);
  assert.equal(row.suggestedAssignments.length,2);
  const assign=(round,opts={})=>grok('dispatch',{operationId:crypto.randomUUID(),projectId,round,assignments:row.suggestedAssignments,...opts});
  const decide=(round,decision,opts={})=>command('roundDecide',{projectId,round,decision,...opts});
  status(await assign(1,{assignments:row.suggestedAssignments.slice(0,1)}),400);
  status(await assign(1),201);
  const [primary]=await queue('antigravity');
  assert.deepEqual(primary.missingRoles,['main','preview']);
  assert.deepEqual((await queue('codex'))[0].missingRoles,['main']);
  const snapshot=(await read()).data;
  const instructions=orderPacket(snapshot,snapshot.projects[0],snapshot.projectRounds[0],1);
  checkNotice(instructions);
  assert.match(instructions,/business · NOOR-/);
  assert.match(instructions,/--role preview/);
  const pending=snapshot.projectRounds[0];
  for(const agent of ['antigravity','codex']){
    const one={...pending,rounds:[{...pending.rounds[0],plan:{...plan,mode:agent},assignments:[]}]};
    const packet=orderPacket(snapshot,snapshot.projects[0],one,1);
    checkNotice(packet);
    assert.equal(packet.includes('gpt-6.3-astra'),agent==='codex');
    assert.equal(packet.includes('gemini-4-neon-high'),agent==='antigravity');
    assert.equal(packet.includes('gemini-4-carbon-high'),agent==='antigravity');
  }
  assert.match(instructions,/codex exec --model gpt-6\.3-astra/);
  assert.match(instructions,/agy --model gemini-4-neon-high --print/);
  assert.match(instructions,/agy --model gemini-4-carbon-high --print/);
  assert.doesNotMatch(instructions,/NOOR_AGENT=grok-bot .* take /);
  assert.doesNotMatch(instructions,/虚构场景|D00042|UPLOAD_TOKEN|Bearer/);
  const checks=rolePackets(snapshot,snapshot.projects[0],snapshot.projectRounds[0],1);
  assert.equal(Object.keys(checks).length,4);
  assert.match(checks['Business的sop管理员'],/核验明细只交给 business/);
  assert.ok(!checks['文章降重专员']);
  for(const msg of Object.values(checks))assert.doesNotMatch(msg,/NOOR_AGENT|UPLOAD_TOKEN|Bearer/);
  const put=(agent,role,opts={})=>upload(agent,projectId,1,role,opts);
  status(await put('grok-bot','main'),409);
  status(await put('codex','preview'),409);
  status(await put('codex','main',{jobId:primary.jobId}),409);
  status(await put('codex','main',{visibility:'private'}),400);
  status(await put('codex','main',{role:'extra'}),400);
  status(await put('codex','main',{file:undefined,content:'text'}),400);
  status(await put('antigravity','preview',{file:{name:'draft.txt',mime:'text/plain',base64:btoa('draft')}}),400);
  assert.equal(objects.size,0);
  const key=crypto.randomUUID();
  const main=status(await put('antigravity','main',{idempotencyKey:key}),201);
  assert.equal(main.upload.workspace.jobId,primary.jobId);
  assert.equal(status(await put('antigravity','main',{idempotencyKey:key})).upload.id,main.upload.id);
  status(await put('antigravity','main'),409);
  status(await put('codex','main'),201);
  assert.equal((await queue('codex')).length,0);
  assert.deepEqual((await queue('antigravity'))[0].missingRoles,['preview']);
  let {data}=await read();
  assert.equal(projectPhase(data,data.projects[0]),'working');
  assert.equal(workspaceLetters(data,projectId)[0].canDecide,false);
  status(await decide(1,'advanced',{receipt:true}),400);
  const transfer=reason=>command('roundTransfer',{projectId,round:1,reason});
  status(await transfer(''),400);
  status(await transfer('模拟 CLI 不可用'));
  status(await transfer('再次切换'),409);
  assert.equal((await queue('antigravity')).length,0);
  const [mac]=await queue('antigravity','?host=mac');
  assert.equal(mac.jobId,primary.jobId);
  assert.equal(mac.received.length,1);
  assert.equal(mac.received[0].sha256,main.upload.sha256);
  assert.equal(mac.received[0].role,'main');
  assert.equal(mac.received[0].download,'/api/noor/files/'+main.upload.workspace.attachmentId);
  const moved=(await read()).data;
  const packet=orderPacket(moved,moved.projects[0],moved.projectRounds[0],1);
  assert.match(packet,/--host mac/);
  checkNotice(packet);
  assert.ok(packet.includes('--job '+primary.jobId+' --role preview'));
  assert.doesNotMatch(packet,/gpt-|codex exec/);
  assert.match(packet,/gemini-4-carbon-high/);
  assert.doesNotMatch(packet,/--role main|NOOR_AGENT=codex/);
  status(await put('antigravity','preview'),409);
  const saved=status(await put('antigravity','preview',{host:'mac'}),201);
  assert.ok(saved.upload.workspace.attachmentId);
  assert.equal(saved.upload.workspace.approvalId,undefined);
  status(await put('antigravity','preview',{host:'mac'}),409);
  data=(await read()).data;
  assert.equal(objects.size,3);
  assert.equal(data.approvals.length,2);
  assert.equal(projectPhase(data,data.projects[0]),'review');
  assert.equal(archiveEntries(data).filter(row=>row.shelf==='incoming').length,0);
  status(await decide(1,'confirmed',{receipt:true}),400);
  status(await decide(1,'advanced'),400);
  status(await decide(1,'advanced',{receipt:true}));
  const [second]=await queue('grok-bot');
  assert.equal(second.round,2);
  assert.equal(second.plan.stage,'full');
  assert.equal(second.plan.host,'grok');
  assert.equal(second.originalBrief,brief);
  assert.equal(second.previous.outputs.length,3);
  status(await put('antigravity','main'),409);
  status(await assign(2,{assignments:second.suggestedAssignments}),201);
  status(await upload('antigravity',projectId,2,'preview'),201);
  assert.deepEqual((await queue('antigravity'))[0].missingRoles,['main']);
  for(const agent of agentNames.slice(0,2))status(await upload(agent,projectId,2,'main'),201);
  status(await decide(2,'returned',{comment:'   '}),400);
  status(await decide(2,'returned',{comment:'核对第 7 页'}));
  assert.equal((await queue('grok-bot'))[0].brief,'核对第 7 页');
  status(await decide(2,'confirmed'),400);
  status(await decide(2,'confirmed',{receipt:true}));
  data=(await read()).data;
  assert.equal(archiveEntries(data).filter(row=>row.shelf==='final').length,2);
  assert.equal(data.projectRounds[0].finalRound,2);
  assert.equal((await queue('grok-bot')).length,0);
});

test('intake accepts a space in local review time without skipping date, deadline or replay checks',async()=>{
  const {call,read,sql}=example();
  try{
    const operationId=crypto.randomUUID();
    const dispatch=firstReview=>call('grok-bot','dispatch',{name:order.name,category:order.category,deadline:order.deadline,
      order:{...channel,firstReview},brief,plan,operationId,assignments:suggestedTasks(order,plan).slice(0,1)});
    for(const value of ['2027-01-21 20:01','2027-01-21 25:00','2027-01-21 09:00Z','2027-01-21  09:00'])
      status(await dispatch(value),400);
    const first=status(await dispatch('2027-01-21 09:00'),201);
    assert.equal(status(await dispatch(channel.firstReview)).projectId,first.projectId);
    const projects=(await read()).data.projects;
    assert.equal(projects.length,1);
    assert.equal(projects[0].order.firstReview,channel.firstReview);
  }finally{sql.close();}
});

test('new Bot intake gets one number on replay and can transfer before dispatch of the following round',async()=>{
  const {call,command,upload}=example();
  const intake={...order,brief,plan,operationId:crypto.randomUUID(),assignments:suggestedTasks(order,plan).slice(0,1)};
  delete intake.description;
  const dispatch=body=>call('grok-bot','dispatch',body);
  const {projectId}=status(await dispatch(intake),201);
  assert.match(projectId,/^NOOR-\d{4}-/);
  assert.equal(status(await dispatch(intake)).projectId,projectId);
  for (const [agent,role] of [['antigravity','preview'],['antigravity','main']])
    status(await upload(agent,projectId,1,role),201);
  const move={projectId,round:1,reason:'模拟故障'};
  status(await command('roundTransfer',move),409);
  status(await command('roundDecide',{projectId,round:1,decision:'returned',comment:'改样稿'}));
  status(await command('roundTransfer',{...move,round:2}));
  const next={projectId,round:2,operationId:crypto.randomUUID(),assignments:intake.assignments};
  status(await dispatch(next),409);
  status(await dispatch({...next,host:'mac'}),201);
});

test('Python take and short upload use actual Worker receipts without contacting production',async t=>{
  const {env,command,read,objects}=example();
  const order=teamOrder,plan=defaultPlan(order);
  const dir=mkdtempSync(join(tmpdir(),'noor-demo-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const server=createServer(async(req,res)=>{
    const chunks=[];
    for await(const b of req)chunks.push(b);
    const result=await worker.fetch(new Request(origin+req.url,{method:req.method,headers:req.headers,
      body:req.method==='GET'?undefined:Buffer.concat(chunks)}),env);
    res.writeHead(result.status,Object.fromEntries(result.headers));
    res.end(Buffer.from(await result.arrayBuffer()));
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>server.close());
  const base='http://127.0.0.1:'+server.address().port+'/api/noor/agent-upload/v1';
  const runner='import runpy,sys,shutil; lib=runpy.run_path("scripts/noor-upload.py"); lib["main"].__globals__["BASE"]=sys.argv[1]; shutil.which=lambda s:"test-cli"; sys.exit(lib["main"](sys.argv[2:]))';
  const cli=async(agent,...args)=>{
    const {stdout}=await promisify(execFile)('python3',['-B','-c',runner,base,...args],{
      env:{HOME:dir,PATH:process.env.PATH,NOOR_AGENT:agent,[tokenName(agent)]:env[tokenName(agent)],NO_PROXY:'127.0.0.1'}});
    return JSON.parse(stdout);
  };
  const projectId=status(await command('projectCreate',order)).result.id;
  status(await command('roundStart',{projectId,brief,plan}));
  const target=['--project-id',projectId,'--round','1','--host','grok'];
  const take=(...args)=>cli('grok-bot','take',...target,...args);
  assert.equal((await take('--dry-run')).dryRun,true);
  assert.equal((await take()).assignments.length,2);
  const file=join(dir,'预览稿.pdf');
  writeFileSync(file,pdf(800));
  const send=(...args)=>cli('antigravity',...target,'--role','preview','--file',file,...args);
  for(const tag of ['/Encrypt','/ObjStm','/URI']){
    writeFileSync(file,pdf(800,tag));
    await assert.rejects(send('--dry-run'),/普通 PDF/);
    await assert.rejects(send(),/普通 PDF/);
  }
  writeFileSync(file,pdf(800));
  assert.equal((await send('--dry-run')).upload.file.base64,undefined);
  assert.equal(objects.size,0);
  const preview=await send();
  assert.equal(preview.workspace.role,'preview');
  assert.equal((await send()).id,preview.id);
  const main=join(dir,'内容.md');
  writeFileSync(main,'测试正文');
  for(const agent of agentNames.slice(0,2)){
    const receipt=await cli(agent,...target,'--role','main','--file',main);
    assert.ok(receipt.workspace.approvalId);
    assert.equal(receipt.sha256.length,64);
  }
  assert.equal(objects.size,3);
  assert.equal((await read()).data.approvals.length,2);
});

test('a changed input freezes an in-flight team, keeps partial files and lets only the owner reopen',async()=>{
  const {call,command,read,objects,upload}=example();
  const ordered={...teamOrder,order:{...teamOrder.order,externalId:'D00042'}};
  const plan=defaultPlan(ordered);
  const projectId=status(await command('projectCreate',ordered)).result.id;
  status(await command('projectCreate',ordered),400);
  const issue=(round,assignments)=>call('grok-bot','dispatch',{operationId:crypto.randomUUID(),projectId,round,assignments});
  status(await command('roundStart',{projectId,brief,plan}));
  status(await issue(1,suggestedTasks(ordered,plan)),201);
  status(await upload('antigravity',projectId,1,'main'),201);
  const material=status(await command('sourceCreate',{name:'文件清单',content:'第二版要求',source:'样例',archiveShelf:'templates'})).result;
  status(await command('referenceSave',{projectId,materialId:material.id,versionId:material.currentVersionId}));
  const blocked=status(await upload('antigravity',projectId,1,'preview'),409);
  assert.equal(blocked.error.code,'sources_changed');
  status(await command('roundTransfer',{projectId,round:1,reason:'换机'}),409);
  const next={projectId,round:1,mode:'codex',comment:'按新版要求重新制作',reviewAt:'2027-01-21T12:00'};
  status(await command('roundRestart',{...next,reviewAt:'2027-01-21T21:00'}),400);
  status(await command('roundRestart',next));
  status(await command('roundRestart',next),409);
  status(await upload('codex',projectId,1,'main'),409);
  const {data}=await read();
  assert.equal(data.approvals[0].status,'superseded');
  assert.equal(objects.size,1);
  assert.equal(workspaceLetters(data,projectId).find(j=>j.round===1).status,'superseded');
  const [task]=status(await call('grok-bot','rounds')).queue;
  assert.equal(task.round,2);
  assert.equal(task.plan.stage,'sample');
  assert.equal(task.plan.mode,'codex');
  assert.equal(task.sources.length,1);
  assert.equal(task.previous.outputs.length,1);
  assert.equal(task.reviewAt,next.reviewAt);
  const edit=(reviewRound,reviewAt)=>command('projectEdit',{projectId,values:{...ordered,reviewRound,reviewAt}});
  status(await edit('1','2027-01-21T14:30'),400);
  status(await edit('2','2027-01-21T20:01'),400);
  status(await edit('2','2027-01-21T14:30'));
  assert.equal((await read()).data.projects[0].order.firstReview,channel.firstReview);
  assert.equal(status(await call('grok-bot','rounds')).queue[0].reviewAt,'2027-01-21T14:30');
  status(await issue(2,task.suggestedAssignments),201);
  status(await upload('codex',projectId,2,'main'),201);
  status(await upload('codex',projectId,2,'preview'),201);
  status(await command('roundRestart',{...next,round:2}),409);
  status(await command('roundDecide',{projectId,round:2,decision:'advanced',receipt:true,reviewAt:'2027-01-21T16:45'}));
  const [full]=status(await call('grok-bot','rounds')).queue;
  assert.equal(full.reviewAt,'2027-01-21T16:45');
  assert.equal(full.plan.stage,'full');
});

test('every standard yields a dispatchable order in all three channels and never creates a duplicate on retry',async()=>{
  assert.equal(new Set(orderTemplates.map(template=>template.label)).size,7);
  for(const channel of Object.keys(channels)){
    const {call,sql}=example();
    try{
      for(const template of orderTemplates){
        const shape=intakeFormat(template,channel);
        assert.match(intakePacket(template,channel),new RegExp('templates --id '+template.id+' --channel '+channel));
        const message=intakePacket(template,channel);
        checkNotice(message);
        for(const slug of ['gpt-6.3-astra','gemini-4-neon-high','gemini-4-carbon-high'])assert.ok(message.includes(slug));
        const input={...shape,operationId:crypto.randomUUID(),name:template.name,brief:'基于已核实的需求制作。'};
        const first=status(await call('grok-bot','dispatch',input),201);
        const second=status(await call('grok-bot','dispatch',input));
        assert.equal(first.projectId,second.projectId);
        for(const assigned of first.assignments){
          const [task]=status(await call(assigned.agent,'rounds?projectId='+first.projectId+'&round=1')).queue;
          assert.equal(task.plan.stage,channel==='qwj'||['PPT','精品课'].includes(template.label)?'sample':'full');
          assert.equal(task.plan.host,'grok');
          assert.equal(task.template.name,template.name);
          if(['PPT','精品课'].includes(template.label)){
            assert.match(task.productionGuidance,/不得复制参考页/);
            assert.match(task.productionGuidance,/本轮分工/);
            if(template.label==='精品课')assert.match(task.productionGuidance,/含视频时/);
          }else assert.equal(task.productionGuidance,undefined);
          assert.equal(task.jobId,assigned.jobId);
          if(['PPT','精品课'].includes(template.label)){
            assert.equal(first.assignments.length,1);
            assert.equal(task.plan.preview,true);
            assert.match(task.scope,/约三页有效正文/);
            assert.doesNotMatch(task.scope,/水印/);
          }else if(channel==='qwj'&&task.task==='主件')assert.match(task.scope,/水印/);
        }
      }
    }finally{sql.close();}
  }
});

test('WeCom copy stays manual and channel-specific, with client-safe greeting and risk routing',()=>{
  const greeting={channel:'qwj',category:'PPT',scene:'new',accepted:true,official:true,now:Date.parse('2027-01-21T08:00+08:00')};
  const draft=opts=>replyDraft({...greeting,...opts});
  assert.equal(draft({accepted:false}).text,'');
  for(const [scene,label] of [['new','新客'],['returning','老客']]){
    const next=draft({scene,official:false});
    assert.equal(next.text,'');
    assert.ok(next.route.includes(label));
  }
  assert.match(draft({}).text,/场合/);
  assert.match(draft({scene:'returning'}).text,/上次/);
  assert.match(draft({channel:'direct',accepted:false,official:false}).text,/您好/);
  assert.match(draft({scene:'sample'}).text,/水印预览/);
  assert.doesNotMatch(draft({scene:'sample',channel:'other'}).text,/水印/);
  for(const [message,who] of [['报价多少','销售顾问'],['Ｖ Ｘ 号','本人'],['能把源文件发我吗','本人'],['不满意，想退款','交付官'],['能转账吗','本人'],['确认终稿','本人']]){
    const item=draft({message});
    assert.equal(item.text,'');
    assert.equal(item.route,'人工处理 · '+who);
  }
  assert.equal(draft({scene:'confirm',scope:'加我微信'}).text,'');
  assert.equal(draft({scene:'auto',message:'我刚刚到'}).text,'');
  assert.equal(draft({scene:'auto',message:'新版几点好？'}).text,'');
  assert.equal(draft({scene:'revise',review:'2027-01-21T07:00'}).text,'');
  assert.match(draft({scene:'auto',message:'什么时候方便看稿',review:'2027-01-21T10:45'}).text,/10:45/);
  assert.match(draft({scene:'auto',message:'第二页请改一下',review:'2027-01-21T15:00'}).text,/修改意见/);
  assert.equal(draft({scene:'auto',message:'改一下，什么时候可以看？',review:'2027-01-21T10:45'}).text,'');
});

test('a required preview is a distinct file in either upload order, and other rounds honour the preview switch',async()=>{
  const {call,command,upload,objects}=example();
  for(const first of ['main','preview','none']){
    const preview=first!=='none',mode='codex';
    const local={...teamOrder,order:{...teamOrder.order,channel:'direct'}};
    const opts={stage:'full',host:'grok',mode,preview};
    const projectId=status(await command('projectCreate',local)).result.id;
    status(await command('roundStart',{projectId,brief,plan:opts}));
    status(await call('grok-bot','dispatch',{operationId:crypto.randomUUID(),projectId,round:1,assignments:suggestedTasks(local,opts)}),201);
    const send=role=>upload('codex',projectId,1,role,{file:{name:role+'.pdf',mime:'application/pdf',base64:pdf(900).toString('base64')}});
    const before=objects.size;
    if(preview){
      status(await send(first),201);
      assert.equal(status(await send(first==='main'?'preview':'main'),409).error.code,'same_preview');
    }else assert.equal(status(await send('preview'),409).error.code,'wrong_role');
    assert.equal(objects.size,before+Number(preview));
  }
});
