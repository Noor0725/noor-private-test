export const ACTIVITY_PATH='/api/noor/agent-upload/v1/activity';
const eventUuid='[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}';
const eventIdPattern=new RegExp('^(?:(?:act_|saved_upl_)'+eventUuid+'|act_status_[a-f0-9]{64})$');
export const isAgentEventId=id=>typeof id==='string' && eventIdPattern.test(id);
const OUTCOME={saved:'已保存',duplicate:'重复提交',rejected:'被拒绝',unauthorized:'身份不符',error:'保存失败'};
const reportedFailures=new Set(['upload_failed','task_failed','source_unavailable','validation_failed','transfer_failed']);
function outcomeLabel(row){
 if(row.outcome==='error'&&reportedFailures.has(row.detail))return '失败上报';
 return OUTCOME[row.outcome]||row.outcome;
}
const TARGET={handoff:'文字交接',artifact:'项目产物',library:'资料库'};

export function classify(status,body){
 if(status===401||status===403)return {state:'unauthorized',items:[]};
 if(status===404||status===503)return {state:'unconfigured',items:[]};
 if(status>=200&&status<300&&body?.ok===true&&Array.isArray(body.items)){
  const result={state:body.items.length?'ok':'empty',items:body.items};
  if(Array.isArray(body.latestSubmissions))result.latestSubmissions=body.latestSubmissions;
  return result;
 }
 return {state:'error',items:[]};
}
export async function fetchAgentActivity({fetchImpl=globalThis.fetch,agent}={}){
 try{
  const params=new URLSearchParams({limit:'50'});
  if(agent)params.set('agent',agent);
  const response=await fetchImpl(ACTIVITY_PATH+'?'+params,{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(12000),headers:{Accept:'application/json'}});
  return classify(response.status,await response.json().catch(()=>null));
 }catch{return {state:'error',items:[]};}
}
// Upload audit entries belong to the signed-in reader. They are joined only
// for rendering and never included in the editable workspace document.
export function withUploadActivity(data, result) {
 const rows = new Map(result.items.map(row=>[row.id,row]));
 for(const row of result.latestSubmissions||[])if(!rows.has(row.id))rows.set(row.id,row);
 const uploads = [...rows.values()].map(row => ({
  id: row.id, at: row.at, source: 'agent-upload', actor: row.agentLabel || row.agent,
  type: TARGET[row.target] || '上传', detail: '', title: row.title || outcomeLabel(row),
  result: outcomeLabel(row), projectId: row.workspace?.projectId || '', outcome: row.outcome, workspace: row.workspace
 }));
 if (!uploads.length) return data;
 const activities = [...data.activities, ...uploads].sort((a,b) => b.at.localeCompare(a.at));
 return {...data, activities};
}

export function activityFeedMarkup(result) {
 const label = {
  loading: '正在读取上传活动…', unauthorized: '登录后查看上传活动。',
  error: '上传活动读取失败。', unconfigured: '上传接口尚未启用。'
 }[result.state];
 if (result.state === 'local') return '<a href="https://business.ethansilas.com/#/activity">云端上传活动 ↗</a>';
 const login = result.state === 'unauthorized' ? '<a href="/api/noor/auth/github/start">使用 GitHub 登录</a>' : '';
 const retry = result.state === 'loading' ? '' : '<button type="button" class="text-link" data-action="agent-activity-retry">重新读取</button>';
 return `<div class="timeline-source"><span>上传活动</span>${label ? '<span role="status">'+label+'</span>' : ''}${login}${retry}</div>`;
}
