import {libraryPage} from './library-index.js';
import {TEMPLATES,materialVersion,runForProject} from './workspace-model.js';
import {projectState} from './workflow-model.js';

const typeNames={text:'文字资料',image:'图片素材',pdf:'PDF 文档',restricted:'受限附件',documents:'文档与附件'};
const typeOptions=[['','全部类型'],...Object.entries(typeNames)];

// Presentation only: the existing actions, filters and version bindings remain authoritative.
export function renderNightWorkspacePage(d,path,q,ui){
 if(path[0]==='library')return renderLibrary(d,q,ui);
 if(path[0]==='workflows')return renderWorkflow(d,q,ui);
 return '';
}

function libraryActions(d){
 return `<details class="night-library-actions"><summary class="night-library-action-toggle" aria-label="资料操作" title="资料操作"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 16V3m-5 5 5-5 5 5M4 14v6h16v-6"/></svg></summary><div class="button-row night-library-action-list"><button type="button" class="outline-button" data-action="new-source">添加文字资料</button>${!d.isDemo?'<button type="button" class="outline-button" data-action="file-source">选择本地文件</button><button type="button" class="outline-button" data-action="reclaim-uploads">回收超过一天未活动的上传</button>':''}</div></details>`;
}

function renderLibraryAtlas(d,params,counts,ui){
 const {e,url,a}=ui,materials=d.workspace.materials;
 const text=materials.find(m=>m.type==='text'),image=materials.find(m=>m.type==='image'),document=materials.find(m=>['pdf','restricted'].includes(m.type));
 const textVersion=text&&materialVersion(d,text.id),imageVersion=image&&materialVersion(d,image.id),documentVersion=document&&materialVersion(d,document.id);
 const link=type=>e(url('library',{...params,view:'files',type,page:1}));
 const record=(material,version,empty)=>material?`<span class="library-atlas-record"><strong>${e(material.name)}</strong><small>${e(version?.label||'版本缺失')} · ${e(material.source)}</small></span>`:`<span class="library-atlas-empty">${empty}</span>`;
 const artwork=name=>`<span class="library-atlas-artwork" data-library-artwork="${name}" aria-hidden="true"><span class="library-atlas-artwork-crop"><img src="./assets/night-sketches/${name}.jpeg" alt="" width="707" height="1536" loading="lazy" decoding="async"></span></span>`;
 return `<section class="night-workspace night-library night-library-home library-catalog-page library-atlas-home" aria-label="资料分类">
  <div class="library-atlas-tools"><p>${counts.all} 份${d.isDemo?' · 本地示例资料':'资料'}</p><div>${a('library','全部资料 / 搜索',{...params,view:'files',type:'',page:1},'text-link library-atlas-search')}${libraryActions(d)}</div></div>
  ${counts.all?'':'<p class="library-atlas-empty" role="status">暂无符合条件的资料，可通过资料操作添加。</p>'}
  <nav class="library-atlas" aria-label="按资料类型浏览">
   <a class="library-atlas-entry library-atlas-text" href="${link('text')}"><span class="library-atlas-index">01</span><span class="library-atlas-title"><strong>文字资料</strong><small>文字与来源版本</small></span><span class="library-atlas-count"><strong>${counts.text}</strong><small>份</small></span>${artwork('door')}${record(text,textVersion,'暂无文字资料')}</a>
   <a class="library-atlas-entry library-atlas-image" href="${link('image')}"><span class="library-atlas-index">02</span><span class="library-atlas-title"><strong>图片素材</strong><small>图像与项目引用</small></span><span class="library-atlas-count"><strong>${counts.image}</strong><small>份</small></span>${artwork('butterfly')}${record(image,imageVersion,'暂无图片素材')}</a>
   <a class="library-atlas-entry library-atlas-documents${counts.documents?'':' is-empty'}" href="${link('documents')}"><span class="library-atlas-index">03</span><span class="library-atlas-title"><strong>文档与附件</strong><small>PDF 与受限附件</small></span><span class="library-atlas-count"><strong>${counts.documents}</strong><small>份</small></span>${artwork('vortex')}${record(document,documentVersion,'暂无文档与附件')}</a>
  </nav>
 </section>`;
}

