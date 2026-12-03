import {fileVersion, currentReviews} from './workflow-model.js';
import {projectRounds, roundName, roundResults} from './project-rounds.js';
import {letterUrl} from './project-handoff.js';
import {projectUrl} from './project-route.js';

export const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
const href=(page,params)=>'#/'+page+'?'+new URLSearchParams(Object.entries(params).filter(([,v])=>v));
const refresh='<button type="button" data-action="agent-activity-retry">刷新事件流</button>';

export function auditContext(d){
 const jobs=d.agentWork?.jobs||[], byVersion=new Map(),roundByJob=new Map();
 for(const job of jobs)for(const delivery of job.deliveries)byVersion.set(delivery.fileId+'/'+delivery.versionId,{job,delivery});
 for(const record of d.projectRounds||[])record.rounds.forEach((round,i)=>{
  for(const assignment of round.assignments)roundByJob.set(assignment.jobId,i+1);
 });
 const pending=new Set((d.approvals?currentReviews(d):[]).filter(a=>a.status==='pending').map(a=>a.id));
 return {byVersion,roundByJob,pending,jobs};
}
function eventStatus(item){
 const result=item.result||'已记录';
 if(/退回|打回|被拒绝|失败|身份不符/.test(result)||item.title?.endsWith('提出修改意见'))return ['returned',result];
 if(/待我审批|待处理|待人工交接|等待重新审批/.test(result))return ['pending',result];
 if(/派单|进行中|作业/.test(result))return ['working',result];
 return ['saved',result];
}
export function auditRecord(d,item,ctx){
 const binding=item.workspace||item;
 const matched=ctx.byVersion.get(binding.fileId+'/'+binding.versionId);
 const job=matched?.job||ctx.jobs.find(j=>j.id===binding.jobId);
 const delivery=matched?.delivery;
 const project=d.projects.find(p=>p.id===item.projectId);
 const record=projectRounds(d,item.projectId);
 const round=ctx.roundByJob.get(job?.id)||Number(/^Round (\d+)\b/.exec(item.title)?.[1])||null;
 const sourceId=binding.materialId||delivery?.materialId;
 const material=d.workspace?.materials.find(m=>m.id===sourceId);
 const mv=material?.versions.find(v=>v.id===(binding.materialVersionId||delivery?.materialVersionId));
 const file=d.files?.find(f=>f.id===binding.fileId), version=file&&fileVersion(d,file.id,binding.versionId);
 const attachment=mv?.attachment||version?.attachment;
 const [tone,status]=eventStatus(item);
 const upload=item.source==='agent-upload';
 const pending=ctx.pending.has(binding.approvalId)&&tone==='pending';
 const title=upload||item.type==='文件'?attachment?.name||file?.name||item.title:item.title;
 const stage=upload?item.actor+' 提交':item.type==='项目'&&/同步|创建|立项/.test(item.title)?'接单立项':item.type||'记录';
 const summary=item.detail||version?.summary||mv?.summary||item.result;
 const stamp=fmt.format(new Date(item.at));
 return {item,project,record,round,job,file,version,material,mv,attachment,title,stage,summary,tone,status,stamp,pending,
  upload:(upload&&item.type==='项目产物'&&['saved','duplicate'].includes(item.outcome))||(!upload&&item.type==='文件'&&Boolean(file)),returned:tone==='returned'&&!['rejected','error','unauthorized'].includes(item.outcome),
  actor:item.actor||'系统', action:upload?item.type+'上传':item.type||'记录'};
}
export function auditCard(row,index){
 const e=escape, {item,round,project}=row;
 return `<article class="timeline-slide" data-event-id="${e(item.id)}" data-source="${e(item.source)}" data-index="${index}"><div class="timeline-slide__content">
 <button type="button" class="audit-card" data-select-node="${index}" aria-label="${e(row.title)}">
 <span class="audit-card-top"><span>${String(index+1).padStart(2,'0')} / ${e(row.stage)}</span><small>${e(round?roundName(round):project?.category||'')}</small><i>当前选中</i></span>
 <span class="audit-actor">${e(row.actor.toUpperCase())} · ${e(row.action)}</span>
 <strong>${e(row.title)}</strong><span class="audit-summary">${e(row.summary)}</span>
 <span class="audit-card-foot"><span class="audit-status" data-tone="${row.tone}">${e(row.status)}</span><time datetime="${e(item.at)}">${e(row.stamp.slice(5,16).replace('-','/'))}</time></span>
 </button></div></article>`;
}
export function auditDossier(d,row,index){
 const e=escape,{item,project,job,round,record,file,version,material,mv,attachment}=row;
 const related=round&&record?.rounds[round-1];
 const source={personal:'工作区操作',demo:'本地演示',sample:'示例记录','agent-upload':'智能体上传流水'}[item.source]||item.source;
 const approvalId=item.workspace?.approvalId||item.approvalId;
 const fromQuery=new URLSearchParams({selected:item.id,...(item.source==='agent-upload'?{agentEvent:'1'}:{})}).toString();
 const review=project?letterUrl({projectId:project.id,from:'activity',fromQuery,jobId:round?'round:'+round:approvalId?'':job?.id,approvalId}):'';
 const artifact=file?href('artifacts',{selected:file.id,version:version?.id}):material?href('library',{selected:material.id,version:mv?.id}):
  project&&d.files?.some(f=>f.projectId===project.id)?href('artifacts',{project:project.id}):'';
 const action=(url,label,cls='')=>url?`<a class="${cls}" href="${e(url)}">${label}</a>`:'';
 const field=(k,v)=>v?`<div><dt>${k}</dt><dd>${e(v)}</dd></div>`:'';
 const roundRows=related&&!file&&!material?roundResults(d,related).filter(r=>!r.delivery||Date.parse(r.delivery.at)<=Date.parse(item.at)):[];
 const detail=(agent,name,size,status)=>`<li><span>${e(agent)}</span><strong>${e(name)}</strong><small>${e([size!=null?(size/1024).toFixed(1)+' KiB':'',status].filter(Boolean).join(' · '))}</small></li>`;
 const lines=roundRows.length?roundRows.map(r=>detail(r.agent.toUpperCase(),r.sourceVersion?.attachment?.name||r.file?.name||r.instruction,r.sourceVersion?.attachment?.size,r.delivery?'已提交':'已派单')).join(''):
  detail(job?.agent||row.actor,attachment?.name||file?.name||material?.name||item.detail||item.title,attachment?.size,row.status);
 return `<header><div><small>选中节点案卷 / EVENT DOSSIER</small><h3>${String(index+1).padStart(2,'0')} / ${e(row.title)}</h3></div><div class="audit-dossier-state">${round?`<b>${roundName(round)}</b>`:''}<time datetime="${e(item.at)}">${e(row.stamp)}</time><span class="audit-status" data-tone="${row.tone}">${e(row.status)}</span></div></header>
 <div class="audit-dossier-grid"><dl>${project?`<div><dt>项目</dt><dd>${action(projectUrl(project.id),e(project.name))}</dd></div>`:''}${field('品类',project?.category)}${field('来源',source)}${field('项目单号',item.projectId)}</dl>
 <ul aria-label="动作明细">${lines}</ul><div class="audit-actions">${action(review,'拆开信纸审阅与批注 ↗','audit-review')}<div>${action(artifact,'查看关联产物')}${refresh}</div></div></div>`;
}
export function auditControls(d,q,ctx){
 const e=escape;
 const busy=new Set();
 for(const record of d.projectRounds||[]){
  const latest=record.rounds.at(-1);
  if(!record.finalRound && latest?.assignments.length>1 && roundResults(d,latest).some(r=>!r.delivery))busy.add(record.projectId);
 }
 const state=d.uploadActivity?.state||'local',live=state==='ok'||state==='empty';
 const label=live?'流水实时连通':({loading:'正在读取流水',unauthorized:'流水需要登录',local:'本机活动记录',unconfigured:'流水尚未配置',error:'流水读取失败'}[state]||'流水读取失败');
 function picker(name,label,choices){
  const value=q.get(name)||'',selected=choices.find(([id])=>id===value)||choices[0];
  const options=choices.map(([id,text])=>`<button type="button" data-audit-option="${e(id)}" aria-pressed="${id===selected[0]}">${e(text)}</button>`).join('');
  return `<details class="audit-picker"><summary aria-label="${label}，${e(selected[1])}"><span>${e(selected[1])}</span></summary>
   <input type="hidden" name="${name}" value="${e(selected[0])}"><div class="audit-options" role="group" aria-label="${label}">${options}</div></details>`;
 }
 return `<div class="audit-controls" data-audit-controls data-reference-text-motion="off"><div class="audit-telemetry"><span class="audit-signal" data-live="${live}">${label}</span><span>共 ${d.activities?.length??0} 条记录</span><span>并行在途 ${busy.size} 单</span><span class="${ctx.pending.size?'audit-waiting':''}">待我审批 ${ctx.pending.size} 项</span></div>
 <form data-filter="activity">${picker('event','事件筛选',[['','全部事件'],['pending','待我审批'],['upload','产物上传'],['returned','打回修改']])}${picker('project','项目筛选',[['','全部项目'],...d.projects.map(p=>[p.id,p.name])])}<button type="button" data-action="agent-activity-retry" aria-label="刷新事件流">↻</button></form></div>`;
}
