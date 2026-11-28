import {renderAgentEntry} from '../../public/js/dynamic-agent-entry.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {agentAccess,managerDeskMarkup,nextPendingApproval} from '../../public/js/manager-desk.js';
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
 assert.match(markup,/待我审批[\s\S]*?desk-value">3</);
 assert.match(markup,/初稿/);
 assert.match(markup,/selected=a1/);
 const globalOnly=managerDeskMarkup({...workspace,approvals:[]},status);
 assert.match(globalOnly,/href="\/connect\/\?jobId=text-1"/);
 assert.match(globalOnly,/交接结果/);
 assert.match(managerDeskMarkup({...workspace,approvals:[]},{hasLoaded:true,textQueue:null}),/文字队列未读取/);
});