function renderLibrary(d,q,ui){
 const {e,url,a,select}=ui;
 const type=q.get('type')||'',project=q.get('project')||'',keyword=q.get('q')||'';
 const paging=libraryPage(d,q),params={view:'files',type,project,q:keyword,page:paging.page};
 const categories=q.get('view')==='categories'||!['type','project','q','page','selected'].some(key=>q.get(key))&&q.get('view')!=='files';
 const categoryParams={view:'categories',project,q:keyword};
 const requested=q.get('selected'),material=requested&&paging.selected?.id===requested?paging.selected:null;
 if(material)return renderMaterial(d,material,q,params,categoryParams,paging,ui);
 const materials=d.workspace.materials;
 const counts={all:materials.length,text:materials.filter(m=>m.type==='text').length,image:materials.filter(m=>m.type==='image').length,documents:materials.filter(m=>['pdf','restricted'].includes(m.type)).length};
 if(categories)return renderLibraryAtlas(d,params,counts,ui);
 const groups=[['','全部资料',counts.all],['text','文字资料',counts.text],['image','图片素材',counts.image],['documents','文档与附件',counts.documents]];
 const heading=categories?'资料目录':typeNames[type]||'全部资料';
 const rows=paging.items.map((m,index)=>{
  const refs=paging.index.references.get(m.id)||[],version=paging.index.versions.get(m.id)?.get(m.currentVersionId);
  return `<li><a class="night-file-row library-directory-row" href="${e(url('library',{...params,selected:m.id}))}"><span class="library-row-number" aria-hidden="true">${String((paging.page-1)*50+index+1).padStart(2,'0')}</span><span class="night-file-copy"><strong>${e(m.name)}</strong><span>${e(m.source)}</span><small>${e(refs.map(r=>paging.index.projectNames.get(r.projectId)||'未找到项目').join(' / ')||'尚未关联项目')}</small></span><span class="night-file-meta"><span>${e(typeNames[m.type]||m.type)}</span><span>${e(version?.label||'版本缺失')}</span></span></a></li>`;
 }).join('');
 return `<section class="night-workspace night-library ${categories?'night-library-home':'night-library-list'} library-catalog-page" aria-label="资料目录">
  <div class="night-library-top library-directory-heading"><div><p class="night-eyebrow">SOURCES / VERSIONS / REFERENCES</p><h3>${e(heading)}</h3></div>${libraryActions(d)}</div>
  <form class="night-library-filters library-search-bar" data-filter="library" role="search" aria-label="查找资料">
   <input type="hidden" name="view" value="files"><input type="hidden" name="type" value="${e(type)}">
   <label class="library-search-field"><span>搜索资料</span><input type="search" name="q" value="${e(keyword)}" placeholder="名称、来源或关键词" aria-label="搜索资料" autocomplete="off"></label>
   ${select('project','关联项目',[['','全部项目'],...d.projects.map(p=>[p.id,p.name])],project)}
   <button type="submit" class="outline-button library-search-submit">搜索</button>
  </form>
  <div class="library-directory-layout">
   <nav class="library-directory-index" aria-label="按资料类型浏览">${groups.map(([key,label,count],index)=>`<a href="${e(url('library',{...params,type:key,page:1}))}" ${type===key||(key==='documents'&&['pdf','restricted'].includes(type))?'aria-current="page"':''}><span class="library-index-number" aria-hidden="true">${String(index+1).padStart(2,'0')}</span><span>${label}</span><span class="library-index-count">${count}</span></a>`).join('')}</nav>
   <div class="library-directory-results">
    ${requested?'<p class="notice" role="status">这份资料不在当前结果中，请从列表重新选择。</p>':''}
    <div class="night-list-caption"><span role="status" aria-live="polite">${paging.total} 份${d.isDemo?' · 本地示例资料':''}</span><span>名称与来源 / 类型与版本</span></div>
    <ul class="night-file-list">${rows||'<li class="night-empty">暂无符合条件的资料，可调整类型、项目或关键词。</li>'}</ul>
    ${paging.pages>1?`<nav class="night-pagination" aria-label="资料分页">${paging.page>1?a('library','← 上一页',{...params,page:paging.page-1},'text-link'):'<span></span>'}<span>第 ${paging.page} / ${paging.pages} 页</span>${paging.page<paging.pages?a('library','下一页 →',{...params,page:paging.page+1},'text-link'):'<span></span>'}</nav>`:`<p class="library-directory-complete">已显示全部 ${paging.total} 份资料</p>`}
   </div>
  </div>
  <p class="night-library-output-link">${a('artifacts','查看项目产物',{},'text-link')}</p>
 </section>`;
}

