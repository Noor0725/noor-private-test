import {projectPhase,phaseLabel,projectRounds,roundName} from './project-rounds.js';
import {projectHandoffLink} from './project-handoff.js';
import {workflowBackground,focalStyle} from './workflow-backgrounds.js';
import {renderWorkflowCase} from './workflow-case-content.js';
import {renderLibraryLoop} from './library-loop-view.js';
import {libraryPage} from './library-index.js';
import {materialVersion} from './workspace-model.js';

const typeNames={text:'文字资料',image:'图片素材',pdf:'PDF 文档',restricted:'受限附件',documents:'文档与附件'};

// Presentation only: the existing actions, filters and version bindings remain authoritative.
export function renderNightWorkspacePage(d,path,q,ui){
 if(path[0]==='library')return renderLibrary(d,q,ui);
 if(path[0]==='workflows')return renderWorkflow(d,q,ui);
 return '';
}

function libraryActions(d){
 return `<details class="night-library-actions"><summary class="night-library-action-toggle" aria-label="资料操作" title="资料操作"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 16V3m-5 5 5-5 5 5M4 14v6h16v-6"/></svg></summary><div class="button-row night-library-action-list">${d.isDemo?'<button type="button" class="outline-button" data-action="library-open-local">打开本机资料库</button>':'<button type="button" class="outline-button" data-action="new-source">添加文字资料</button><button type="button" class="outline-button" data-action="file-source">选择本地文件</button><button type="button" class="outline-button" data-action="reclaim-uploads">回收超过一天未活动的上传</button>'}</div></details>`;
}

function renderLibraryAtlas(d,params,counts,ui){
 const {e,url,a}=ui;
 const link=type=>e(url('library',{...params,view:'files',type,page:1}));
 const artwork=name=>`<span class="library-atlas-artwork" data-library-artwork="${name}" aria-hidden="true"><span class="library-atlas-artwork-crop"><img src="./assets/night-sketches/${name}.jpeg" alt="" width="707" height="1536" loading="lazy" decoding="async"></span></span>`;
 return `<section class="night-workspace night-library night-library-home library-catalog-page library-atlas-home" aria-label="资料分类">
  <div class="library-atlas-tools"><div>${a('library','全部资料 / 搜索',{...params,view:'files',type:'',page:1},'text-link library-atlas-search')}${libraryActions(d)}</div></div>
  <nav class="library-atlas" aria-label="按资料类型浏览">
   <a class="library-atlas-entry library-atlas-text" href="${link('text')}"><span class="library-atlas-index">01</span><span class="library-atlas-title"><strong>文字资料</strong><small>文字与来源版本</small></span><span class="library-atlas-count"><strong>${counts.text}</strong><small>份</small></span>${artwork('door')}</a>
   <a class="library-atlas-entry library-atlas-image" href="${link('image')}"><span class="library-atlas-index">02</span><span class="library-atlas-title"><strong>图片素材</strong><small>图像与项目引用</small></span><span class="library-atlas-count"><strong>${counts.image}</strong><small>份</small></span>${artwork('butterfly')}</a>
   <a class="library-atlas-entry library-atlas-documents${counts.documents?'':' is-empty'}" href="${link('documents')}"><span class="library-atlas-index">03</span><span class="library-atlas-title"><strong>文档与附件</strong><small>PDF 与受限附件</small></span><span class="library-atlas-count"><strong>${counts.documents}</strong><small>份</small></span>${artwork('vortex')}</a>
  </nav>
 </section>`;
}

function renderLibrary(d,q,ui){
 const {e,url,a,select}=ui;
 const type=q.get('type')||'',project=q.get('project')||'',keyword=q.get('q')||'';
 const paging=libraryPage(d,q),params=Object.fromEntries(Object.entries({view:'files',type,project,q:keyword,page:paging.page}).filter(([,value])=>String(value).trim()));
 const categories=q.get('view')==='categories'||!['type','project','q','page','selected'].some(key=>q.get(key))&&q.get('view')!=='files';
 const categoryParams={view:'categories',project,q:keyword};
 const requested=q.get('selected'),material=requested&&paging.selected?.id===requested?paging.selected:null;
 if(material)return renderMaterial(d,material,q,params,categoryParams,paging,ui);
 const materials=d.workspace.materials;
 const counts={all:materials.length,text:materials.filter(m=>m.type==='text').length,image:materials.filter(m=>m.type==='image').length,documents:materials.filter(m=>['pdf','restricted'].includes(m.type)).length};
 if(categories)return renderLibraryAtlas(d,params,counts,ui);
 return renderLibraryLoop(d,q,paging,ui);
}

