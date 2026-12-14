import {agentSpec} from './agent-spec.js';

import {ACTIVITY_PATH,UPLOAD_TARGETS,isFailureReport} from './upload-contract.js';
const OUTCOME={saved:'已保存',duplicate:'重复提交',rejected:'被拒绝',unauthorized:'身份不符',error:'保存失败'};
function outcomeLabel(row){
 if(isFailureReport(row))return '失败上报';
 return OUTCOME[row.outcome]||row.outcome;
}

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
// Join the activity feed for display, separately from the editable workspace document.
export function withUploadActivity(data, result) {
 const rows = new Map(result.items.map(row=>[row.id,row]));
 for(const row of result.latestSubmissions||[])if(!rows.has(row.id))rows.set(row.id,row);
 const uploads = [...rows.values()].map(row => ({
  id: row.id, at: row.at, source: 'agent-upload', actor: row.agentLabel || row.agent,
  type: UPLOAD_TARGETS[row.target] || '上传', detail: '', title: row.title || outcomeLabel(row),
  result: outcomeLabel(row), projectId: row.workspace?.projectId || '', outcome: row.outcome, workspace: row.workspace,
  ...(row.fileName?{fileName:row.fileName}:{}),...(Number.isSafeInteger(row.sizeBytes)?{sizeBytes:row.sizeBytes}:{}),...agentSpec(row)
 }));
 if (!uploads.length) return data;
 const activities = [...data.activities, ...uploads].sort((a,b) => b.at.localeCompare(a.at));
 return {...data, activities};
}
