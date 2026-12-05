import {addEvent,WorkflowError} from './workflow-model.js';
import {linkMaterial} from './workspace-model.js';
import {registerTextArtifact,savePersonalVersion,submitVersion} from './personal-workspace.js';
import {reviewContextCurrent} from './input-context.js';
import {validAgentSpec} from './agent-spec.js';
export const AGENT_COMMAND_FIELDS={
 agentReport:['agent','projectId','title','externalTaskId','taskUrl','reportId','status','observedAt','summary','materialId','versionId'],
 agentRegister:['agent','projectId','title','externalTaskId','provenance','note','taskUrl'],agentLink:['jobId','taskUrl'],
 agentUpdate:['jobId','status','reason','observedAt'],agentRetry:['jobId','note'],
 agentAttach:['jobId','materialId','versionId'],agentUpload:['jobId','fileId','name','source','summary'],
 agentDeliver:['jobId','name','content','summary','kind','question']
};
const ensure=(v,m)=>{if(!v)throw Object.assign(new WorkflowError(m),{name:'WorkflowError'});};
const text=(v,label,n,required=true)=>{ensure(typeof v==='string'&&v.trim().length<=n&&(!required||v.trim().length),`请填写${label}（最多 ${n} 字）`);return v.trim();};
const date=v=>typeof v==='string'&&Number.isFinite(Date.parse(v));
const id=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(v);
const exact=(o,fields)=>ensure(o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>fields.includes(k)),'任务登记包含未知字段');
export function safeTaskUrl(value){if(!value)return '';text(value,'原任务浏览器链接',2000);let u;try{u=new URL(value);}catch{throw Object.assign(Error('请填写完整的 HTTPS 原任务链接'),{name:'WorkflowError'});}ensure(u.protocol==='https:'&&!u.username&&!u.password&&!u.hash.match(/token|secret/i)&&!/[?&](token|key|secret|api_key|authorization|access_token)=/i.test(u.search),'原任务链接必须为 HTTPS，不能含账户凭据或访问密钥');return u.href;}
export function agentLink(d,{jobId,taskUrl},now,uid){const j=currentJob(d,jobId);j.taskUrl=safeTaskUrl(taskUrl);j.updatedAt=now;event(d,j,'保存原任务入口','人工提供的浏览器链接；未验证外部任务状态。',now,uid);return j;}
export const jobs=d=>d.agentWork?.jobs||[];
function currentJob(d,jobId){ensure(d.isDemo===false,'请使用个人工作区登记任务');const j=jobs(d).find(j=>j.id===jobId);ensure(j,'任务登记不存在');ensure(d.projects.some(p=>p.id===j.projectId&&p.lifecycle==='active'),'该项目已归档，不能修改任务登记');return j;}
function event(d,j,title,detail,now,uid,extra={}){
 if(j.provenance==='upload'){addEvent(d,{projectId:j.projectId,title,type:'任务',result:agentJobState(d,j).label,actor:j.agent,detail:j.title,...extra},now,uid+'-event');return;}
 addEvent(d,{projectId:j.projectId,title,type:'任务',result:agentJobState(d,j).label,actor:'本人',detail:`${j.provenance==='self_report'?'Agent 自报（已登录会话提交，未经独立核验）':j.provenance==='synthetic'?'合成测试':'人工登记'} · ${j.agent} · ${j.title}\n${detail}\n此记录不表示 Agent 已接收、执行或完成。`,...extra},now,uid+'-event');}