function renderMaterial(d,m,q,params,categoryParams,paging,ui){
 const {e,url,a,badge,rows,preview}=ui;
 const requested=q.get('version'),v=materialVersion(d,m.id,requested)||materialVersion(d,m.id);
 const refs=paging.index.references.get(m.id)||[],active=d.projects.some(p=>p.lifecycle==='active');
 return `<div class="night-workspace night-library night-material-view"><nav class="night-material-breadcrumb" aria-label="资料位置">${a('library','← 返回资料列表',params,'text-link')}${a('library','资料分类',categoryParams,'text-link')}</nav><article class="night-material"><header class="night-material-heading"><p class="night-eyebrow">${e(typeNames[m.type])} / ${e(v.label)}</p><h3>${e(m.name)}</h3>${badge(d.isDemo?'本地示例':'个人资料',true)}</header>${refs.map(ref=>projectHandoffLink(d,ref.projectId,{label:refs.length>1?((d.projects.find(p=>p.id===ref.projectId)?.name||'项目')+' · 文字交接'):'文字交接'})).join(' ')}${requested&&!materialVersion(d,m.id,requested)?'<p class="notice" role="status">请求的来源版本不存在，当前显示最新版本。</p>':''}${rows([['来源',m.source],['正在查看',v.label+(v.id===m.currentVersionId?' · 最新来源版本':' · 历史来源版本')],['被引用',refs.length+' 个项目']])}<div class="night-material-preview">${preview(d,m,v.id,'library')}</div><details class="night-disclosure night-source-links"><summary>关联项目 <span>${refs.length}</span></summary><div class="night-disclosure-body">${refs.map(r=>`<div class="night-binding"><div><strong>${e(paging.index.projectNames.get(r.projectId)||'未找到项目')}</strong><small>${e(materialVersion(d,m.id,r.versionId)?.label)}${r.versionId!==m.currentVersionId?' · 保留既有引用':''}</small></div>${a('projects/'+r.projectId,'查看项目',{tab:'materials'},'text-link')}</div>`).join('')||'<p class="subtle">尚未关联项目。</p>'}</div></details><div class="button-row night-source-actions"><button type="button" class="outline-button" data-action="link-material" data-material="${e(m.id)}" data-version="${e(v.id)}" ${active?'':'disabled'}>引用 ${e(v.label)} 到项目</button></div>${!active?'<p class="subtle">暂无进行中的项目，项目同步后可引用资料版本。</p>':''}<details class="night-disclosure night-versions"><summary>来源版本 <span>${m.versions.length}</span></summary><div class="night-disclosure-body"><ol class="history-list">${[...m.versions].reverse().map(vv=>`<li><a ${vv.id===v.id?'aria-current="true"':''} href="${e(url('library',{...params,selected:m.id,version:vv.id}))}">${e(vv.label)}${vv.id===m.currentVersionId?' · 最新':''}</a><p>${e(vv.summary)}</p></li>`).join('')}</ol><div class="button-row">${!d.isDemo?`<button type="button" class="outline-button" data-action="file-source" data-material="${e(m.id)}">选择文件创建来源新版</button>`:''}${m.type==='text'?`<button type="button" class="outline-button" data-action="source-version" data-material="${e(m.id)}">${d.isDemo?'创建来源新版本（演示）':'创建来源新版本'}</button>`:''}</div></div></details></article></div>`;
}

function renderWorkflow(d,q,ui){
 const {e,url,a}=ui;
 if(!d.projects.length)return `<div class="night-workspace night-workflows"><p class="night-empty">暂无项目运行。</p>${a('projects','进入项目',{},'text-link')}</div>`;
 const requested=q.get('project');
 const project=requested?d.projects.find(p=>p.id===requested):d.projects[0];
 const cards=d.projects.map((p,index)=>{
  const phase=projectPhase(d,p), record=projectRounds(d,p.id);
  const progress=phase==='delivered'?1:phase==='review'?2/3:1/3, background=workflowBackground(p,index);
  const href=e(url('workflows',{project:p.id,step:'rounds'}));
  return `<article class="workflow-journey-card" style="--workflow-progress:${progress}" data-workflow-card="${e(p.id)}" data-workflow-bg-src="${e(background.src)}" data-workflow-bg-focal="${e(focalStyle(background.focalPoint))}"${background.fallback?` data-workflow-bg-fallback="${e(background.fallback)}"`:''} data-workflow-current="${p.id===project?.id}" aria-label="${e(p.name)} · 工作流">
    <div class="workflow-journey-card-surface"><header class="workflow-order-heading"><div class="workflow-order-copy"><h3><a class="workflow-order-link" href="${href}" aria-controls="workflow-case-dialog" aria-haspopup="dialog">${e(p.name)}</a></h3>${p.deadline?`<p>${e(p.deadline)}</p>`:''}</div></header>
    <div class="workflow-order-status"><h4>${phaseLabel[phase]}</h4>${record?`<p>${roundName(record.finalRound||record.rounds.length)}</p>`:''}<a id="workflow-rounds-${e(p.id)}" class="workflow-current-link" data-workflow-step="rounds" data-workflow-project-id="${e(p.id)}" href="${href}" aria-controls="workflow-case-dialog" aria-haspopup="dialog">查看轮次 ↗</a></div>
    <div class="workflow-progress"><div class="workflow-progress-track" aria-hidden="true"><span></span></div><ol class="workflow-card-steps" aria-label="工作流进度">${Object.entries(phaseLabel).map(([key,label])=>`<li${key===phase?' class="is-current" aria-current="step"':''}><strong>${label}</strong></li>`).join('')}</ol></div></div></article>`;
 }).join('');
 return `<div class="night-workspace workflow-journey" data-workflow-journey><div class="workflow-rail-viewport"><div class="workflow-rail" aria-label="项目工作流">${cards}</div></div>${project?renderWorkflowCase(d,project.id,q.get('round')):'<p class="night-empty" role="status">未找到指定项目。</p>'}</div>`;
}
