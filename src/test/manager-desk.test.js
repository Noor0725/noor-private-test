import test from 'node:test';
import assert from 'node:assert/strict';
import {agentAccess,agentAccessCards,nextPendingApproval} from '../../public/js/manager-desk.js';
import {activityFeedMarkup,fetchAgentActivity} from '../../public/js/agent-activity-client.js';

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

test('agent cards use the most recent actual submission per agent',()=>{
 const activity={
  latestSubmissions:[
   {agent:'codex',outcome:'saved',title:'已保存文件',at:'2026-11-28T02:00:00Z'},
   {agent:'antigravity',outcome:'saved',title:'资料',at:'2026-11-27T03:00:00Z'}
  ],
  items:[{agent:'grok-bot',outcome:'unauthorized',at:'2026-11-28T04:00:00Z'}]
 };
 const table=agentAccess(workspace,activity);
 assert.equal(table.length,8);
 const cards=agentAccessCards(workspace,{...activity,state:'ok'});
 assert.equal(cards.match(/agent-glow-card/g).length,8);
 assert.equal(cards.match(/data-linked="true"/g).length,2);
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
  const markup=activityFeedMarkup({state:'ok',items:[row]});
  assert.equal(markup.match(/<span class="agent-feed-outcome">([^<]+)<\/span>/)?.[1],label,detail||outcome);
 }
});
