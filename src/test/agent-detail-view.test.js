import test from 'node:test';
import assert from 'node:assert/strict';
import {agentDetailMarkup} from '../../public/js/agent-detail-view.js';

const at='2026-11-29T06:00:00Z';
const data={projects:[],agentWork:{jobs:[]},workspace:{materials:[]},approvals:[],files:[],tasks:[],activities:[]};
function view(agent, activity, workspace=data, scope='personal') {
  return agentDetailMarkup(workspace,new URLSearchParams({agent}),{scope,hasLoaded:true,activity});
}
test('all eight seats remain directly readable with active or reserve badges',()=>{
  for (const id of ['CLAUDE-CODE','CODEX','ANTIGRAVITY','DEEPSEEK','GROK','GEMINI','HERMES','LOVABLE']) {
    const html=view(id,{state:'unsupported'});
    assert.ok(html.includes('data-agent-detail="'+id+'"'));
    const active=['GROK','CODEX','ANTIGRAVITY'].includes(id);
    assert.equal((html.match(/data-agent-switch=/g)||[]).length,8);
    assert.equal((html.match(/aria-current="page"/g)||[]).length,1);
    for(const part of ['ad-identity','href="#/agents"',active?'实时在线':'通道预留 · 待接入'])assert.ok(html.includes(part));
    assert.match(html,/<img/);
    assert.match(html,/主力模型[\s\S]*title="预设规格"[\s\S]*思考强度/);
    assert.equal(html.includes('class="ad-refresh"'),active);
    assert.equal(html.includes('GitHub Webhook'),!active);
    assert.doesNotMatch(html,/未接入|暂无提交|浏览器自报|全部接口|登记任务|▶/);
  }
});
test('submission and login controls remain readable without channel diagnostics',()=>{
  const row={id:'evt-1',agent:'grok-bot',at,title:'<交付>',outcome:'saved',target:'artifact'};
  const model={state:'ok',stats:{uploads:6,success:6,failed:2},latestSuccess:row,items:[row],channel:{configured:false,verifiedAt:at}};
  const html=view('GROK',model);
  assert.doesNotMatch(html,/尚未配置|上传路径|Bearer/);
  assert.equal((html.match(/data-agent-record=/g)||[]).length,1);
  assert.match(html,/#\/activity\?selected=evt-1&amp;agentEvent=1/);
  assert.match(html,/&lt;交付&gt;/);
  const pending=view('CODEX',{state:'empty',items:[],stats:{uploads:0,success:0,failed:0},channel:{configured:true}});
  assert.match(pending,/实时在线/);assert.doesNotMatch(pending,/暂无提交|已启用/);
  const locked=view('CODEX',{state:'unauthorized',items:[],stats:null});
  assert.match(locked,/所有者登录/);assert.doesNotMatch(locked,/已启用|暂无提交|已接入/);
});
test('shared records link to their own versions and upload receipts keep their identity',()=>{
  const rows=[
    {id:'h',target:'handoff',workspace:{target:'handoff',jobId:'ct_job_4',projectId:'p'},outcome:'saved'},
    {id:'a',target:'artifact',workspace:{target:'artifact',fileId:'f',versionId:'v2'},outcome:'saved'},
    {id:'m',target:'library',workspace:{target:'library',materialId:'mat',materialVersionId:'old'},outcome:'saved'},
    {id:'failure',target:'library',outcome:'unauthorized',model:'Incorrect Model'},
    {id:'dupe',target:'library',outcome:'duplicate',title:'重复提交'}
  ].map(row=>({...row,agent:'codex',title:'实际提交',at}));
  const latestSpecs=[{...rows[1],model:'GPT-5.2',reasoningEffort:'HIGH'}];
  const html=view('CODEX',{state:'ok',items:rows,latestSpecs,channel:{configured:true}});
  assert.match(html,/\/connect\/\?projectId=p&amp;jobId=ct_job_4/);
  assert.match(html,/#\/artifacts\?selected=f&amp;version=v2/);assert.match(html,/#\/library\?selected=mat&amp;version=old/);
  assert.match(html,/class="ad-spec-model">GPT-5\.2/);assert.match(html,/class="ad-spec-effort">HIGH/);
  assert.doesNotMatch(html,/selected=failure|Incorrect Model|重复提交/);
});
test('Mac Hermes execution opens the persisted text task without counting it as an HTTP upload',()=>{
  const workspace={...data,projects:[{id:'p',name:'项目'}],tasks:[{id:'t',projectId:'p',title:'原任务'}]};
  const html=view('HERMES',{state:'local',reportState:'ok',reports:[{taskId:'t',id:'r',source:'local-hermes',status:'completed',receivedAt:at}]},workspace,'local');
  assert.match(html,/通道预留 · 待接入/);assert.match(html,/已完成/);
  assert.ok(html.includes('data-text-task="t"'));assert.ok(html.includes('href="#/projects/p"'));
  assert.doesNotMatch(html,/累计上传|未开通/);
});
test('Mac workspace activity stays attributable without exposing other seats or counting approvals',()=>{
  const workspace={...data,activities:[
    {id:'good',at,type:'文件',actor:'Codex',title:'上传项目文件',result:'已保存'},
    {id:'other',at,type:'文件',actor:'Grok Bot',title:'上传其他文件'},
    {id:'approval',at,type:'审批',actor:'Codex',title:'提交审批'}
  ]};
  const html=view('CODEX',{state:'local'},workspace,'local');
  assert.ok(html.includes('#/activity?selected=good'));assert.doesNotMatch(html,/agentEvent=1|上传其他文件|提交审批/);
  assert.doesNotMatch(html,/累计上传/);
});

test('the progress board links only participating projects to their current review round',()=>{
 const workspace={...data,projects:[{id:'mine',name:'协同项目'},{id:'other',name:'另一个项目'}],
  projectRounds:[{projectId:'mine',rounds:[{assignments:[{agent:'codex',jobId:'j'}],requestedAt:at},{assignments:[],requestedAt:at}]}]};
 for(const id of ['GROK','CODEX']){
  const html=view(id,{state:'ok'},workspace);
  assert.match(html,/协同项目[\s\S]*Round 02 · 上次参与 Round 01/);
  assert.match(html,/协作中/);assert.match(html,/href="#\/projects\/mine\?round=2"/);
  assert.doesNotMatch(html,/另一个项目|项目任务/);
  assert.equal((html.match(/协同项目/g)||[]).length,1);
 }
 assert.doesNotMatch(view('ANTIGRAVITY',{state:'ok'},workspace),/data-progress-project/);
});
