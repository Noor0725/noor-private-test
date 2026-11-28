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
  const events=(d.activities||[]).filter(a=>norm(a.actor)===key);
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
export function freshnessMarkup({sourceLabel,lastReadAt,error,hasLoaded,loading}){
 if(loading&&!hasLoaded)return `<div class="desk-status" role="status"><strong>${esc(sourceLabel)}</strong><span>正在读取…</span></div>`;
 if(error)return `<div class="desk-status desk-status-error" role="alert"><strong>${esc(sourceLabel)}</strong><span>${hasLoaded?`刷新失败，显示的是 ${esc(readTime(lastReadAt))} 读取的记录；修改已暂停，请先重新加载。`:'记录暂时读不到。'} ${esc(error)}</span><button type="button" class="outline-button" data-action="retry">重新加载</button></div>`;
 return `<div class="desk-status" role="status"><strong>${esc(sourceLabel)}</strong><span>最后读取 ${esc(readTime(lastReadAt))}</span><button type="button" class="outline-button" data-action="retry">刷新</button></div>`;
}
export function managerDeskMarkup(d,status){
 const head=freshnessMarkup(status);
 if(!status.hasLoaded)return `<section class="manager-desk" aria-label="待我处理">${head}</section>`;
 const pending=currentReviews(d).filter(a=>a.status==='pending');
 const projects=d.projects||[];
 const byState=['待我处理','进行中','已完成','已归档'].map(s=>[s,projects.filter(p=>projectState(d,p)===s).length]);
 const blocked=projects.filter(p=>projectState(d,p)==='待我处理');
 const recent=(d.activities||[]).slice(0,5);
 const pName=id=>projects.find(p=>p.id===id)?.name||'—';
 return `<section class="manager-desk" aria-label="待我处理">${head}
<div class="desk-actions" aria-label="常用操作"><button type="button" class="primary-button" data-action="new-project">＋ 新建项目</button>${pending.length?`<a class="outline-button" href="${link('approvals',{status:'pending',selected:pending[0].id})}">开始审批（${pending.length}）</a>`:''}<a class="outline-button" href="${link('artifacts')}">产物</a><a class="outline-button" href="${link('library')}">资料库</a>${status.local?'<button class="outline-button" type="button" data-noor-connect>文字任务</button>':'<a class="outline-button" href="/connect/">文字交接</a>'}<a class="outline-button" href="${link('activity')}">活动记录</a></div>
<div class="desk-grid">
<div class="desk-card"><h3>待我审批 · ${pending.length}</h3>${pending.length?`<ul>${pending.slice(0,5).map(a=>`<li><a href="${link('approvals',{status:'pending',selected:a.id})}">${esc(pName(a.projectId))} · ${esc(a.kind)}</a></li>`).join('')}</ul>`:'<p class="subtle">没有待审批的版本。</p>'}</div>
<div class="desk-card"><h3>待我处理的项目 · ${blocked.length}</h3>${blocked.length?`<ul>${blocked.slice(0,5).map(p=>`<li><a href="${link('projects/'+p.id)}">${esc(p.name)}</a><small>${esc(p.next||'')}</small></li>`).join('')}</ul>`:'<p class="subtle">没有卡住的项目。</p>'}</div>
<div class="desk-card"><h3>项目状态</h3><ul class="desk-counts">${byState.map(([s,n])=>`<li><a href="${link('projects',{status:s})}"><b>${n}</b>${esc(s)}</a></li>`).join('')}</ul></div>
<div class="desk-card"><h3>最新活动</h3>${recent.length?`<ul>${recent.map(x=>`<li><a href="${link('activity',{selected:x.id})}">${esc(x.title)}</a><small>${esc(x.actor||'')} · ${esc(readTime(x.at))}</small></li>`).join('')}</ul>`:'<p class="subtle">还没有活动记录。</p>'}</div>
</div></section>`;
}
export function agentAccessRows(d,result={}){
 return agentAccess(d,result).map(({name,last})=>{
  const known=['ok','empty','local'].includes(result.state);
  const label=last?'已有提交':known?'未接入':result.state==='unauthorized'?'登录后查看':result.state==='loading'?'读取中':'未读取';
  const title=last?esc(last.title||'上传'):'—';
  const content=last&&!last.upload?`<a href="${link('activity',{selected:last.id})}">${title}</a>`:title;
  return `<tr><td>${esc(name)}</td><td><span class="badge${last?'':' neutral'}">${label}</span></td><td>${content}${last?' · '+esc(readTime(last.at)):''}</td></tr>`;
 }).join('');
}
export function agentAccessMarkup(d){
 return `<section class="agent-access" aria-label="智能体接入状态"><h3>接入状态</h3><table><thead><tr><th>智能体</th><th>状态</th><th>最近提交</th></tr></thead><tbody>${agentAccessRows(d,{state:'loading'})}</tbody></table><div data-agent-activity></div></section>`;
}
