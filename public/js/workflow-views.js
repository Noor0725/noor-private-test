import {projectRoundMarkup} from './project-round-view.js';
import {projectHandoffLink,handoffJobId} from './project-handoff.js';
import {CURRENT_AGENT_ROLES, ACTIVE_AGENT_ROLES} from './agent-roles.js';
import {projectCategory} from './business-categories.js';
import {auditEvents} from './audit-record.js';
import {displayModeSetting,readDisplayMode} from './display-mode.js';
const night = readDisplayMode()==='dynamic' ? await import('./night-business.js') : {};
const dynamicSettings = readDisplayMode()==='dynamic' ? await import('./dynamic-settings.js') : {};
const videoSettings = readDisplayMode()==='dynamic' ? await import('./chapter-video.js') : {};
const staticViews = readDisplayMode()==='static' ? await import('./static-business.js') : {};
const {renderNightBusiness,renderNightMarkdown,collapseNightAgentTools}=night;
const {chapterVideoSettingsMarkup}=videoSettings;
import {jobs,agentJobState} from './agent-work.js';
import {reviewContextCurrent} from './input-context.js';
import {FILE_LIMIT_NOTE,fileUsage} from './local-files.js';
import {renderAgentCards} from './agent-status.js';
import {renderWorkspacePage} from './workspace-views.js';
import {runForProject,projectReferences,materialVersion} from './workspace-model.js';
import {themePreferences} from './theme-preferences.js';
import {renderThemeEditor} from './theme-editor.js';
import {AGENTS,CATEGORIES,counts,projectState,projectPhase,phaseLabel,projectPhaseCounts,currentReviews,fileState,fileVersion,approvalLabel} from './workflow-model.js';
export const e = v => String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const url = (path,params={}) => '#/'+path+(Object.keys(params).length?'?'+new URLSearchParams(params):'');
const a=(path,label,params={},cls='outline-button')=>`<a class="${cls}" href="${e(url(path,params))}">${e(label)}</a>`;
const empty=(text='没有符合条件的记录')=>`<div class="empty-state"><p>${e(text)}</p><small>可调整筛选，或通过页面按钮创建记录。</small></div>`;
const badge=(text,neutral=false)=>`<span class="badge ${neutral?'neutral':''}">${e(text)}</span>`;
const option=(value,label,selected)=>`<option value="${e(value)}" ${selected===value?'selected':''}>${e(label)}</option>`;
const select=(name,label,values,current)=>`<label class="filter-field"><span>${e(label)}</span><select name="${name}">${values.map(v=>option(v[0],v[1],current||'')).join('')}</select></label>`;
const projectOptions=d=>[['','全部项目'],...d.projects.map(p=>[p.id,p.name])];
const search=q=>`<label class="search-field"><span class="sr-only">关键词</span><input name="q" type="search" placeholder="搜索名称、项目或关键词…" value="${e(q||'')}" aria-label="关键词"></label><button class="outline-button" type="submit">搜索</button>`;
const head=(title,en,extra='')=>`<div class="page-heading"><div><h2 id="page-title" tabindex="-1">${e(title)}</h2><p class="micro latin">${en}</p></div>${extra}</div>`;
const title=(text,sub='')=>`<div class="section-heading"><h3>${e(text)}</h3>${sub?`<small>${e(sub)}</small>`:''}</div>`;
const time=at=>{const date=new Date(at);return Number.isNaN(date.getTime())?'—':new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).format(date);};
const dateKey=at=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(at));
const pName=(d,id)=>d.projects.find(p=>p.id===id)?.name||'—';
const rows=(pairs)=>`<dl class="meta-grid">${pairs.map(([k,v])=>`<dt>${e(k)}</dt><dd>${e(v)}</dd>`).join('')}</dl>`;
const tabs=(path,items,selected,params={},key='tab')=>`<nav class="page-tabs" aria-label="页面选项">${items.map(([k,label])=>`<a class="${k===selected?'active':''}" ${k===selected?'aria-current="page"':''} href="${e(url(path,{...params,[key]:k}))}">${e(label)}</a>`).join('')}</nav>`;
function preview(d,f,versionId,scope='output',formatted=false,markdownOptions) {
 const textDocument=content=>formatted?renderNightMarkdown(content,markdownOptions):`<pre class="text-document">${e(content)}</pre>`;
 const v=scope==='library'?materialVersion(d,f.id,versionId):fileVersion(d,f.id,versionId);
 if(!v)return empty('此版本不存在');
 if(scope==='output'){
  const delivery=jobs(d).flatMap(job=>job.deliveries).find(item=>item.fileId===f.id&&item.versionId===v.id);
  if(delivery?.materialId){
   const material=d.workspace.materials.find(item=>item.id===delivery.materialId);
   if(material)return preview(d,material,delivery.materialVersionId,'library',formatted,markdownOptions);
  }
 }
 if(v.attachment?.fileId){const a=v.attachment;return `<div class="preview-toolbar"><span>云端文件 · ${e(v.label)}</span><a class="text-link" href="/api/noor/files/${encodeURIComponent(a.fileId)}" download="${e(a.name)}">下载文件</a></div><p class="subtle">${e(a.name)} · ${e(a.mime)} · ${(a.size/1024).toFixed(1)} KiB</p>${a.mime.startsWith('image/')?`<div class="file-preview"><img loading="lazy" decoding="async" class="file-image local-file-image" src="/api/noor/files/${e(a.fileId)}?preview=1" alt="${e(f.name)} ${e(v.label)} 云端图片"></div><p class="preview-error" hidden>图片暂不可读取，请刷新重试。</p>`:a.mime==='text/plain'?`<div class="file-preview">${textDocument(v.content)}</div>`:a.mime==='application/octet-stream'?'<p class="notice">受限 Office 附件 · 未经恶意软件扫描。仅检查扩展名、ZIP 容器标识、大小与摘要；未验证内部结构，不解析、解压或在线预览。仅在你明确点击时下载原文件，下载后请自行检查。宏格式扩展名不支持，改名的主动内容无法识别。</p>':'<p class="notice">PDF 仅保存文件与元数据，不嵌入执行；请主动下载。</p>'}`;}if(v.attachment){const x=v.attachment;const body=f.type==='text'?textDocument(v.content):f.type==='image'?`<img class="file-image local-file-image" src="data:${e(x.mime)};base64,${x.base64}" alt="${e(f.name+' '+v.label+' 本地图片')}">`:f.type==='restricted'?`<div class="empty-state"><p>Office 文件仅保存和下载，不提供内嵌预览。</p><small>仅检查文件容器，未进行恶意软件扫描。</small></div>`:`<div class="empty-state"><p>PDF 仅保存文件与元数据，不提供内嵌预览。</p><small>不会打开 PDF 脚本、交互或外链；下载不等于安全扫描。</small></div>`;return `<div class="preview-toolbar"><strong>本地文件 · ${e(v.label)}</strong><button class="text-link" data-download="${f.id}" data-scope="${scope}" data-version="${v.id}">下载本地文件</button></div><p class="preview-note">${e(x.name)} · ${e(x.mime)} · ${(x.size/1024).toFixed(1)} KiB</p><div class="file-preview">${body}</div><p class="preview-error" hidden>本地图片预览失败，原文件记录未替换。</p>`;}
 const imageUrl=f.type==='image'?v.url:v.previewImage;
 let body=f.type==='text'?textDocument(v.content):imageUrl?`<img class="file-image" src="${e(imageUrl)}" alt="${e(f.name+' '+v.label+' 原色页预览')}" data-preview-resource="${e(imageUrl)}">`:empty('此格式暂不支持内嵌预览，请打开或下载原文件。');
 const note=f.type==='docx'?'Word 暂不支持直接预览；下方页图由同版本、同内容 PDF 渲染，原 Word 可打开或下载。':f.type==='pdf'?'下方为同版本 PDF 的原色页图；可打开原 PDF 查看、缩放或下载。':'';
 return `<div class="preview-toolbar"><strong>材料预览 <span>${e(v.label)}</span></strong><div><button class="text-link" data-open="${f.id}" data-scope="${scope}" data-version="${v.id}">打开原文件</button><button class="text-link" data-download="${f.id}" data-scope="${scope}" data-version="${v.id}">下载</button></div></div>${note?`<p class="preview-note">${note}</p>`:''}<div class="file-preview">${body}</div><p class="preview-error" role="status" hidden>预览加载失败。请重试或打开／下载原文件；不会替换成其他版本。</p><p class="preview-note">固定规则：保留文件原色，不受深色主题影响。</p>`;
}
export function artifactPreview(d,id,version,scope,markdownOptions){
 const file=(scope==='library'?d.workspace.materials:d.files).find(item=>item.id===id);
 if(!file)return null;
 const entry=scope==='library'?materialVersion(d,id,version):fileVersion(d,id,version);
 return entry?{title:entry.attachment?.name||file.name,html:preview(d,file,version,scope,true,markdownOptions)}:null;
}
export function overview(d) {
 const c=counts(d);
 return {c,projects:d.projects.map(p=>{const pending=projectPhase(d,p)==='review';return `<tr><td><a class="row-title" href="${url('projects/'+p.id)}">${e(p.name)}</a></td><td data-label="状态">${badge(projectState(d,p))}</td><td data-label="下一步">${e(p.next)}</td><td data-label="截止"><span class="deadline">${e(p.deadline||'未设置')}</span></td><td data-label="操作">${a(pending?'approvals':'projects/'+p.id,pending?'去审批':'进入项目',pending?{project:p.id}:{})}</td></tr>`;}).join('')||(d.isDemo?'<tr><td colspan="5">暂无演示项目</td></tr>':'<tr><td colspan="5">个人工作区尚无项目。</td></tr>'),
 agents:ACTIVE_AGENT_ROLES.map(({id,name,role})=>`<a class="agent" href="${url('agents',{agent:id})}"><span class="agent-name">${e(name)}</span><span class="agent-desc">${e(role)}</span></a>`).join(''),
 activity:auditEvents(d).slice(0,3).map(x=>`<li><time>${e(time(x.at).split(' ').at(-1))}</time><span class="event-dot" aria-hidden="true"></span><a class="event-copy" href="${url('activity',{selected:x.id})}">${e(x.title)}</a></li>`).join('')||'<li>暂无活动</li>',
 approvals:currentReviews(d).filter(x=>x.status==='pending'&&projectPhase(d,d.projects.find(p=>p.id===x.projectId))==='review').slice(0,3).map((r,i)=>`<article class="approval-card"><div class="approval-top"><span class="approval-number">${String(i+1).padStart(2,'0')}</span><h3 class="approval-title">${e(pName(d,r.projectId))} · ${e(r.kind)}</h3>${badge('待处理')}</div><p class="approval-desc">${e(r.question)}</p><div class="button-row">${a('approvals','查看材料与审批',{selected:r.id,project:r.projectId})}<small>${e(fileVersion(d,r.fileId,r.versionId).label)} · ${d.isDemo?'仅模拟':'人工审批记录'}</small></div></article>`).join('')||empty('暂无待处理审批'),
 files:d.files.slice(0,4).map(f=>`<li class="artifact-item"><a class="artifact-button" href="${url('artifacts',{selected:f.id})}"><span class="file-icon" aria-hidden="true"></span><span class="artifact-copy"><span class="artifact-name">${e(f.name)}</span><span class="artifact-meta">${e(fileVersion(d,f.id).label)} · ${e(pName(d,f.projectId))}</span></span><span class="artifact-state">${e(fileState(d,f))}</span></a></li>`).join('')||empty('暂无项目文件')};
}
const staticUi={e,url,a,empty,badge,select,search,head,title,time,rows,projectOptions,projectState,currentReviews,CATEGORIES,projectCategory,phaseLabel,projectPhaseCounts,filesTable,fileVersion,fileState,approvalLabel,pName,projectDetail};
function projects(d,q,selectedId) {
 const category=q.get('category')?projectCategory(q.get('category')):'';
 const requested=q.get('status')||'',status=({'进行中':phaseLabel.working,'待我处理':phaseLabel.review,'已完成':phaseLabel.delivered,'已归档':phaseLabel.delivered})[requested]||requested;
 const keyword=(q.get('q')||'').toLowerCase();
 const workflowLabels=Object.values(phaseLabel);
 const extraStates=new Map();
 for(const project of d.projects){
  const label=projectState(d,project);
  if(!workflowLabels.includes(label))extraStates.set(label,(extraStates.get(label)||0)+1);
 }
 const list=d.projects.filter(p=>(!category||projectCategory(p.category)===category)&&(!status||projectState(d,p)===status||phaseLabel[projectPhase(d,p)]===status)&&`${p.name} ${p.description} ${p.owner}`.toLowerCase().includes(keyword));
 const dynamic=readDisplayMode()==='dynamic';
 const selected=dynamic?d.projects.find(p=>p.id===selectedId):list.find(p=>p.id===selectedId)||list[0];const params=Object.fromEntries(q);delete params.tab;
 if(readDisplayMode()==='dynamic')return renderNightBusiness({page:'projects',d,q,list,selected,selectedId,parts:{filters:`<form class="filters" data-filter="projects">${select('category','业务类型',[['','全部类型'],...CATEGORIES.map(x=>[x,x])],category)}${select('status','项目状态',[['','全部状态'],...Object.entries(projectPhaseCounts(d)).map(([phase,count])=>[phaseLabel[phase],phaseLabel[phase]+' · '+count]),...[...extraStates].map(([label,count])=>[label,label+' · '+count])],status)}${search(q.get('q'))}</form>`,detail:selected?projectDetail(d,selected.id,q,true):''}});
 return staticViews.projects({d,q,category,status,list,selected,params},staticUi);
}
function projectDetail(d,pid,q,embedded=false) {
 const p=d.projects.find(p=>p.id===pid);if(!p)return head('未找到项目','PROJECTS')+empty('项目可能已被删除或无权查看')+a('projects','返回项目');
 if(readDisplayMode()==='dynamic'&&(!q.has('tab')||q.get('tab')==='overview'))return projectRoundMarkup(d,p,{selected:q.get('round')});
 const tab=q.get('tab')||'overview',f=d.files.filter(f=>f.projectId===pid),t=d.tasks.filter(t=>t.projectId===pid),reviews=currentReviews(d,pid);
 let content='';
 const taskList=()=>`${!d.isDemo&&p.lifecycle==='active'?`<div class="personal-task-heading"><p class="subtle">${t.filter(x=>x.status==='done').length} / ${t.length} 已完成 · 人工记录</p><button class="outline-button" data-action="new-task" data-project="${pid}">＋ 新增任务</button></div>`:''}<ul class="task-list">${t.map(t=>`<li><span class="task-check ${t.status==='done'?'done':''}">${t.status==='done'?'✓':'○'}</span><span>${e(t.title)}<small>${e(t.owner)} · ${d.isDemo?'示例任务':'个人任务'}</small></span>${badge(t.status==='done'?'已完成':'待处理',true)}${!d.isDemo&&p.lifecycle==='active'?`<div class="task-actions"><button class="outline-button" data-action="edit-task" data-project="${pid}" data-task="${t.id}">编辑任务</button><button class="outline-button" data-action="task-state" data-task="${t.id}" data-status="${t.status==='done'?'todo':'done'}">${t.status==='done'?'重新打开':'标记完成'}</button></div>`:''}</li>`).join('')||empty('暂无任务；创建项目不会启动执行')}</ul>`;
 if(tab==='overview')content=`<div class="detail-columns"><section class="inner-panel">${title('项目目标')}<p>${e(p.description)}</p></section><section class="inner-panel">${title('验收标准')}<p>${e(p.acceptance)}</p></section><section class="inner-panel">${title('当前进展')}<p>${e(p.stage)}</p></section><section class="inner-panel">${title('下一步')}<p>${e(p.next)}</p></section></div><section class="inner-panel">${title('任务清单',d.isDemo?'仅示例关联，无自动执行':'手动维护，无自动执行')}${taskList()}</section>`;
 else if(tab==='materials')content=`<p class="subtle">资料库输入 · 引用固定来源版本，不计入项目产物。</p><ul class="input-reference-list">${projectReferences(d,pid).map(r=>{const m=d.workspace.materials.find(m=>m.id===r.materialId),v=materialVersion(d,m.id,r.versionId);return `<li>${a('library',m.name,{selected:m.id,version:v.id},'row-title')}<small>${e(v.label)} · ${e(m.source)}</small></li>`;}).join('')||'<li>暂无输入材料引用。</li>'}</ul>${a('library','去资料库关联材料')}`;
 else if(tab==='tasks')content=taskList();
 else if(tab==='files'){const activeProject=d.projects.find(item=>item.lifecycle==='active');content=(!d.isDemo?(p.lifecycle==='active'?`<div class="button-row"><button class="primary-button" data-action="new-artifact" data-project="${pid}">＋ 登记文字产物</button></div>`:`<p class="notice">此项目已结束或归档，现有产物仍可查看与下载。新增产物请先进入进行中的项目，避免登记到其他项目。</p><div class="button-row">${activeProject?a('projects/'+activeProject.id,'进入进行中项目：'+activeProject.name,{tab:'files'}):'<p class="subtle">暂无进行中的项目。</p>'}</div>`):'')+filesTable(d,f);}
 else if(tab==='approvals')content=reviews.map(r=>`<div class="record-row"><span>${e(r.kind)} · ${e(fileVersion(d,r.fileId,r.versionId).label)}</span>${badge(approvalLabel(r))}${a('approvals','查看审批',{selected:r.id,project:pid,status:r.status==='pending'?'pending':'done'})}</div>`).join('')||empty('暂无审批');
 else if(tab==='records')content=d.activities.filter(x=>x.projectId===pid).map(x=>`<div class="record-row"><span>${e(time(x.at))} · ${e(x.title)} · ${x.source==='personal'?'个人记录':'记录'}</span>${a('activity','查看记录',{selected:x.id,project:pid})}</div>`).join('')||empty('暂无项目记录');
 else content=empty('未知项目页签');
 return (embedded?'':head(p.name,'PROJECT DETAIL',a('projects','返回项目')))+`<section class="panel page-panel"><div class="detail-intro"><div><h3>${e(p.name)}</h3><p class="subtle">${e(p.description)}</p></div>${badge(projectState(d,p))}</div>${projectHandoffLink(d,pid)}${rows([['业务分类',projectCategory(p.category)],['当前阶段',p.stage],['负责人',p.owner],['截止日期',p.deadline||'未设置']])}${!d.isDemo&&p.lifecycle==='active'?`<div class="button-row project-edit-actions"><button class="outline-button" data-action="edit-project" data-project="${pid}">编辑项目</button><button class="outline-button" data-action="new-artifact" data-project="${pid}">登记文字产物</button></div>`:''}<div class="project-flow-link">${a('workflows','查看完整工作流',{project:pid},'text-link')}</div>${tabs('projects/'+pid,[['overview','概况'],['tasks','任务'],['files','文件与版本'],['materials','输入材料'],['approvals','审批'],['records','项目记录']],tab,Object.fromEntries(q))}${content}</section>`;
}
function approvals(d,q) {
 const status=q.get('status')||'pending',pid=q.get('project')||'',keyword=(q.get('q')||'').toLowerCase();
 const list=d.approvals.filter(r=>(status==='pending'?r.status==='pending':r.status!=='pending')&&(!pid||r.projectId===pid)&&`${pName(d,r.projectId)} ${r.kind} ${r.applicant} ${d.files.find(f=>f.id===r.fileId).name}`.toLowerCase().includes(keyword));
 const r=list.find(r=>r.id===q.get('selected'))||(readDisplayMode()==='dynamic'?undefined:list[0]);let detail=empty('请选择一条审批，或调整筛选');
 if(r){const f=d.files.find(f=>f.id===r.fileId),v=fileVersion(d,f.id,r.versionId),tab=q.get('tab')||'preview';
 let body=tab==='changes'?`<section class="inner-panel">${title('本次修改')}<p>${e(v.summary)}</p></section>`:tab==='history'?`<ul class="history-list">${d.approvals.filter(x=>x.fileId===f.id).map(x=>`<li><strong>${e(fileVersion(d,f.id,x.versionId).label)} · ${e(x.kind)}</strong><p>${e(approvalLabel(x))} · ${e(x.comment||'暂无处理意见')}<br>${e(time(x.decidedAt||x.createdAt))}</p></li>`).join('')}</ul>`:preview(d,f,r.versionId,'output',readDisplayMode()==='dynamic');
 detail=`<div class="detail-intro"><h3>${e(pName(d,r.projectId))} · ${e(r.kind)}</h3>${badge(approvalLabel(r))}</div>${projectHandoffLink(d,r.projectId,{jobId:handoffJobId(d,'approvalId',r.id)})}<p class="subtle">${e(f.name)} · ${e(v.label)} · ${e(r.applicant)}</p><p class="decision-question"><strong>这次要决定什么</strong>${e(r.question)}</p>${tabs('approvals',[['preview','材料预览'],['changes','本次修改'],['history','审批记录']],tab,{status,project:pid,selected:r.id,q:q.get('q')||''})}${r.inputSignature?`<p class="notice">审批绑定输入：${e(JSON.parse(r.inputSignature).inputs.map(ref=>{const m=d.workspace.materials.find(m=>m.id===ref.materialId);return (m?.name||ref.materialId)+' '+(m?.versions.find(v=>v.id===ref.versionId)?.label||ref.versionId);}).join('；')||'无输入引用')}。流程：${e(JSON.parse(r.inputSignature).template)}。</p>`:''}${!reviewContextCurrent(d,r)?'<p class="notice">输入来源或流程模板已变化：此记录仅保留历史，不能用于当前交接。请按当前输入重新送审。</p>':''}${body}<div class="decision-bar"><p>${d.isDemo?'仅模拟指定版本的':'仅确认指定版本的'}${e(r.kind)}，不代表发布或对外交付，不会执行 Agent。</p>${r.status==='pending'&&reviewContextCurrent(d,r)?`<label class="comment-field">修改意见（退回必填）<textarea id="review-comment" rows="2" maxlength="2000" placeholder="填写需要修改的具体内容…"></textarea></label><p id="decision-error" class="inline-error" role="alert"></p><div class="button-row"><button class="outline-button" data-decision="returned" data-review="${r.id}">退回修改</button><button class="primary-button" data-decision="confirmed" data-review="${r.id}">确认${r.kind==='内容审核'?'内容':'定版'} ${e(v.label)}</button></div>`:`<p>${e(r.comment||'此审批已处理，记录保留。')} ${a('projects/'+r.projectId,'查看项目')}</p>`}</div>`;
 if(readDisplayMode()!=='dynamic'&&themePreferences.theme('approvals').id==='black'){
  if(f.type==='text')detail=detail.replace('固定规则：保留文件原色，不受深色主题影响。','文字采用低亮度阅读底色；打开或下载可查看原文件。');
  detail=detail.replace(`<div class="detail-intro"><h3>${e(pName(d,r.projectId))} · ${e(r.kind)}</h3>${badge(approvalLabel(r))}</div><p class="subtle">${e(f.name)} · ${e(v.label)} · ${e(r.applicant)}</p>`,`<header class="detail-intro detail-focus"><div><p class="detail-eyebrow">${e(r.kind)}</p><h3>${e(f.name)}</h3></div>${badge(approvalLabel(r))}</header><details class="detail-provenance"><summary>项目、来源与送审版本</summary>${rows([['所属项目',pName(d,r.projectId)],['送审版本',v.label],['提交人',r.applicant],['提交时间',time(r.createdAt)]])}</details>`);
 }

 }
 if(readDisplayMode()==='dynamic')return renderNightBusiness({page:'approvals',d,q,list,selected:r,parts:{filters:`<form class="filters" data-filter="approvals">${select('status','处理状态',[['pending','待处理 · '+d.approvals.filter(x=>x.status==='pending').length],['done','已处理 · '+d.approvals.filter(x=>x.status!=='pending').length]],status)}${select('project','项目',projectOptions(d),pid)}${search(q.get('q'))}</form>`,detail}});
 return staticViews.approvals({d,q,status,pid,list,r,detail},staticUi);
}
function filesTable(d,files,params={}) {
 return `<div class="local-table-scroll"><table class="files-table"><thead><tr><th>文件名</th><th>所属项目</th><th>版本</th><th>状态</th><th>更新时间</th></tr></thead><tbody>${files.map(f=>`<tr class="${params.selected===f.id?'selected-row':''}"><td><a href="${e(url('artifacts',{...params,selected:f.id}))}">${e(f.name)}</a></td><td>${e(pName(d,f.projectId))}</td><td>${e(fileVersion(d,f.id).label)}</td><td>${badge(fileState(d,f))}</td><td>${e(time(fileVersion(d,f.id).at))}</td></tr>`).join('')||'<tr><td colspan="5">暂无符合条件的文件</td></tr>'}</tbody></table></div>`;
}
function artifacts(d,q) {
 if(readDisplayMode()==='dynamic'&&!q.get('selected'))return renderNightBusiness({page:'artifacts',d,q});
 const pid=q.get('project')||'',type=q.get('type')||'',status=q.get('status')||'',keyword=(q.get('q')||'').toLowerCase();
 const list=d.files.filter(f=>(!pid||f.projectId===pid)&&(!type||f.type===type)&&(!status||fileState(d,f)===status)&&`${f.name} ${pName(d,f.projectId)}`.toLowerCase().includes(keyword));
 const f=list.find(f=>f.id===q.get('selected'))||(readDisplayMode()==='dynamic'?undefined:list[0]),params={project:pid,type,status,q:q.get('q')||'',...(readDisplayMode()==='dynamic'&&q.get('expanded')?{expanded:q.get('expanded')}:{})};let detail=empty('请选择文件');
 if(f){const v=fileVersion(d,f.id,q.get('version'))||fileVersion(d,f.id);
 detail=`<div class="detail-intro"><h3>${e(f.name)}</h3>${badge(fileState(d,f,v.id))}</div>${projectHandoffLink(d,f.projectId,{jobId:handoffJobId(d,'fileId',f.id)})}${rows([['所属项目',pName(d,f.projectId)],['当前版本',fileVersion(d,f.id).label],['正在查看',v.label+(v.id===f.currentVersionId?' · 当前':' · 历史只读')]])}${preview(d,f,v.id,'output',readDisplayMode()==='dynamic')}<section class="inner-panel">${title('修改摘要')}<p>${e(v.summary)}</p></section><section>${title('线性版本历史',f.versions.length+' 个版本')}<ol class="history-list">${[...f.versions].reverse().map(vv=>`<li><a href="${e(url('artifacts',{...params,selected:f.id,version:vv.id}))}">${e(vv.label)}${vv.id===f.currentVersionId?' · 当前':''}</a><small>${e(time(vv.at))}</small><p>${e(vv.summary)}</p></li>`).join('')}</ol></section><div class="button-row artifact-actions">${f.type==='text'&&v.id===f.currentVersionId&&d.projects.find(p=>p.id===f.projectId).lifecycle==='active'?`<button class="outline-button" data-action="new-version" data-file="${f.id}">${d.isDemo?'创建文字材料新版本（演示）':'创建文字新版本'}</button>${!d.isDemo&&['内容审核','初稿定版'].some(kind=>!d.approvals.some(a=>a.fileId===f.id&&a.versionId===v.id&&a.kind===kind&&reviewContextCurrent(d,a)))?`<button class="primary-button" data-action="submit-version" data-file="${f.id}" data-version="${v.id}">送审 ${e(v.label)}</button>`:''}`:''}</div>${!d.isDemo?'<p class="notice">保存版本不会自动送审；退回后请创建修改版本，再主动送审。旧批准不适用于新版本。</p>':''}<p class="preview-note">历史查看和下载不会覆盖当前版本。文件随项目归档。</p>`;
 detail=detail.replace('<p class="preview-note">固定规则：保留文件原色，不受深色主题影响。</p>','');
 if(q.get('version')&&!fileVersion(d,f.id,q.get('version')))detail='<p class="notice" role="status">请求的产物版本不存在，当前显示最新版本；请核对后再打开、下载或送审。</p>'+detail;
 if(readDisplayMode()!=='dynamic'&&themePreferences.theme('artifacts').id==='black'){
  if(f.type==='text')detail=detail.replace('固定规则：保留文件原色，不受深色主题影响。','文字采用低亮度阅读底色；打开或下载可查看原文件。');
  detail=detail.replace('class="detail-intro"','class="detail-intro detail-focus"').replace(rows([['所属项目',pName(d,f.projectId)],['当前版本',fileVersion(d,f.id).label],['正在查看',v.label+(v.id===f.currentVersionId?' · 当前':' · 历史只读')]]),`<p class="detail-eyebrow">${e(pName(d,f.projectId))} · ${e(v.label)}${v.id===f.currentVersionId?'':' · 历史只读'}</p>`);
  detail=detail.replace(`<section>${title('线性版本历史',f.versions.length+' 个版本')}`,`<details class="detail-provenance"><summary>来源与版本记录 · ${f.versions.length} 个版本</summary>${rows([['所属项目',pName(d,f.projectId)],['更新时间',time(v.at)],...(v.id!==f.currentVersionId?[['当前版本',fileVersion(d,f.id).label]]:[])])}`).replace('</ol></section>','</ol></details>');
 }

 }
 if(readDisplayMode()==='dynamic')return renderNightBusiness({page:'artifacts',d,q,selected:f,parts:{detail}});
 return staticViews.artifacts({d,q,pid,type,status,list,f,params,detail},staticUi);
}
function agents(d,q) {
 const cards=renderAgentCards(d,q,{editorial:readDisplayMode()==='dynamic'});return head('智能体','AGENTS / TASK HANDOFF')+(readDisplayMode()==='dynamic'?collapseNightAgentTools(cards):cards);
}

