import {readTime} from './manager-desk.js';
import {projectHandoffLink} from './project-handoff.js';
import {AGENT_DIRECTORY_ROLES,uploadAgentRole} from './agent-roles.js';
import {textFileForTask} from './local-text-tasks.js';
const e=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const link=(path,label)=>`<a class="text-link" href="${e(path)}">${e(label)} ↗</a>`;
const destinations={GROK:[['打开 Grok Bot','https://grok.com/']],LOVABLE:[['打开 Lovable','https://lovable.dev/']],KIMI:[['打开 Kimi','https://www.kimi.com/']],GENSPARK:[['打开 Genspark','https://www.genspark.ai/']],GEMINI:[['打开 Gemini','https://gemini.google.com/']],DEEPSEEK:[['打开 DeepSeek','https://chat.deepseek.com/']]};
const workspaceRoute=(part,params)=>'#/'+part+'?'+new URLSearchParams(params);
const reviewStatus={pending:'待审批',confirmed:'已确认',returned:'已退回',superseded:'已更新'};
const textStatus={registered:'待结果',pending_review:'待审批',confirmed:'已确认',returned:'已退回'};
function agentDeliveryRow(data,delivery){
 const file=data.files.find(row=>row.id===delivery.fileId);
 const version=file?.versions.find(row=>row.id===delivery.versionId);
 const review=data.approvals.find(row=>row.id===delivery.approvalId);
 if(!file||!version)return '';
 const output=link(workspaceRoute('artifacts',{selected:file.id,version:version.id}),file.name+' · '+version.label);
 const decision=review?link(workspaceRoute('approvals',{selected:review.id,status:review.status==='pending'?'pending':'done',project:review.projectId}),reviewStatus[review.status]||'查看审批'):'';
 return `<li class="agent-version-row">${output}${decision}</li>`;
}
function uploadJobCard(data,job,selectedId){
 const project=data.projects.find(row=>row.id===job.projectId);
 if(!project)return '';
 const context=/^ct_(job|upload)_/.test(job.id)?{jobId:job.id}:{};
 const versions=job.deliveries.slice().reverse().map(row=>agentDeliveryRow(data,row)).join('');
 const legacy=job.provenance==='upload'?'':link(workspaceRoute('agents',{selected:job.id}), '任务登记');
 return `<details class="agent-task-card" data-agent-job="${e(job.id)}"${selectedId===job.id?' open':''}>
  <summary><strong>${e(job.title)}</strong><small>${e(project.name)} · ${job.deliveries.length} 个交付版本</small></summary>
  <div class="button-row">${link('#/projects/'+encodeURIComponent(project.id),'所属项目')}${projectHandoffLink(data,project.id,context)}${legacy}</div>
  ${versions?`<ul class="agent-version-list">${versions}</ul>`:''}</details>`;
}
export function uploadAgentWorkspace(data,role,q){
 const selected=q.get('selected'),project=q.get('project');
 const owned=(data.agentWork?.jobs||[]).filter(job=>job.agent===role.identity&&(!project||job.projectId===project));
 const tasks=owned.filter(job=>!selected||job.id===selected).sort((a,b)=>String(b.updatedAt).localeCompare(String(a.updatedAt)));
 const global=(data.textQueue||[]).filter(row=>row.provenance==='upload'&&row.agent===role.identity);
 const materials=(data.workspace?.materials||[]).filter(row=>row.id.startsWith('upl_')&&row.source===role.name);
 const saved=(data.activities||[]).filter(row=>row.source==='agent-upload'&&row.outcome==='saved'&&uploadAgentRole(row.actor)?.id===role.id).slice(0,5);
 const records=(title,body)=>body?`<section class="agent-submissions"><h3>${title}</h3><ul>${body}</ul></section>`:'';
 const texts=global.map(row=>`<li>${link(row.href,row.title)}<small>${e(textStatus[row.status]||'')}</small></li>`).join('');
 const sources=materials.slice().reverse().map(row=>`<li>${link(workspaceRoute('library',{selected:row.id,version:row.currentVersionId}),row.name)}</li>`).join('');
 const historic=(data.workspace?.materials||[]).filter(material=>material.source==='公开浏览器状态自报 · 未核验').flatMap(material=>material.versions.flatMap(version=>{
  const lines=version.content?.split('\n')||[];
  if(!lines.includes('自称来源：'+role.identity))return [];
  const reference=lines.find(line=>line.startsWith('任务标识：'))?.slice('任务标识：'.length);
  return [`<li>${link(workspaceRoute('library',{selected:material.id,version:version.id}),reference||material.name)}</li>`];
 })).join('');
 const recent=saved.map(row=>`<li>${link(workspaceRoute('activity',{selected:row.id}),row.title||'提交记录')}<time>${e(readTime(row.at))}</time></li>`).join('');
 return `<section class="agent-workspace" data-upload-workspace="${e(role.id)}" aria-label="${e(role.name)} 工作区"><header class="agent-workspace-hero">
  <div><h2 id="detail-page-title" tabindex="-1">${e(role.name)}</h2><p class="agent-workspace-role">${e(role.role)}</p></div>
  <img src="/assets/motion/${e(role.scene)}.jpg" alt="" width="640" height="400"></header>
  <section class="agent-task-section"><div class="agent-section-heading"><h3>项目任务</h3><span>${tasks.length} 项</span></div>
  ${tasks.length?`<div class="agent-task-grid">${tasks.map(job=>uploadJobCard(data,job,selected)).join('')}</div>`:'<p>尚无项目任务</p>'}</section>
  ${records('文字交接',texts)}${records('提交的资料',sources)}${records('最近上传',recent)}${records('历史自报 · 未核验',historic)}</section>`;
}
export function agentWorkspaceMarkup(data,agent,scope,{hostedShowcase=false}={}){
 const role=AGENT_DIRECTORY_ROLES.find(r=>r.id===agent)||{id:agent,name:agent||'智能体',role:'任务与交接'};
 const local=scope==='local',hermes=role.id==='HERMES',tasks=local&&hermes?data.tasks:[],files=tasks.map(t=>textFileForTask(data,t.id)).filter(Boolean);
 const image=role.image?'/'+role.image:'/assets/motion/'+(role.scene||'agents-source-hq-20261028')+'.jpg';
 const external=(destinations[role.id]||[]).map(([label,href])=>`<a class="outline-button" href="${e(href)}" target="_blank" rel="noopener noreferrer">${e(label)} ↗ <span class="sr-only">（外部网站，新窗口）</span></a>`).join('');
 const action=hermes&&hostedShowcase?'<a class="outline-button" href="/connect/">打开文字交接</a>':hermes?`<button type="button" class="outline-button" data-noor-connect>${local?'＋ 新建 Hermes 文字任务':'在 Mac 上打开 Hermes 任务'}</button>`:'';
 const records=local&&hermes?`<section class="agent-task-section" aria-label="可交给 Hermes 的文字任务"><div class="agent-section-heading"><h3>可交给 Hermes 的文字任务</h3><span>${tasks.length} 项 · ${files.length} 份正文</span></div><p class="subtle">既有文字任务未自动分配；选择并保存后，可手动交给 Hermes，结果保存在本机。</p><div class="agent-task-grid">${tasks.map(t=>{const f=textFileForTask(data,t.id),v=f?.versions.find(v=>v.id===f.currentVersionId),p=data.projects.find(p=>p.id===t.projectId);return `<article class="agent-task-card"><p class="agent-workspace-eyebrow">${e(p?.name||'项目')} · ${t.status==='done'?'已完成':'待处理'}</p><h4>${e(t.title)}</h4><p class="agent-task-excerpt">${e(v?.content?.slice(0,150)||'还没有正文，打开任务继续填写。')}</p><small>负责人 ${e(t.owner||'本人')} · ${v?e(v.label)+' / '+f.versions.length+' 个版本':'正文待补充'}</small><div class="button-row"><button type="button" class="outline-button" data-text-task="${e(t.id)}">打开任务</button>${link('#/projects/'+encodeURIComponent(t.projectId),'所属项目')}${f?link('#/artifacts?selected='+encodeURIComponent(f.id),'正文与版本'):''}</div></article>`;}).join('')||'<div class="agent-workspace-empty"><h4>从一项文字任务开始</h4><p>先选择本地项目并保存任务，再明确交给 Hermes 处理。</p></div>'}</div></section>`:`<section class="agent-workspace-empty"><h3>${hermes?(hostedShowcase?'文字交接':'在你的 Mac 上继续工作'):'任务分发尚未接入'}</h3><p>${hermes?(hostedShowcase?'查看并管理已保存的文字任务和交接记录。':'本机工作区可以保存文字任务，并由你选择是否交给 Hermes。'):'此页面可通过上方入口打开对应官网；目前不会自动发送任务或显示实时状态。'}</p></section>`;
 return `<section class="agent-workspace" aria-label="${e(role.name)} 工作区"><header class="agent-workspace-hero"><div><p class="agent-workspace-eyebrow">${local?'本机工作区':'角色与工作方式'}</p><h2 id="detail-page-title" tabindex="-1">${e(role.name)}</h2><p class="agent-workspace-role">${e(role.role)}</p><p>${hermes?(hostedShowcase?'登记文字任务、保存结果和审批意见。':'将文字任务明确交给 Hermes，结果保存在这台 Mac。'):'查看角色和对应软件入口，按需前往外部网站。'}</p>${action}${external?`<div class="button-row">${external}</div><p class="subtle">外部网站，未通过此页面接入或自动发送任务。</p>`:''}</div><img src="${e(image)}" alt="" width="640" height="400"></header><div class="agent-workspace-status"><span>${hermes&&local?'手动提交 · 文字任务':'自动执行 · 尚未接入'}</span><span>${local?'数据 · 本机保存':'数据 · 此页不读取你的私人任务'}</span></div>${records}<section class="agent-workspace-links" aria-label="关联工作"><div><h3>资料与项目</h3><p>将参考资料关联到项目，交接时能找到对应来源。</p>${link('#/library','打开资料库')}</div><div><h3>结果与版本</h3><p>${hermes?'正文修改保留历史，Hermes 结果在对应任务中查看。':'每次正文修改保留历史版本。'}</p>${link('#/artifacts','查看产物')}</div><div><h3>活动记录</h3><p>查看实际保存和编辑记录，回到工作发生的位置。</p>${link('#/activity','查看活动')}</div></section></section>`;
}
