import {renderAgentEntry} from '../../public/js/dynamic-agent-entry.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {activityWeek,agentAccess,managerDeskMarkup,managerDeskSummary,nextPendingApproval} from '../../public/js/manager-desk.js';
import {editorialOpening} from '../../public/js/editorial-opening.js';
import {withUploadActivity,fetchAgentActivity} from '../../public/js/agent-activity-client.js';

const workspace={
 projects:[{id:'p1',name:'文案'},{id:'p2',name:'资料'}],
 files:[{id:'f1',name:'初稿',currentVersionId:'v1'},{id:'f2',name:'定稿',currentVersionId:'v2'}],
 approvals:[
  {id:'a1',status:'pending',projectId:'p1',fileId:'f1',versionId:'v1'},
  {id:'a2',status:'pending',projectId:'p2',fileId:'f2',versionId:'v2'}
 ],
 activities:[{id:'e1',actor:'CODEX',at:'2026-11-28T01:00:00Z',title:'上传'}],
 workspace:{materials:[],references:[]}
};

test('continuous approval advances within the current filter',()=>{
 assert.equal(nextPendingApproval(workspace,'a1').next.id,'a2');
 assert.equal(nextPendingApproval(workspace,'a1').remaining,1);
 assert.equal(nextPendingApproval(workspace,'a1',{project:'p1'}).next,null);
 assert.equal(nextPendingApproval(workspace,'a1',{q:'初稿'}).next,null);
});