function renderMaterial(d,m,q,params,categoryParams,paging,ui){
 const {e,url,a,badge,rows,preview}=ui;
 const requested=q.get('version'),v=materialVersion(d,m.id,requested)||materialVersion(d,m.id);
 const refs=paging.index.references.get(m.id)||[],active=d.projects.some(p=>p.lifecycle==='active');
 return `<div class="night-workspace night-library night-material-view"><nav class="night-material-breadcrumb" aria-label="资料位置">${a('library','← 返回资料列表',params,'text-link')}${a('library','资料分类',categoryParams,'text-link')}</nav><article class="night-material"><header class="night-material-heading"><p class="night-eyebrow">${e(typeNames[m.type])} / ${e(v.label)}</p><h3>${e(m.name)}</h3>${badge(d.isDemo?'本地示例':'个人资料',true)}</header>${requested&&!materialVersion(d,m.id,requested)?'<p class="notice" role="status">请求的来源版本不存在，当前显示最新版本。</p>':''}${rows([['来源',m.source],['正在查看',v.label+(v.id===m.currentVersionId?' · 最新来源版本':' · 历史来源版本')],['被引用',refs.length+' 个项目']])}<div class="night-material-preview">${preview({files:[m]},m,v.id,'library')}</div><details class="night-disclosure night-source-links"><summary>关联项目 <span>${refs.length}</span></summary><div class="night-disclosure-body">${refs.map(r=>`<div class="night-binding"><div><strong>${e(paging.index.projectNames.get(r.projectId)||'未找到项目')}</strong><small>${e(materialVersion(d,m.id,r.versionId)?.label)}${r.versionId!==m.currentVersionId?' · 保留既有引用':''}</small></div>${a('projects/'+r.projectId,'查看项目',{tab:'materials'},'text-link')}</div>`).join('')||'<p class="subtle">尚未关联项目。</p>'}</div></details><div class="button-row night-source-actions"><button type="button" class="outline-button" data-action="link-material" data-material="${e(m.id)}" data-version="${e(v.id)}" ${active?'':'disabled'}>引用 ${e(v.label)} 到项目</button>${!active?'<button type="button" class="outline-button" data-action="new-project">创建项目</button>':''}</div>${!active?'<p class="subtle">先创建进行中的项目，再引用资料版本。</p>':''}<details class="night-disclosure night-versions"><summary>来源版本 <span>${m.versions.length}</span></summary><div class="night-disclosure-body"><ol class="history-list">${[...m.versions].reverse().map(vv=>`<li><a ${vv.id===v.id?'aria-current="true"':''} href="${e(url('library',{...params,selected:m.id,version:vv.id}))}">${e(vv.label)}${vv.id===m.currentVersionId?' · 最新':''}</a><p>${e(vv.summary)}</p></li>`).join('')}</ol><div class="button-row">${!d.isDemo?`<button type="button" class="outline-button" data-action="file-source" data-material="${e(m.id)}">选择文件创建来源新版</button>`:''}${m.type==='text'?`<button type="button" class="outline-button" data-action="source-version" data-material="${e(m.id)}">${d.isDemo?'创建来源新版本（演示）':'创建来源新版本'}</button>`:''}</div></div></details></article></div>`;
}

