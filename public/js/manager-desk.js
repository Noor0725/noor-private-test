// Manager desk: what needs handling now, data freshness, and agent access state.
// Pure markup helpers; all actions reuse existing data-action / route handlers.
import {currentReviews,projectState} from './workflow-model.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const link=(path,params={})=>'#/'+path+(Object.keys(params).length?'?'+new URLSearchParams(params):'');
export const readTime=at=>{const d=new Date(at);return Number.isNaN(d.getTime())?'—':new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).format(d);};
export const TARGET_AGENTS=Object.freeze(['Claude Code','Codex','Antigravity','DeepSeek','Grok Bot','Gemini','Hermes','Lovable']);
const norm=s=>String(s||'').toLowerCase().replace(/[\s_-]+/g,'');
export function agentAccess(d,result={}){
 const recent=(result.latestSubmissions||result.items||[]).filter(x=>x.outcome==='saved');
 return TARGET_AGENTS.map(name=>{
  const key=norm(name);
  const events=(d.activities||[]).filter(a=>a.source!=='agent-upload'&&norm(a.actor)===key);
  const uploads=recent.filter(a=>norm(a.agentLabel||a.agent)===key).map(a=>({...a,upload:true}));
  const last=[...events,...uploads].sort((a,b)=>String(b.at).localeCompare(String(a.at)))[0]||null;
  return {name,last};
 });
}
export function nextPendingApproval(d,currentId,{project,q=''}={}){
 const query=q.toLowerCase();
 const list=currentReviews(d,project).filter(a=>{
  if(a.status!=='pending'||a.id===currentId)return false;
  const projectName=d.projects.find(p=>p.id===a.projectId)?.name||'';
  const file=d.files.find(f=>f.id===a.fileId);
  return [projectName,a.kind,a.applicant,file?.name].join(' ').toLowerCase().includes(query);
 });
 return {next:list[0]||null,remaining:list.length};
}
const arrow='<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M4 16 16 4M5 4h11v11" /></svg>';
export function freshnessMarkup({sourceLabel,lastReadAt,error,hasLoaded,loading}){
 const time=hasLoaded?`最后读取 ${esc(readTime(lastReadAt))}`:'';
 const message=error?(hasLoaded?`刷新失败 · ${time} · 修改已暂停`:'工作区读取失败'):loading?'正在读取…':time;
 return `<div class="desk-status" ${error?'role="alert"':'role="status"'}><strong>${esc(sourceLabel)}</strong><span>${message}</span><button type="button" data-action="retry">${error?'重新加载':'刷新'}</button></div>`;
}

