import test from 'node:test';
import assert from 'node:assert/strict';
import {agentDetailMarkup} from '../../public/js/agent-detail-view.js';

const at='2026-11-29T06:00:00Z';
const data={projects:[],agentWork:{jobs:[]},workspace:{materials:[]},approvals:[],files:[],tasks:[],activities:[]};
function view(agent, activity, workspace=data, scope='personal') {
  return agentDetailMarkup(workspace,new URLSearchParams({agent}),{scope,hasLoaded:true,activity});
}
test('all eight seats share an identity card, navigation, records, projects and channel controls',()=>{
  for (const id of ['CLAUDE-CODE','CODEX','ANTIGRAVITY','DEEPSEEK','GROK','GEMINI','HERMES','LOVABLE']) {
    const html=view(id,{state:'unsupported'});
    assert.ok(html.includes('data-agent-detail="'+id+'"'));
    assert.equal((html.match(/data-agent-switch=/g)||[]).length,8);
    assert.equal((html.match(/aria-current="page"/g)||[]).length,1);
    for(const part of ['ad-identity','ad-projects','ad-records','ad-channel','agent-detail-refresh','href="#/agents"'])assert.ok(html.includes(part));
    assert.doesNotMatch(html,/<img|预留席位|浏览器自报|▶/);
  }
});
test('verified configuration, historical success and authorization remain distinct',()=>{
  const row={id:'evt-1',agent:'grok-bot',at,title:'<交付>',outcome:'saved',target:'artifact'};
  const model={state:'ok',stats:{uploads:6,success:6,failed:2},latestSuccess:row,items:[row],channel:{configured:false,verifiedAt:at}};
  const html=view('GROK',model);
  assert.match(html,/已有历史提交/);assert.match(html,/尚未配置/);
  assert.equal((html.match(/data-agent-record=/g)||[]).length,1);
  assert.match(html,/#\/activity\?selected=evt-1&amp;agentEvent=1/);
  assert.match(html,/&lt;交付&gt;/);
  const pending=view('CODEX',{state:'empty',items:[],stats:{uploads:0,success:0,failed:0},channel:{configured:true}});
  assert.match(pending,/已接入，暂无提交/);assert.match(pending,/已启用/);
  const locked=view('CODEX',{state:'unauthorized',items:[],stats:null});
  assert.match(locked,/所有者登录/);assert.doesNotMatch(locked,/已启用|暂无提交|已接入/);
});
test('shared records link to their own versions and upload receipts keep their identity',()=>{
  const rows=[
    {id:'h',target:'handoff',workspace:{target:'handoff',jobId:'ct_job_4',projectId:'p'},outcome:'saved'},
    {id:'a',target:'artifact',workspace:{target:'artifact',fileId:'f',versionId:'v2'},outcome:'saved'},
    {id:'m',target:'library',workspace:{target:'library',materialId:'mat',materialVersionId:'old'},outcome:'saved'},
    {id:'failure',target:'library',outcome:'unauthorized'}
  ].map(row=>({...row,agent:'codex',title:'实际提交',at}));
  const html=view('CODEX',{state:'ok',items:rows,channel:{configured:true}});
  assert.match(html,/\/connect\/\?projectId=p&amp;jobId=ct_job_4/);
  assert.match(html,/#\/artifacts\?selected=f&amp;version=v2/);assert.match(html,/#\/library\?selected=mat&amp;version=old/);
  assert.match(html,/#\/activity\?selected=failure&amp;agentEvent=1/);
});
test('Mac Hermes execution opens the persisted text task without counting it as an HTTP upload',()=>{
  const workspace={...data,projects:[{id:'p',name:'项目'}],tasks:[{id:'t',projectId:'p',title:'原任务'}]};
  const html=view('HERMES',{state:'local',reportState:'ok',reports:[{taskId:'t',id:'r',source:'local-hermes',status:'completed',receivedAt:at}]},workspace,'local');
  assert.match(html,/本机已接入/);assert.match(html,/本机执行/);assert.match(html,/已完成/);
  assert.ok(html.includes('data-text-task="t"'));assert.ok(html.includes('href="#/workflows?project=p"'));
  assert.match(html,/累计上传<\/dt><dd>—/);assert.match(html,/未开通/);
});
test('Mac workspace activity stays attributable without exposing other seats or counting approvals',()=>{
  const workspace={...data,activities:[
    {id:'good',at,type:'文件',actor:'Codex',title:'上传项目文件',result:'已保存'},
    {id:'other',at,type:'文件',actor:'Grok Bot',title:'上传其他文件'},
    {id:'approval',at,type:'审批',actor:'Codex',title:'提交审批'}
  ]};
  const html=view('CODEX',{state:'local'},workspace,'local');
  assert.ok(html.includes('#/activity?selected=good'));assert.doesNotMatch(html,/agentEvent=1|上传其他文件|提交审批/);
  assert.match(html,/累计上传<\/dt><dd>—/);
});
