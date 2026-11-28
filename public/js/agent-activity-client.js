import {agentAccessRows} from './manager-desk.js';

export const ACTIVITY_PATH='/api/noor/agent-upload/v1/activity';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const time=value=>new Date(value).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false});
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
export async function fetchAgentActivity({fetchImpl=globalThis.fetch}={}){
 try{
  const response=await fetchImpl(ACTIVITY_PATH+'?limit=50',{credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'}});
  return classify(response.status,await response.json().catch(()=>null));
 }catch{return {state:'error',items:[]};}
}
export function activityFeedMarkup(result){
 const head='<h4>上传活动</h4>';
 if(result.state==='loading')return head+'<p role="status">正在读取…</p>';
 if(result.state==='local')return head+'<a href="https://business.ethansilas.com/#/agents">打开云端上传活动</a>';
 const retry='<button type="button" class="outline-button" data-action="agent-activity-retry">重新读取</button>';
 const note={unconfigured:'上传接口尚未启用。',unauthorized:'登录后查看上传活动。',error:'上传活动读取失败。',empty:'暂无上传活动。'}[result.state];
 if(note)return head+`<p role="status">${note}</p>`+(result.state==='unauthorized'?'<a class="outline-button" href="/api/noor/auth/github/start">使用 GitHub 登录</a> ':'')+retry;
 return head+retry+'<ul class="agent-feed">'+result.items.map(row=>`<li data-outcome="${esc(row.outcome)}"><span class="agent-feed-outcome">${esc(outcomeLabel(row))}</span><strong>${esc(row.agentLabel||row.agent)}</strong><span>${esc(TARGET[row.target]||row.target||'—')}${row.title?' · '+esc(row.title):''}</span><time>${esc(time(row.at))}</time></li>`).join('')+'</ul>';
}
let cache=null,inflight=null;
export function mountAgentActivity(root=document,{refresh=false,data,cloud=true}={}){
 const host=root.querySelector('.agent-access');
 if(!host)return;
 const draw=result=>{
  const current=root.querySelector('.agent-access');
  if(!current)return;
  current.querySelector('tbody').innerHTML=agentAccessRows(data||{},result);
  current.querySelector('[data-agent-activity]').innerHTML=activityFeedMarkup(result);
 };
 if(!cloud){draw({state:'local',items:[]});return;}
 if(cache&&!refresh){draw(cache);return;}
 draw({state:'loading',items:[]});
 inflight??=fetchAgentActivity().finally(()=>{inflight=null;});
 const request=inflight;
 void request.then(result=>{cache=result;if(host.isConnected)draw(result);});
}