function workflowSettings(d,q,project,run,ui){
 const {e,url,a,select}=ui,pid=project?.id||'',templates=q.get('view')==='templates',step=q.get('step')||run?.current.id||'inputs';
 const template=TEMPLATES.find(t=>t.id===q.get('template'))||run?.template||TEMPLATES[0];
 return `<details class="night-workflow-settings night-disclosure" ${templates?'open':''}><summary>项目、模板与运行说明 <span aria-hidden="true">＋</span></summary><div class="night-disclosure-body"><form class="filters night-project-selector" data-filter="workflows"><input type="hidden" name="view" value="${templates?'templates':'runs'}"><input type="hidden" name="step" value="${e(step)}">${select('project','项目',d.projects.map(p=>[p.id,p.name]),pid)}</form><div class="night-workflow-context"><p>${e(run?.template.name||'尚未选择项目')}</p><p>${d.isDemo?'本地示例。':'依据已保存的材料与审批记录。'}节点由人工确认推进，尚未启用自动执行。</p>${a('projects/'+pid,'查看项目',{},'text-link')}</div><details class="night-template-settings" ${templates?'open':''}><summary>选择流程模板</summary><div class="night-template-content"><nav class="night-template-options" aria-label="流程模板">${TEMPLATES.map(t=>`<a href="${e(url('workflows',{view:'templates',template:t.id,project:pid,step}))}" ${t.id===template.id?'aria-current="true"':''}>${e(t.name)}</a>`).join('')}</nav><div><h4>${e(template.name)}</h4><p>${e(template.description)}</p><form id="template-form"><input type="hidden" name="template" value="${e(template.id)}"><label>应用到项目<select name="project" required>${d.projects.filter(p=>p.lifecycle==='active').map(p=>`<option value="${e(p.id)}" ${p.id===pid?'selected':''}>${e(p.name)}</option>`).join('')}</select></label><p class="subtle">仅保存模板选择，保留已有文件与记录。</p><p class="form-error" role="alert"></p><button type="submit" class="outline-button" ${d.projects.some(p=>p.lifecycle==='active')?'':'disabled'}>${d.isDemo?'保存模板选择（演示）':'保存模板选择'}</button></form></div></div></details></div></details>`;
}

// Each expanded stop shows existing project evidence, rather than empty travel.
function workflowStageEvidence(d,run,step){
 const names=items=>items.slice(0,2).join(' · ')+(items.length>2?` 等 ${items.length} 项`:'');
 if(step.id==='inputs')return names(run.references.map(ref=>{const material=d.workspace.materials.find(m=>m.id===ref.materialId);const version=materialVersion(d,ref.materialId,ref.versionId);return `${material?.name||'来源材料'} ${version?.label||''}`;}))||'尚未引用输入材料';
 if(step.id==='handoff')return run.currentHandoff?`${run.currentHandoff.recipient} · 已保存当前版本快照`:run.reason;
 const kind=step.id==='content'||step.id==='content-review'?'内容审核':'初稿定版';
 const reviews=run.reviews.filter(review=>review.kind===kind);
 return names(reviews.map(review=>{const file=d.files.find(f=>f.id===review.fileId);const version=file?.versions.find(v=>v.id===review.versionId);return `${file?.name||'项目产物'} ${version?.label||''}`;}))||'尚无对应材料与审批';
}

