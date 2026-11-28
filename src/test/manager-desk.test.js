import {renderAgentEntry} from '../../public/js/dynamic-agent-entry.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {activityWeek,agentAccess,managerDeskMarkup,nextPendingApproval} from '../../public/js/manager-desk.js';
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
 assert.match(markup,/selected=a1/);
 const globalOnly=managerDeskMarkup({...workspace,approvals:[]},status);
 assert.match(globalOnly,/href="\/connect\/\?jobId=text-1"/);
 assert.match(globalOnly,/交接结果/);
 assert.match(managerDeskMarkup({...workspace,approvals:[]},{hasLoaded:true,textQueue:null}),/文字队列未读取/);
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

test('control desk exposes eight agent destinations and four truthful KPI totals',()=>{
 const project={id:'p1',name:'排版',lifecycle:'active',stage:'复核'};
 const data={...workspace,projects:[project],agentWork:{jobs:[{
  id:'ct_job_1',projectId:'p1',title:'请核对',deliveries:[],createdAt:'2026-11-25T14:00:00Z'
 }]}};
 const status={hasLoaded:true,canWrite:true,lastReadAt:'2026-11-28T11:00:00Z',sourceLabel:'共享云端工作区',
  textQueue:[{id:'g1',title:'复核',status:'pending_review',href:'/connect/?jobId=g1'}],
  now:new Date('2026-11-28T12:00:00Z'),uploadActivity:{state:'ok',items:[],latestSubmissions:[{id:'saved',agent:'antigravity',outcome:'saved',at:'2026-11-28T02:00:00Z'}]}};
 const markup=managerDeskMarkup(data,status);
 assert.deepEqual([...markup.matchAll(/class="cc-number">([^<]+)/g)].map(m=>m[1]),['3','2','1','1']);
 assert.equal((markup.match(/class="cc-agent"/g)||[]).length,8);
 assert.equal((markup.match(/data-signal="linked"/g)||[]).length,2);
 assert.match(markup,/data-cc-tab="projects"/);
 assert.match(markup,/待结果 <b>1<\/b>/);
 assert.match(markup,/待审批 <b>1<\/b>/);
 assert.equal((markup.match(/data-zero="/g)||[]).length,7);
 assert.match(markup,/href="#\/agents\?agent=CLAUDE-CODE"/);
 assert.match(markup,/href="#\/agents\?agent=GROK"/);
 assert.ok(Object.is(data.projects[0],project));
});

test('a failed refresh retains the read time and disables mutating control desk actions',()=>{
 const markup=managerDeskMarkup(workspace,{hasLoaded:true,canWrite:false,error:'failed',textQueue:[],
  sourceLabel:'本机工作区',lastReadAt:new Date(2026,6,18,7,23).toISOString(),local:true});
 assert.match(markup,/role="alert"/);
 assert.match(markup,/最后读取 07:23/);
 assert.match(markup,/写操作已暂停/);
 assert.match(markup,/data-action="new-project" disabled/);
 assert.match(markup,/<button[^>]+data-cc-start disabled/);
 assert.match(markup,/data-action="retry"/);
});

test('artifact deliveries stay out of handoff totals while their approvals remain actionable',()=>{
 const data={...workspace,agentWork:{jobs:[
  {id:'ct_upload_h',projectId:'p1',provenance:'upload',title:'文字稿',deliveries:[{approvalId:'a1'}]},
  {id:'asset_upload_a',projectId:'p2',provenance:'upload',title:'原件',deliveries:[{approvalId:'a2'}]}
 ]}};
 const markup=managerDeskMarkup(data,{hasLoaded:true,textQueue:[],uploadActivity:{state:'empty'}});
 assert.deepEqual([...markup.matchAll(/class="cc-number">([^<]+)/g)].slice(0,2).map(m=>m[1]),['2','1']);
 const queue=markup.split('data-cc-panel="text"')[1].split('data-cc-panel="projects"')[0];
 assert.match(queue,/文字稿/);
 assert.doesNotMatch(queue,/原件/);
});