export function agentJobState(d,j,now=Date.now()){
 const latest=j.deliveries.filter(x=>x.attempt===j.attempt).at(-1),review=latest&&d.approvals.find(a=>a.id===latest.approvalId);
 let key=j.status,label={registered:'待人工交接',working:'人工记录：进行中',blocked:'人工记录：受阻'}[key];
 const report=latestReport(j);if(j.provenance==='self_report'&&report){key='reported_'+report.status;label='自报：'+REPORT_STATES[report.status]+' · 未核验';}
 if(review){if(!reviewContextCurrent(d,review)||d.files.find(f=>f.id===review.fileId)?.currentVersionId!==review.versionId){key='outdated';label='材料或版本变化 · 需重新送审';}else {key={pending:'review',confirmed:'approved',returned:'returned',superseded:'outdated'}[review.status];label={review:'待我审批',approved:'已人工确认 · 未对外交付',returned:'退回修改',outdated:'版本已变化 · 需重新送审'}[key];}}
 return {key,label,review,stale:now-Date.parse(j.observedAt)>86400000};
}
export function agentRegister(d,input,now,uid){
 ensure(d.isDemo===false,'请使用个人工作区登记任务');ensure(['HERMES','CODEX'].includes(input.agent),'当前只支持 Hermes / Codex 任务登记');ensure(d.projects.some(p=>p.id===input.projectId&&p.lifecycle==='active'),'请先创建进行中的项目');ensure(['manual','synthetic'].includes(input.provenance),'请选择记录来源');
 const externalTaskId=text(input.externalTaskId||'','外部任务标识',160,false);
 ensure(!externalTaskId||!jobs(d).some(j=>j.agent===input.agent&&j.externalTaskId===externalTaskId),'该智能体的任务标识已登记，请打开原记录');
 const j={id:uid,projectId:input.projectId,agent:input.agent,title:text(input.title,'任务名称',200),externalTaskId,taskUrl:safeTaskUrl(input.taskUrl||''),provenance:input.provenance,note:text(input.note||'','任务说明',2000,false),status:'registered',reason:'',attempt:1,createdAt:now,updatedAt:now,observedAt:now,inputs:[],deliveries:[]};
 d.agentWork??={schema:1,jobs:[]};d.agentWork.jobs.push(j);event(d,j,'登记智能体任务','已建立项目关联，尚未发送执行请求。',now,uid);return j;
}
export function agentUpdate(d,{jobId,status,reason,observedAt},now,uid){
 const j=currentJob(d,jobId),state=agentJobState(d,j);ensure(j.provenance!=='self_report','自报任务请提交新的上报事件，人工观察不能覆盖自报');ensure(!['review','approved'].includes(state.key),'请先处理当前审批；确认后如需修改，请新建任务');ensure(['registered','working','blocked'].includes(status),'人工状态无效');
 ensure(date(observedAt)&&Date.parse(observedAt)<=Date.parse(now)+300000,'请填写有效的观察时间，不能晚于当前时间');
 j.reason=text(reason,'观察说明或受阻原因',2000);j.status=status;j.observedAt=new Date(observedAt).toISOString();j.updatedAt=now;event(d,j,'更新人工观察',j.reason,now,uid);return j;
}
export function agentRetry(d,{jobId,note},now,uid){
 const j=currentJob(d,jobId);ensure(j.provenance!=='self_report','自报任务请在原应用处理，再提交新的上报事件');ensure(['blocked','returned','outdated'].includes(agentJobState(d,j).key),'只有受阻、退回或版本失效的任务可登记重试');
 const reason=text(note,'重试说明',2000);j.attempt++;j.status='registered';j.reason=reason;j.updatedAt=now;j.observedAt=now;event(d,j,'登记下一次尝试',`第 ${j.attempt} 次；${reason}。未重发外部请求。`,now,uid);return j;
}
export function agentAttach(d,{jobId,materialId,versionId},now,uid){
 const j=currentJob(d,jobId);ensure(!['review','approved'].includes(agentJobState(d,j).key),'当前版本已交审核，请先处理审批');
 const m=d.workspace.materials.find(m=>m.id===materialId);ensure(m&&m.versions.some(v=>v.id===versionId),'资料或版本不存在');
 ensure(!j.inputs.some(r=>r.materialId===materialId&&r.versionId===versionId),'该资料版本已关联此任务');
 if(!d.workspace.references.some(r=>r.projectId===j.projectId&&r.materialId===materialId&&r.versionId===versionId))linkMaterial(d,{projectId:j.projectId,materialId,versionId},now,uid+'-reference');
 j.inputs=j.inputs.filter(r=>r.materialId!==materialId);j.inputs.push({materialId,versionId});j.updatedAt=now;
 event(d,j,'关联任务资料',`${m.name} 的指定版本已同时引用到所属项目。`,now,uid);return j;
}
export function agentDeliver(d,input,now,uid){
 const j=currentJob(d,input.jobId),state=agentJobState(d,j);ensure(!['review','approved'].includes(state.key),'已有待审或已确认结果，请打开对应审批');ensure(state.key!=='blocked','请先登记重试，保留受阻原因');
 // Existing project commands and validators bind an immutable output version and input signature.
 let f=j.deliveries.length?d.files.find(f=>f.id===j.deliveries[0].fileId):null;
 if(f)savePersonalVersion(d,f.id,input.content,input.summary,now,uid+'-version');
 else f=registerTextArtifact(d,{projectId:j.projectId,name:input.name,content:input.content,summary:input.summary},now,uid+'-output');
 const review=submitVersion(d,{fileId:f.id,versionId:f.currentVersionId,kind:input.kind,question:input.question},now,uid+'-review');
 j.deliveries.push({fileId:f.id,versionId:f.currentVersionId,approvalId:review.id,attempt:j.attempt,at:now});j.updatedAt=now;
 event(d,j,'交接结果到待审核',`${f.name} · ${review.kind}。由你确认此版本；不代表发布或交付。`,now,uid,{fileId:f.id,versionId:f.currentVersionId,approvalId:review.id});return j;
}
export function validateAgentWork(d){
 if(d.agentWork===undefined)return d;const w=d.agentWork;exact(w,['schema','jobs']);ensure(w.schema===1&&Array.isArray(w.jobs)&&w.jobs.length<=500,'任务登记格式不兼容（需要 v0.5.2 或更高版本）');
 const ids=new Set(),external=new Set(),reviewIds=new Set();
 for(const j of w.jobs){exact(j,['id','projectId','agent','title','externalTaskId','taskUrl','provenance','note','status','reason','attempt','createdAt','updatedAt','observedAt','inputs','deliveries','reports']);ensure(id(j.id)&&!ids.has(j.id),'任务登记标识重复或无效');ids.add(j.id);ensure(d.projects.some(p=>p.id===j.projectId),'任务关联项目不存在');ensure(j.provenance==='upload'?['CODEX','ANTIGRAVITY','GROK BOT'].includes(j.agent):REPORT_AGENTS.includes(j.agent)&&['manual','synthetic','self_report'].includes(j.provenance)&&(j.provenance==='self_report'||['HERMES','CODEX'].includes(j.agent)),'任务来源无效');
  safeTaskUrl(j.taskUrl||'');text(j.title,'任务名称',200);text(j.externalTaskId,'外部任务标识',160,false);text(j.note,'任务说明',2000,false);text(j.reason,'观察说明',2000,false);
  if(j.externalTaskId){const k=j.agent+':'+j.externalTaskId;ensure(!external.has(k),'外部任务标识重复');external.add(k);}
  ensure(['registered','working','blocked'].includes(j.status)&&Number.isSafeInteger(j.attempt)&&j.attempt>0&&j.attempt<=10000,'任务状态无效');for(const k of ['createdAt','updatedAt','observedAt'])ensure(date(j[k]),'任务时间无效');
  ensure(Array.isArray(j.inputs)&&j.inputs.length<=500&&Array.isArray(j.deliveries)&&j.deliveries.length<=500,'任务资料结构无效');
  const materialIds=new Set();for(const r of j.inputs){exact(r,['materialId','versionId']);ensure(!materialIds.has(r.materialId)&&d.workspace.materials.some(m=>m.id===r.materialId&&m.versions.some(v=>v.id===r.versionId)),'任务引用不存在或重复');materialIds.add(r.materialId);}
  if(j.reports!==undefined){ensure(j.provenance==='self_report'&&Array.isArray(j.reports)&&j.reports.length>0&&j.reports.length<=500,'上报结构无效');const seen=new Set();for(const r of j.reports){exact(r,['reportId','status','observedAt','receivedAt','summary','materialId','versionId','title','taskUrl']);text(r.reportId,'事件标识',160);text(r.title,'任务标题',200);text(r.summary,'上报证据',4000);safeTaskUrl(r.taskUrl);ensure(!seen.has(r.reportId)&&Object.hasOwn(REPORT_STATES,r.status)&&date(r.observedAt)&&date(r.receivedAt)&&Date.parse(r.observedAt)<=Date.parse(r.receivedAt)+30000,'上报时间、状态或标识无效');seen.add(r.reportId);ensure((!r.materialId&&!r.versionId)||d.workspace.materials.some(m=>m.id===r.materialId&&m.versions.some(v=>v.id===r.versionId)),'上报资料引用无效');}ensure(latestReport(j).observedAt===j.observedAt,'上报最新时间不一致');}else ensure(j.provenance!=='self_report','自报任务缺少事件');
  let lastAttempt=0,outputId=null;for(const x of j.deliveries){exact(x,['fileId','versionId','approvalId','attempt','at','materialId','materialVersionId','model','reasoningEffort']);
   ensure(validAgentSpec(x),'交付模型规格无效');
   if(x.materialId!==undefined||x.materialVersionId!==undefined)ensure(j.provenance==='upload'&&j.inputs.some(r=>r.materialId===x.materialId&&r.versionId===x.materialVersionId)&&d.workspace.materials.find(m=>m.id===x.materialId)?.versions.find(v=>v.id===x.materialVersionId)?.attachment,'交接附件版本不存在');
   const f=d.files.find(f=>f.id===x.fileId),a=d.approvals.find(a=>a.id===x.approvalId);ensure(f&&f.projectId===j.projectId&&f.versions.some(v=>v.id===x.versionId)&&a&&a.fileId===f.id&&a.versionId===x.versionId&&!reviewIds.has(a.id),'任务交接的项目/版本/审批关系无效');reviewIds.add(a.id);ensure(Number.isSafeInteger(x.attempt)&&x.attempt>=lastAttempt&&x.attempt<=j.attempt&&date(x.at),'交接次数或时间无效');lastAttempt=x.attempt;ensure(!outputId||outputId===f.id,'同一任务的结果必须保留版本链');outputId=f.id;}
 }
 return d;
}