function renderWorkflow(d,q,ui){
 const {e,url,a,badge,rows,time}=ui;
 const project=q.get('project')?d.projects.find(p=>p.id===q.get('project')):d.projects[0],pid=project?.id||'',run=runForProject(d,pid);
 if(!run){const message=q.get('project')?'未找到指定项目，请重新选择项目。':'暂无项目运行。';return `<div class="night-workspace night-workflows"><p class="night-empty">${message}</p>${a('projects','进入项目',{},'text-link')}</div><template data-workflow-drawer><section class="night-workspace night-workflow-detail" data-workflow-title="工作流节点"><p class="notice" role="status">${message}</p>${a('projects','查看项目',{},'text-link')}</section></template>`;}
 const node=run.steps.find(s=>s.id===q.get('step'))||run.current;
 const selected=run.steps.some(s=>s.id===q.get('step')),missingStep=Boolean(q.get('step')&&!selected);
 const openerId=step=>'workflow-node-'+pid+'-'+step;
 const approvals=list=>list.map(r=>{const f=d.files.find(f=>f.id===r.fileId),v=f?.versions.find(v=>v.id===r.versionId);return `<div class="night-binding"><div><strong>${e(f?.name)}</strong><small>${e(v?.label)} · ${e(r.kind)} · ${e(({pending:'待处理',confirmed:'已确认',returned:'已退回',superseded:'已更新版本'})[r.status])}</small></div>${a('approvals','查看并审批',{project:pid,selected:r.id,status:r.status==='pending'?'pending':'done'},'text-link')}</div>`;}).join('')||`<p class="subtle">尚无对应材料与审批。</p>${a('projects/'+pid,'查看文件与版本',{tab:'files'},'text-link')}`;
 let body='';
 if(node.id==='inputs')body=`<ul class="input-reference-list">${run.references.map(r=>{const m=d.workspace.materials.find(m=>m.id===r.materialId),v=materialVersion(d,r.materialId,r.versionId);return `<li><a href="${e(url('library',{selected:r.materialId,version:r.versionId}))}"><strong>${e(m?.name||'未找到材料')}</strong><small>${e(v?.label||'版本缺失')} · ${e(m?.source)}</small></a>${m?.currentVersionId!==r.versionId?badge('有更新版本',true):''}</li>`;}).join('')||'<li>还没有输入材料引用。</li>'}</ul>${a('library','打开资料库',{},'text-link')}`;
 else if(node.id==='content-review'||node.id==='draft-review')body=approvals(node.reviews);
 else if(node.id==='content'||node.id==='draft'){
  const bindings=run.reviews.filter(r=>r.kind===(node.id==='content'?'内容审核':'初稿定版'));
  body=bindings.length?bindings.map(r=>{const f=d.files.find(f=>f.id===r.fileId);return `<div class="night-binding"><div><strong>${e(f.name)}</strong><small>${e(f.versions.find(v=>v.id===r.versionId).label)} · ${d.isDemo?'已保存的本地示例':'已保存的个人产物'}</small></div>${a('artifacts','查看产物',{selected:f.id,version:r.versionId},'text-link')}</div>`;}).join(''):`<p class="subtle">尚未准备对应产物。</p>${a('artifacts','查看项目产物',{project:pid},'text-link')}`;
 }else body=`<p>${e(run.reason)}</p><button type="button" class="outline-button" data-action="handoff" data-project="${e(pid)}" ${run.canHandoff?'':'disabled'}>${d.isDemo?'记录人工交接（演示）':'记录人工交接'}</button><p class="preview-note">保存当前版本快照，交接由本人发起。</p>`;
 if(run.outdated)body='<p class="notice">来源有新版：项目仍绑定原版本。请从资料库更新引用，再重新送审。</p>'+body;
 const history=run.handoffs.map(h=>`<li><strong>${e(h.recipient)} · ${run.currentHandoff?.id===h.id?'当前版本快照':'历史版本快照'}</strong><small>${e(time(h.at))} · 本人记录 · 未发送</small><p>${e(h.note)}</p><details class="receipt-detail"><summary>查看绑定版本</summary><ul>${h.outputs.map(o=>`<li>${a('artifacts',d.files.find(f=>f.id===o.fileId)?.name||o.fileId,{selected:o.fileId,version:o.versionId},'text-link')} · ${e(d.files.find(f=>f.id===o.fileId)?.versions.find(v=>v.id===o.versionId)?.label)}</li>`).join('')}${h.inputs.map(r=>`<li>${a('library',d.workspace.materials.find(m=>m.id===r.materialId)?.name||r.materialId,{selected:r.materialId,version:r.versionId},'text-link')} · ${e(materialVersion(d,r.materialId,r.versionId)?.label)}</li>`).join('')}</ul></details></li>`).join('');
 const detail=missingStep?'<p class="notice" role="status">未找到指定节点，请关闭后从六个节点中重新选择。</p>':`<p class="night-eyebrow">${e(project.name)} · ${String(run.steps.indexOf(node)+1).padStart(2,'0')} / 06</p><div class="night-node-heading"><h3>${e(node.name)}</h3>${badge(node.state,true)}</div>${rows([['负责方式',node.actor],['执行状态',d.isDemo?'本地演示 · 人工确认':'手动工作流 · 人工确认']])}<p class="night-node-description">${e(node.description)}</p>${body}<div class="button-row">${a('projects/'+pid,'项目详情',{},'text-link')}</div>`;
 const viewportId='workflow-progress-all';
 const projectLinks=d.projects.map((p,i)=>`<a id="workflow-project-${e(p.id)}" data-workflow-project="${e(p.id)}" href="${e(url('workflows',{project:p.id}))}" ${p.id===pid?'aria-current="true"':''}><span class="reference-workflow-project-number" aria-hidden="true">${String(i+1).padStart(2,'0')}</span><span class="reference-workflow-project-copy"><strong>${e(p.name)}</strong><small>${e(projectState(d,p))}</small></span></a>`).join('');
 const runs=d.projects.map(p=>({project:p,run:runForProject(d,p.id)})).filter(item=>item.run);
 const labels=runs.map(({project:p})=>`<div class="reference-workflow-row-label" data-workflow-project-id="${e(p.id)}" data-workflow-selected="${p.id===pid}"><strong>${e(p.name)}</strong><small>${e(projectState(d,p))}</small></div>`).join('');
 const nodes=runs.map(({project:p,run:r},i)=>`<div class="reference-workflow-stop workflow-project-stop" data-reference-workflow-stop="${i}" style="--project-stagger:${[10,106,40,86][i%4]}px;--project-width:${[.92,.76,1,.84][i%4]}"><article class="workflow-project-card" data-expanded="false" data-workflow-project-id="${e(p.id)}"><header><span class="workflow-project-number">${String(i+1).padStart(2,'0')}</span><h4>${e(p.name)}</h4></header><a class="workflow-current-state" data-workflow-project-id="${e(p.id)}" href="${e(url('workflows',{project:p.id,step:r.current.id}))}" aria-haspopup="dialog"><span>${String(r.steps.indexOf(r.current)+1).padStart(2,'0')} · ${e(r.current.name)}</span><strong>${e(r.current.state)}</strong></a><button type="button" data-workflow-expand aria-expanded="false" aria-controls="workflow-steps-${e(p.id)}">展开 6 个步骤</button><ol class="workflow-project-steps" id="workflow-steps-${e(p.id)}" inert>${r.steps.map((step,j)=>`<li class="${step.id===r.current.id?'is-current':''}"><a id="workflow-node-${e(p.id)}-${e(step.id)}" data-workflow-step="${e(step.id)}" data-workflow-project-id="${e(p.id)}" data-workflow-selected="${p.id===pid}" href="${e(url('workflows',{project:p.id,step:step.id}))}" aria-label="${e(p.name+' · '+step.name+' · '+step.state)}" aria-haspopup="dialog" ${step.id===r.current.id?'aria-current="step"':''}><span>${String(j+1).padStart(2,'0')}</span><b>${e(step.name)}</b><small>${e(step.state)}</small></a></li>`).join('')}</ol></article></div>`).join('');

 return `<section class="reference-workflow-intro" aria-label="项目与工作流"><aside class="reference-workflow-projects"><div class="reference-workflow-project-heading"><h3>项目</h3><span>${String(d.projects.length).padStart(2,'0')}</span></div><nav class="reference-workflow-project-list" aria-label="选择工作流项目">${projectLinks}</nav></aside><div class="reference-workflow-intro-summary"><p class="night-eyebrow">${e(project.category)} / 当前项目</p><h3>${e(project.name)}</h3><p>${e(project.description)}</p><dl><div><dt>当前节点</dt><dd>${e(run.current.name)} · ${e(run.current.state)}</dd></div><div><dt>下一步</dt><dd>${e(project.next||run.reason)}</dd></div><div><dt>验收要求</dt><dd>${e(project.acceptance||'待补充验收标准')}</dd></div></dl></div></section>
 <div class="night-workspace night-workflows" data-reference-workflow data-workflow-layout="projects" data-workflow-mobile-view="all"><div class="reference-workflow-mobile-switch" role="group" aria-label="工作流显示范围"><button type="button" data-workflow-mobile-view-choice="all" aria-pressed="true">全部项目</button><button type="button" data-workflow-mobile-view-choice="project" aria-pressed="false">当前项目</button></div><div class="reference-workflow-sticky">
  <aside class="reference-workflow-row-labels" aria-label="项目状态行"><div class="reference-workflow-column-heading">项目</div>${labels}</aside>
  <div class="reference-workflow-process"><div class="reference-workflow-mobile-heading"><span>当前项目</span><h3>${e(project.name)}</h3><p>${e(run.current.name)} · ${e(run.current.state)}</p></div><div class="reference-workflow-viewport" id="${e(viewportId)}" tabindex="0" role="region" aria-label="项目工作流节点"><div class="reference-workflow-track" aria-label="项目状态">${nodes}</div></div><div class="reference-workflow-reading-rule" aria-hidden="true"><span></span></div></div>
 </div><template data-workflow-drawer><section class="night-workspace night-workflow-detail" data-workflow-opener="${e(openerId(node.id))}" data-workflow-title="${missingStep?'未找到节点':'节点详情 · '+e(node.name)}">${detail}${workflowSettings(d,q,project,run,ui)}<details class="night-disclosure night-handoff-history" ${node.id==='handoff'?'open':''}><summary>交接记录 <span>${run.handoffs.length}</span></summary><div class="night-disclosure-body">${history?`<ol class="history-list">${history}</ol>`:'<p class="subtle">暂无交接记录。完成两类人工审批后，可在交接节点保存记录。</p>'}${a('activity','查看项目活动',{project:pid},'text-link')}</div></details></section></template></div>`;
}