function activity(d,q) {
 const pid=q.get('project')||'',type=q.get('type')||'',actor=q.get('actor')||'',source=q.get('source')||'',start=q.get('start')||'',end=q.get('end')||'',keyword=(q.get('q')||'').toLowerCase();
 const events=auditEvents(d);
 const list=events.filter(x=>(!pid||x.projectId===pid)&&(!type||x.type===type)&&(!actor||x.actor===actor)&&(!source||x.source===source)&&(!start||dateKey(x.at)>=start)&&(!end||dateKey(x.at)<=end)&&`${x.title} ${x.detail} ${pName(d,x.projectId)} ${x.actor}`.toLowerCase().includes(keyword));
 const selected=list.find(x=>x.id===q.get('selected')||x.eventIds?.includes(q.get('selected')));
 if(selected&&selected.id!==q.get('selected')){q=new URLSearchParams(q);q.set('selected',selected.id);}
 if(readDisplayMode()==='dynamic')return renderNightBusiness({page:'activity',d,q,list,total:events.length,parts:{time,rows,filters:`<form class="filters" data-filter="activity">${search(q.get('q'))}${select('project','项目',projectOptions(d),pid)}${select('type','类型',[['','全部类型'],...['项目','任务','审批','文件','项目产物','资料','工作流','交接'].map(x=>[x,x])],type)}${select('actor','执行者',[['','全部执行者'],...[...new Set(events.map(x=>x.actor))].map(x=>[x,x])],actor)}${select('source','来源',d.isDemo?[['','全部来源'],['sample','固定示例'],['demo','本地演示操作']]:[['','全部来源'],['personal','个人工作区操作']],source)}<label class="filter-field"><span>开始日期</span><input type="date" name="start" value="${e(start)}"></label><label class="filter-field"><span>结束日期</span><input type="date" name="end" value="${e(end)}"></label></form>`}});
 const x=list.find(x=>x.id===q.get('selected'))||list[0],params=Object.fromEntries(q);delete params.selected;
 return staticViews.activity({d,q,pid,type,actor,source,start,end,list,x,params},staticUi);
}
function settings(d,q,mode,sharedCloud) {
 const section=q.get('section')||'appearance';const groups=[['appearance','外观显示'],['workspace','工作区'],['connections','工具连接'],['notifications','通知'],['data','数据与备份']];let body='';
 if(section==='appearance'&&readDisplayMode()==='dynamic')body=dynamicSettings.dynamicAppearance(d);
 else if(section==='appearance')body=title('外观显示')+displayModeSetting()+(readDisplayMode()==='dynamic'?chapterVideoSettingsMarkup():'')+`<div class="setting-row cursor-setting"><div class="cursor-copy"><label for="cursor-style"><strong>网页指针</strong></label><p id="cursor-description">低饱和彩色为默认，也可切换冷银 × 香槟金或系统指针。两款漩涡沿用同一套动效：移动有细颗粒拖尾，停下约 0.4 秒回到静止形态，点击播放 1.5 秒的展开和聚合。</p><p id="cursor-status" role="status">正在载入指针配色；准备完成前使用系统指针。</p></div><div class="cursor-controls"><select id="cursor-style" aria-describedby="cursor-description cursor-status"><option value="color" selected>低饱和彩色（默认）</option><option value="champagne">冷银 × 香槟金</option><option value="system">系统指针</option></select><button type="button" class="outline-button" id="cursor-reset">恢复系统指针</button></div></div>${renderThemeEditor()}<div class="setting-row"><div><strong>字体</strong><p>正文与数字使用 JetBrains Mono，章节英文主标题与三个智能体名称保留 Cosmic Solace。</p></div><span>沿用当前</span></div><label class="setting-row"><span><strong>显示密度</strong><small>即时保存到当前工作区</small></span><select id="density"><option value="standard" ${d.preferences.density==='standard'?'selected':''}>标准</option><option value="compact" ${d.preferences.density==='compact'?'selected':''}>紧凑</option></select></label><label class="setting-row"><span><strong>减少动态效果</strong><small>关闭动画与平滑滚动</small></span><input id="reduced-motion" type="checkbox" ${d.preferences.reducedMotion?'checked':''}></label><div class="setting-row"><div><strong>文件原色</strong><p>固定保留，不提供关闭开关。</p></div>${badge('始终开启',true)}</div>`;
 else if(section==='workspace'&&sharedCloud)body=title('工作区')+rows([['当前视图','共享云端'],['云端访问','打开业务站即可读写同一份云端记录']]);
 else if(section==='workspace')body=title('工作区')+rows([['数据来源',globalThis.document?.documentElement.dataset.projectSource==='local'?'这台 Mac 的本地记录':'云端记录']]);
 else if(section==='connections')body=title('工具连接')+CURRENT_AGENT_ROLES.map(({id:x,role,roleOnly})=>`<div class="setting-row"><div><strong class="latin">${x}</strong><p>${roleOnly?role+' · 由 HERMES / CODEX 监督，不提供连接或自动调度':'任务登记与最近提交记录'}</p></div>${a('agents','查看详情',{agent:x})}</div>`).join('')+'<p class="notice">最近提交记录不代表当前在线或持续连接。请在详情核对来源时间、接收时间、过期提示与证据；浏览器自报未经核验，来源签名也不等于已独立核验 Agent 身份。持续自动执行尚未配置。</p>';
 else if(section==='notifications')body=title('通知')+'<p>系统通知、邮件与跨应用提醒尚未实现。本轮仅使用页面内操作反馈，不请求系统通知权限。</p>';
 else if(section==='data'&&!d.isDemo)body=title('数据与备份')+`<div class="setting-row"><div><strong>下载备份</strong><p>完整保存项目、智能体任务登记、自报事件与交接、任务、产物所有版本、资料文件、审批意见、活动记录、引用和偏好。文件字节包含在备份中。</p></div><button class="outline-button" data-action="export">下载备份</button></div><div class="setting-row"><div><strong>从备份恢复</strong><p>先校验并预览；下载当前备份且明确确认后，整体替换本人云端记录。不合并、不修改演示或旧版存储。</p></div><button class="outline-button" data-action="import-backup">导入备份</button></div><p class="notice">${e(FILE_LIMIT_NOTE)} 已使用 ${e(fileUsage(d))}。</p><p class="notice">v0.5.2 候选的任务登记需使用支持此结构的版本恢复；v0.5.1 不识别新增字段。旧版备份可在候选校验后恢复，恢复会整体替换记录。页面中的未保存草稿不在备份内。</p><p class="notice">${sharedCloud?'云端操作会保存到共享工作区。请保留导出的备份文件；查看其他会话的最新改动时可刷新页面。':'当前站点的记录和附件可免登录查看；修改和恢复仍受现有权限限制。清除浏览器缓存不会删除已保存的记录，请保留导出文件。自动备份尚未实现，请手动下载备份；查看最新提交请点击刷新。本机旧记录不会自动导入，此处只支持本站完整备份。'}</p>`;
 else body=empty('未知设置分组');
 return head('设置','SETTINGS')+`<div class="split-view settings-split"><nav class="panel settings-nav" aria-label="设置分组">${groups.map(([id,label])=>`<a class="${id===section?'selected':''}" href="${url('settings',{section:id})}">${label}</a>`).join('')}</nav><section class="panel page-panel">${body}</section></div>`;
}
export function renderPage(d,path,q,mode='normal',{sharedCloud=false}={}) {
 if(['library','workflows'].includes(path[0]))return renderWorkspacePage(d,path,q,{e,url,a,empty,badge,select,search,head,title,time,rows,tabs,preview});
 if(path[0]==='projects')return projects(d,q,path[1]);
 if(path[0]==='approvals')return approvals(d,q);
 if(path[0]==='artifacts')return artifacts(d,q);
 if(path[0]==='agents')return agents(d,q);
 if(path[0]==='activity')return activity(d,q);
 if(path[0]==='settings')return settings(d,q,mode,sharedCloud);
 return head('页面不存在','NOT FOUND')+a('overview','返回总览');
}