test('eight agent cards use the most recent actual submissions',()=>{
 const result={
  latestSubmissions:[
   {agent:'codex',outcome:'saved',title:'已保存文件',at:'2026-11-28T02:00:00Z'},
   {agent:'antigravity',outcome:'saved',title:'资料',at:'2026-11-27T03:00:00Z'}
  ],
  items:[{agent:'grok-bot',outcome:'unauthorized',at:'2026-11-28T04:00:00Z'}]
 };
 const table=agentAccess(workspace,result);
 const cards=renderAgentEntry({...workspace,uploadActivity:{...result,state:'ok'}},{
  e:String,url:()=> '#/agents',agentEntryRecords:()=>[],latestEntryRecord:()=>null
 });
 assert.equal(cards.match(/class="agent-glow-card /g).length,8);
 assert.equal(cards.match(/data-linked="true"/g).length,2);
 assert.equal(table.length,8);
 assert.equal(table.find(row=>row.name==='Codex').last.title,'已保存文件');
 assert.equal(table.find(row=>row.name==='Antigravity').last.title,'资料');
 assert.equal(table.find(row=>row.name==='Grok Bot').last,null);
});

test('activity always reads the actual endpoint including on a legacy mock URL',async()=>{
 let requests=0;
 const result=await fetchAgentActivity({
  location:{search:'?agentActivity=mock'},
  fetchImpl:async (url,init)=>{
   requests++;
   assert.equal(url,'/api/noor/agent-upload/v1/activity?limit=50');
   assert.equal(init.credentials,'same-origin');
   return Response.json({ok:true,items:[],latestSubmissions:[]});
  }
 });
 assert.equal(requests,1);
 assert.equal(result.state,'empty');
});

test('activity labels distinguish explicit agent reports from storage errors and rejected requests',()=>{
 const cases=[
  ...['upload_failed','task_failed','source_unavailable','validation_failed','transfer_failed'].map(detail=>['error',detail,'失败上报']),
  ['error','storage_error','保存失败'],
  ['error',null,'保存失败'],
  ['unauthorized','task_failed','身份不符'],
  ['rejected','validation_failed','被拒绝']
 ];
 for(const [outcome,detail,label] of cases){
  const row={outcome,detail,agent:'codex',target:'handoff',at:'2026-11-28T01:00:00Z'};
  const view=withUploadActivity(workspace,{state:'ok',items:[row]});
  assert.equal(view.activities.find(event=>event.source==='agent-upload').result,label,detail||outcome);
  assert.equal(workspace.activities.length,1);
 }
});

test('the control desk counts each pending project review and global handoff once',()=>{
 const status={hasLoaded:true,textQueue:[{id:'text-1',title:'交接结果',href:'/connect/?jobId=text-1'}]};
 const markup=managerDeskMarkup(workspace,status);
 assert.match(markup,/待我审批[\s\S]*?cc-number">3</);
 assert.match(markup,/初稿/);
 assert.match(markup,/projectId=p1&amp;approvalId=a1/);
 assert.match(markup,/from=control&amp;filter=pending_review&amp;queue=1/);
 const globalOnly=managerDeskMarkup({...workspace,approvals:[]},status);
 assert.match(globalOnly,/href="\/connect\/\?from=control&amp;jobId=text-1"/);
 assert.match(globalOnly,/交接结果/);
 assert.match(managerDeskMarkup({...workspace,approvals:[]},{hasLoaded:true,textQueue:null}),/文字队列未读取/);
});

test('a local submitted result joins its task once and a separate version review remains available',()=>{
 const input={id:'text-task-1',currentVersionId:'input-v1',versions:[{id:'input-v1'}]};
 const result={id:'letter-result-task-1',currentVersionId:'result-v1',versions:[{id:'result-v1'}]};
 const data={...workspace,tasks:[{id:'task-1',projectId:'p1',title:'本机来信'}],files:[...workspace.files,input,result],
  approvals:[...workspace.approvals,{id:'result-review',status:'pending',projectId:'p1',fileId:result.id,versionId:result.currentVersionId}]};
 const html=managerDeskMarkup(data,{hasLoaded:true,local:true});
 assert.match(html,/cc-number">3</);
 assert.match(html,/jobId=task-1/);
 assert.match(html,/approvalId=a1/);
 assert.doesNotMatch(html,/approvalId=result-review/);
});

test('seven local calendar days keep gaps, reject future timestamps and label limited upload history',()=>{
 const now=new Date(2026,2,10,9,0);
 const at=(day,h=12,m=0)=>new Date(2026,2,day,h,m).toISOString();
 const events=[{at:at(3,23,59)},{at:at(4,0)},{at:at(4,23,59)},{at:at(9,23,59)},{at:at(10,0)},{at:at(10,23)},{at:'broken'}];
 const week=activityWeek(events,{now});
 assert.deepEqual(week.map(day=>day.key),['2026-03-04','2026-03-05','2026-03-06','2026-03-07','2026-03-08','2026-03-09','2026-03-10']);
 assert.deepEqual(week.map(day=>day.count),[2,0,0,0,0,1,1]);
 assert.ok(week.every(day=>!day.partial));
 const limited=activityWeek(events,{now,uploadActivity:{items:Array(50).fill({at:at(7,18)})}});
 assert.deepEqual(limited.map(day=>day.partial),[true,true,true,true,false,false,false]);
});

test('control desk exposes eight inline agent connections and three KPI totals with one merged letter inbox',()=>{
 const project={id:'p1',name:'排版',lifecycle:'active',stage:'复核'};
 const data={...workspace,projects:[project],agentWork:{jobs:[{
  id:'ct_job_1',projectId:'p1',title:'请核对',deliveries:[],createdAt:'2026-11-25T14:00:00Z'
 }]}};
 const status={hasLoaded:true,canWrite:true,lastReadAt:'2026-11-28T11:00:00Z',sourceLabel:'共享云端工作区',
  textQueue:[{id:'g1',title:'复核',status:'pending_review',href:'/connect/?jobId=g1'}],
  now:new Date('2026-11-28T12:00:00Z'),uploadActivity:{state:'ok',items:[],latestSubmissions:[{id:'saved',agent:'antigravity',outcome:'saved',at:'2026-11-28T02:00:00Z'}]}};
 const markup=managerDeskMarkup(data,status);
 assert.deepEqual([...markup.matchAll(/class="cc-number">([^<]+)/g)].map(m=>m[1]),['3','1','1']);
 const opening=editorialOpening(managerDeskSummary(data,status).c);
 assert.match(opening,/href="\/connect\/\?filter=pending_review"><b data-opening-count="pending">3<\/b><span>待审批<\/span>/);
 assert.match(opening,/href="#\/projects\?status=%E8%BF%9B%E8%A1%8C%E4%B8%AD"><b data-opening-count="in-progress">1<\/b><span>进行中<\/span>/);
 assert.doesNotMatch(opening,/个项目|查看项目/);
 assert.deepEqual(managerDeskSummary(data,{hasLoaded:true}).c,{pending:'≥2',inProgress:1});
 assert.deepEqual(managerDeskSummary(data,{hasLoaded:false}).c,{pending:'—',inProgress:'—'});
 assert.deepEqual(managerDeskSummary({...data,projects:[],approvals:[]},{hasLoaded:true,textQueue:[]}).c,{pending:0,inProgress:0});
 assert.equal((markup.match(/class="cc-agent"/g)||[]).length,8);
 assert.equal((markup.match(/data-signal="linked"/g)||[]).length,1);
 assert.match(markup,/data-cc-tab="projects"/);
 assert.match(markup,/待结果 <b>1<\/b>/);
 assert.doesNotMatch(markup,/data-cc-tab="text"/);
 assert.match(markup,/href="\/connect\/\?from=control"/);
 assert.equal((markup.match(/data-zero="/g)||[]).length,7);
 assert.match(markup,/<button[^>]+data-cc-agent="claude-code"/);
 assert.match(markup,/<button[^>]+data-cc-agent="grok-bot"/);
 assert.doesNotMatch(markup,/href="#\/agents\?agent=/);
 assert.ok(Object.is(data.projects[0],project));
});

test('a failed refresh retains the read time and disables mutating control desk actions',()=>{
 const markup=managerDeskMarkup(workspace,{hasLoaded:true,canWrite:false,error:'failed',textQueue:[],
  sourceLabel:'本机工作区',lastReadAt:new Date(2026,6,18,7,23).toISOString(),local:true});
 assert.match(markup,/role="alert"/);
 assert.match(markup,/<span class="cc-warning"[^>]*role="alert"[^>]*>刷新失败 · 最后读取 07\/18 07:23 · 写操作已暂停<\/span>/);
 assert.match(markup,/写操作已暂停/);
 assert.match(markup,/data-action="new-project" disabled/);
 assert.match(markup,/<button[^>]+data-cc-start disabled/);
 assert.match(markup,/data-action="retry"/);
});

test('the opening arrow and collapse button toggle the desk without navigation or persistent instructions',()=>{
 const opening=editorialOpening();
 const trigger=opening.match(/<button[^>]*data-action="open-control"[^>]*>[\s\S]*?<\/button>/)?.[0];
 assert.ok(trigger);
 assert.match(trigger,/aria-controls="control-screen"/);assert.match(trigger,/aria-expanded="false"/);
 assert.match(trigger,/<svg\b/);assert.equal(trigger.replace(/<[^>]*>/g,'').trim(),'');
 const markup=managerDeskMarkup(workspace,{hasLoaded:true,local:true,textQueue:[],sourceLabel:'本机工作区',
  lastReadAt:new Date(2026,6,18,7,23).toISOString()});
 const top=markup.match(/<header class="cc-top">[\s\S]*?<\/header>/)[0];
 assert.match(top,/title="本机工作区 · 最后读取 07\/18 07:23"/);
 assert.match(top,/data-action="close-control" aria-label="收起中控台"/);
 assert.doesNotMatch(opening+top,/#\/control/);
 assert.doesNotMatch(top.replace(/<[^>]*>/g,''),/本机工作区|最后读取|中控台|返回首页|NOOR/);
});

test('artifact deliveries stay out of handoff totals while their approvals remain actionable',()=>{
 const data={...workspace,agentWork:{jobs:[
  {id:'ct_upload_h',projectId:'p1',provenance:'upload',title:'文字稿',deliveries:[{approvalId:'a1'}]},
  {id:'asset_upload_a',projectId:'p2',provenance:'upload',title:'原件',deliveries:[{approvalId:'a2'}]}
 ]}};
 const markup=managerDeskMarkup(data,{hasLoaded:true,textQueue:[],uploadActivity:{state:'empty'}});
 assert.deepEqual([...markup.matchAll(/class="cc-number">([^<]+)/g)].slice(0,1).map(m=>m[1]),['2']);
 const queue=markup.split('data-cc-panel="reviews"')[1].split('data-cc-panel="projects"')[0];
 assert.match(queue,/文字稿/);
 assert.match(queue,/approvalId=a2/);
 assert.doesNotMatch(queue,/approvalId=a1|jobId=asset_upload_a/);
});


test('a connection shows only its own verified submissions and failures, and only upload agents get endpoints',()=>{
 const events=[{agent:'grok-bot',outcome:'error',detail:'transfer_failed',title:'更新传输',at:'2026-11-28T14:00:00Z'},
  {agent:'codex',outcome:'saved',title:'属于 Codex',at:'2026-11-28T17:00:00Z'}];
 const result={state:'ok',items:[],latestSubmissions:[{agent:'grok-bot',outcome:'saved',title:'旧成功',target:'artifact',at:'2026-09-18T04:00:00Z'}]};
 const data={...workspace,activities:[{actor:'HERMES',type:'任务',title:'提交的是任务',at:'2026-11-28T06:00:00Z'},
  {actor:'Hermes',type:'提交',title:'独立交接记录',at:'2026-11-28T05:00:00Z'}]};
 const status={hasLoaded:true,sourceLabel:'云端工作区',uploadActivity:result,agentReads:{'grok-bot':{state:'ok',items:events}}};
 const detail=(markup,slug)=>markup.split('<template data-cc-template="'+slug+'">')[1].split('</template>')[0];
 const html=managerDeskMarkup(data,status),grok=detail(html,'grok-bot'),hermes=detail(html,'hermes');
 assert.match(grok,/旧成功/);assert.match(grok,/更新传输/);assert.match(grok,/失败上报/);assert.doesNotMatch(grok,/属于 Codex/);
 assert.match(grok,/POST https:\/\/business.ethansilas.com\/api\/noor\/agent-upload\/v1\/grok-bot\/handoff/);
 assert.equal((html.match(/class="cc-endpoints"/g)||[]).length,3);
 assert.match(hermes,/独立交接记录/);assert.doesNotMatch(hermes,/提交的是任务|Bearer|agent-upload/);
 for(const [state,label] of [['unauthorized','需要所有者登录'],['error','读取失败'],['unconfigured','上传接口未启用'],['loading','读取中']]){
  const denied=detail(managerDeskMarkup(data,{...status,agentReads:{'grok-bot':{state,items:[]}}}),'grok-bot');
  assert.match(denied,new RegExp(label));assert.doesNotMatch(denied,/旧成功|更新传输/);
 }
});


test('individual reads use the same owner session, the selected slug, and a fifty-record limit',async()=>{
 let requested;
 const result=await fetchAgentActivity({agent:'grok-bot',fetchImpl:async(url,init)=>{
  requested={url:new URL(url,'https://business.ethansilas.com'),init};return Response.json({ok:true,items:[]});
 }});
 assert.equal(requested.url.pathname,'/api/noor/agent-upload/v1/activity');assert.equal(requested.url.searchParams.get('agent'),'grok-bot');
 assert.equal(requested.url.searchParams.get('limit'),'50');assert.equal(requested.init.credentials,'same-origin');assert.equal(result.state,'empty');
});

test('local ingress reads real workspace submissions; remote readers can sign in and refresh the same agent',()=>{
 const data={...workspace,activities:[{actor:'GROK BOT',type:'提交',title:'本机投递',at:'2026-11-28T06:00:00Z'}]};
 const detail=(status,slug)=>managerDeskMarkup(data,status).split('<template data-cc-template="'+slug+'">')[1].split('</template>')[0];
 const status={hasLoaded:true,local:true,sourceLabel:'本机工作区',uploadActivity:{state:'local',items:[]}};
 const grok=detail(status,'grok-bot');assert.match(grok,/本机投递/);assert.match(grok,/本机工作区/);assert.doesNotMatch(grok,/云端上传活动/);
 assert.match(detail(status,'hermes'),/上传接口<\/dt><dd>未开通/);
 const anonymous={...status,local:false,uploadActivity:{state:'unauthorized',items:[]}};
 assert.match(detail(anonymous,'grok-bot'),/href="\/api\/noor\/auth\/github\/start" target="_blank"/);
 const allowed=detail({...anonymous,agentReads:{'grok-bot':{state:'empty',items:[]}}},'grok-bot');assert.match(allowed,/暂无提交记录/);assert.doesNotMatch(allowed,/需要所有者登录/);
});


test('only the agent with an active scoped read disables its retry, which returns on completion',()=>{
 const render=(agentReads,globalState='ok')=>managerDeskMarkup(workspace,{hasLoaded:true,uploadActivity:{state:globalState,items:[]},agentReads});
 const retry=(html,slug)=>html.match(new RegExp('<button[^>]*data-action="control-agent-retry" data-agent="'+slug+'"[^>]*>'))[0];
 const pending=render({codex:{state:'loading',items:[]}});
 assert.match(retry(pending,'codex'),/ disabled aria-busy="true"/);
 assert.doesNotMatch(retry(pending,'grok-bot'),/disabled|aria-busy/);
 assert.doesNotMatch(retry(render({},'loading'),'codex'),/disabled|aria-busy/);
 for(const state of ['ok','empty','unauthorized','error','unconfigured']){
  assert.doesNotMatch(retry(render({codex:{state,items:[]}}),'codex'),/disabled|aria-busy/);
 }
});