const textStates={registered:'待结果',pending_review:'待审批',confirmed:'已确认',returned:'已退回',done:'已完成',todo:'待处理',review:'待审批',approved:'已确认'};
function deskLink(href,body,attrs=''){
 return href?`<a href="${esc(href)}" ${attrs}>${body}</a>`:`<button type="button" ${attrs}>${body}</button>`;
}
function deskRecord(item){
 return `<li>${deskLink(item.href,`<span>${esc(item.title)}</span><small>${esc(item.meta)}</small>`,item.attrs||'')}</li>`;
}
function groupHeading(label,count,href,attrs=''){
 return `<header><h2>${deskLink(href,label+arrow,attrs)}</h2><b class="desk-value">${esc(count)}</b></header>`;
}
export function managerDeskMarkup(d,status){
 const loaded=status.hasLoaded;
 const projects=loaded?d.projects:[];
 const byState=['待我处理','进行中','已完成','已归档'].map(label=>[label,projects.filter(p=>projectState(d,p)===label).length]);
 const reviews=loaded?currentReviews(d).filter(a=>a.status==='pending').map(a=>({
  title:d.files.find(f=>f.id===a.fileId)?.name||a.kind,meta:a.applicant||a.kind,href:link('approvals',{status:'pending',selected:a.id})
 })):[];
 const globals=(status.textQueue||[]).map(job=>({...job,meta:textStates[job.status]||'待审批'}));
 const pending=[...reviews,...globals.filter(job=>!job.status||job.status==='pending_review')];
 const knownText=status.local||Array.isArray(status.textQueue);
 let texts=[];
 if(status.local){
  texts=(d.tasks||[]).filter(task=>d.files.some(f=>f.id==='text-'+task.id)).map(task=>({
   title:task.title,meta:textStates[task.status],attrs:`data-text-task="${esc(task.id)}"`
  })).reverse();
 }else{
  const projectTexts=(d.agentWork?.jobs||[]).filter(job=>/^ct_(job|upload)_/.test(job.id)).map(job=>{
   const delivery=job.deliveries?.at(-1),decision=delivery&&d.approvals.find(a=>a.id===delivery.approvalId);
   return {title:job.title,meta:decision?(textStates[decision.status]||'待审批'):'待结果',
    href:'/connect/?'+new URLSearchParams({projectId:job.projectId,jobId:job.id})};
  }).reverse();
  texts=[...globals.reverse(),...projectTexts];
 }
 const recent=loaded?(d.activities||[]).slice(0,3).map(event=>({
  title:event.title,meta:readTime(event.at),href:link('activity',{selected:event.id})
 })):[];
 const empty=label=>`<p class="desk-empty">${!loaded?(status.loading?'读取中':'未读取'):label}</p>`;
 return `<header class="desk-head"><h1 id="control-desk-title" tabindex="-1">中控台</h1><a href="#/overview" class="desk-home"><span aria-hidden="true">←</span> 返回首页</a></header>
 <div class="desk-board">
  <section class="desk-group desk-reviews">${groupHeading('待我审批',loaded?(knownText?pending.length:(pending.length?pending.length+'+':'—')):'—',link('approvals',{status:'pending'}))}
   ${pending.length?`<ul>${pending.slice(0,3).map(deskRecord).join('')}</ul>`:empty(knownText?'暂无待批':'文字队列未读取')}</section>
  <section class="desk-group desk-text">${groupHeading('文字交接',loaded&&knownText?texts.length:'—',status.local?null:'/connect/',status.local?'data-noor-connect':'')}
   ${texts.length?`<ul>${texts.slice(0,3).map(deskRecord).join('')}</ul>`:empty(knownText?'尚无交接':'未读取')}</section>
  <section class="desk-group desk-projects">${groupHeading('项目状态',loaded?projects.length:'—',link('projects'))}
   <div class="desk-states">${byState.map(([label,n],i)=>deskLink(link('projects',{status:label}),`<i class="state-dot state-${i}"></i><span>${esc(label)}</span><b>${loaded?n:'—'}</b>`)).join('')}</div>
   <div class="desk-distribution" aria-hidden="true">${byState.filter(([,n])=>n).map(([label,n])=>`<i class="state-${byState.findIndex(([state])=>state===label)}" style="flex:${n}"></i>`).join('')}</div></section>
  <section class="desk-group desk-activity">${groupHeading('最新活动',loaded?(d.activities||[]).length:'—',link('activity'))}
   ${recent.length?`<ul>${recent.map(deskRecord).join('')}</ul>`:empty('尚无活动')}</section>
 </div>${freshnessMarkup(status)}`;
}
export function agentSignalMarkup(last,state='loading'){
 const known=['ok','empty','local'].includes(state);
 const label=last?'已有提交':known?'未接入':state==='unauthorized'?'登录后查看':state==='loading'?'读取中':'未读取';
 const latest=last?`<a href="${esc(link('activity',{selected:last.id}))}" aria-label="查看提交：${esc(last.title||'上传记录')}"><span>${esc(last.title||'上传记录')}</span><time>${esc(readTime(last.at))}</time></a>`:'';
 return `<div class="agent-signal"><span class="agent-link-state">${label}</span>${latest}</div>`;
}