export const REPORT_AGENTS=['HERMES','CODEX','GROK BOT','DEEPSEEK HARNESS'];
export const REPORT_STATES={queued:'待处理',running:'进行中',blocked:'受阻',completed:'已完成',failed:'失败',cancelled:'已取消'};
export const latestReport=j=>(j.reports||[]).reduce((last,r)=>!last||Date.parse(r.observedAt)>Date.parse(last.observedAt)||r.observedAt===last.observedAt&&Date.parse(r.receivedAt)>Date.parse(last.receivedAt)?r:last,null);
export function agentReport(d,input,now,uid){
 ensure(d.isDemo===false,'请使用个人工作区');ensure(REPORT_AGENTS.includes(input.agent),'上报来源无效');ensure(d.projects.some(p=>p.id===input.projectId&&p.lifecycle==='active'),'请选择进行中的项目');
 const externalTaskId=text(input.externalTaskId,'原任务标识',160),reportId=text(input.reportId,'事件标识',160),title=text(input.title,'任务标题',200),summary=text(input.summary,'结果或原因证据',4000),taskUrl=safeTaskUrl(input.taskUrl||'');
 ensure(Object.hasOwn(REPORT_STATES,input.status),'上报状态无效');ensure(date(input.observedAt)&&Date.parse(input.observedAt)<=Date.parse(now)+30000,'事件时间无效或晚于当前时间（允许 30 秒时钟偏差）');
 const observedAt=new Date(input.observedAt).toISOString(),materialId=input.materialId||'',versionId=input.versionId||'';
 ensure((!materialId&&!versionId)||d.workspace.materials.some(m=>m.id===materialId&&m.versions.some(v=>v.id===versionId)),'上报引用的资料版本不存在');
 let j=jobs(d).find(j=>j.agent===input.agent&&j.externalTaskId===externalTaskId);
 if(j){ensure(j.projectId===input.projectId,'原任务已归属其他项目，不能通过上报移动');ensure(j.provenance==='self_report','该标识已作为人工记录登记，请使用独立上报标识');}
 const payload={reportId,status:input.status,observedAt,summary,materialId,versionId,title,taskUrl};
 const same=j?.reports?.find(r=>r.reportId===reportId);
 if(same){ensure(Object.entries(payload).every(([k,v])=>same[k]===v),'同一事件标识已用于不同内容，请核对后使用新的事件标识');return j;}
 if(!j){j={id:uid,projectId:input.projectId,agent:input.agent,title,externalTaskId,taskUrl,provenance:'self_report',note:'通过已登录会话提交的 Agent 自报，未经独立核验。登录身份只证明提交账户，不证明 Agent 身份。',status:'registered',reason:'',attempt:1,createdAt:now,updatedAt:now,observedAt,inputs:[],deliveries:[],reports:[]};d.agentWork??={schema:1,jobs:[]};d.agentWork.jobs.push(j);}
 j.reports??=[];ensure(j.reports.length<500,'此任务上报已达 500 条，请先备份');
 const prior=latestReport(j);const newest=!prior||Date.parse(observedAt)>=Date.parse(prior.observedAt);
 if(newest&&materialId){if(!d.workspace.references.some(r=>r.projectId===j.projectId&&r.materialId===materialId&&r.versionId===versionId))linkMaterial(d,{projectId:j.projectId,materialId,versionId},now,uid+'-reference');j.inputs=j.inputs.filter(r=>r.materialId!==materialId);j.inputs.push({materialId,versionId});}
 j.reports.push({...payload,receivedAt:now});const latest=latestReport(j);j.observedAt=latest.observedAt;j.title=latest.title;j.taskUrl=latest.taskUrl;j.updatedAt=now;
 event(d,j,'收到 Agent 自报',`事件 ${reportId} · 自报${REPORT_STATES[input.status]}\n发生于 ${observedAt}；收到于 ${now}\n${summary}${latest.reportId!==reportId?'\n这是较早的事件，仅保留历史，不替换最新状态。':''}`,now,uid);return j;
}
