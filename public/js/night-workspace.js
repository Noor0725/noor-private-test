import {stages,pendingLabel} from './order-policy.js';
import {standardActions,standardBody} from './order-views.js';
import {resourceShelves} from './library-resources.js';
import {resourceMarkup} from './library-resource-view.js';
import {shelves,archiveCategories,libraryCategory} from './source-archive.js';
import {agentName} from './upload-contract.js';
import {projectPhase,phaseLabel,projectRounds,roundName,roundResults,resultFormat} from './project-rounds.js';
import {projectHandoffLink} from './project-handoff.js';
import {workflowProjectHref} from './project-route.js';
import {workflowBackground,focalStyle} from './workflow-backgrounds.js';
import {renderWorkflowCase} from './workflow-case-content.js';
import {renderLibraryLoop,materialHistory} from './library-loop-view.js';
import {libraryPage} from './library-index.js';
import {materialVersion} from './workspace-model.js';
import {fileDetailHref} from './file-detail-origin.js';
import {projectCategory} from './business-categories.js';
import {projectState} from './workflow-model.js';

const typeNames={text:'文字资料',image:'图片素材',pdf:'PDF 文档',restricted:'受限附件',documents:'文档与附件'};

// Presentation only: the existing actions, filters and version bindings remain authoritative.
export function renderNightWorkspacePage(d,path,q,ui){
 if(path[0]==='library')return renderLibrary(d,q,ui);
 if(path[0]==='workflows')return renderWorkflow(d,q,ui);
 return '';
}

function renderLibraryAtlas(d,q,paging,{e,url}){
 const category=libraryCategory(q.get('category'));
 const categoryLink=id=>url('library',{view:'categories',...(id?{category:id}:{})});
 const listLink=id=>url('library',{view:'files',...(id?{shelf:id}:{}),...(category?{category}:{})});
 const matches=entry=>!category||entry.categories.includes(category);
 const rows=[...paging.index.entries.slice().reverse(),...paging.index.standards].filter(matches);
 const filters=archiveCategories.map(([id,label])=>`<a href="${e(categoryLink(id))}" aria-pressed="${id===category}">${label}</a>`).join('');
 const resources=resourceShelves.map(({id,name})=>{
  const count=paging.index.resources.filter(row=>row.shelf===id&&matches(row)).length;
  return `<a href="${e(listLink(id))}">${name}<small>${count}</small></a>`;
 }).join('');
 const cards=shelves.map(({id,label,name,unit})=>{
  const items=rows.filter(entry=>entry.shelf===id);
  const seen=new Set(),first=[],other=[];
  for(const item of items){
   const key=item.material.standard?item.format:item.material.id;
   (seen.has(key)?other:first).push(item);
   seen.add(key);
  }
  const sample=[...first,...other].slice(0,3);
  const index=sample.map(entry=>{
   const standard=entry.material.standard;
   const prefix=standard&&(category||entry.title.includes(entry.format))?'':entry.format;
   return `<span class="archive-line">${prefix?`<small>${e(prefix)}</small>`:''}<span>${e(entry.title)}</span>${standard?'':`<time>${e(entry.meta)}</time>`}</span>`;
  }).join('');
  const rest=items.length-sample.length;
  return `<a class="library-atlas-entry archive-shelf" aria-label="${name}，${items.length} ${unit}" href="${e(listLink(id))}">
   <span class="library-atlas-index">${label}</span><span class="library-atlas-count"><strong>${items.length}</strong><small>${unit}</small></span>
   <span class="library-atlas-title"><strong>${name}</strong></span>
   <span class="archive-lines">${index}</span><span class="archive-foot"><span>${rest?'另有 '+rest+' '+unit:''}</span><span>进入分库 →</span></span></a>`;
 }).join('');
 return `<section class="night-workspace night-library night-library-home library-atlas-home" data-reference-text-motion="off" aria-label="资料分类">
  <nav class="library-resources" aria-label="资料索引">${resources}<a class="archive-all" href="${e(listLink(''))}">全部资料 ↗</a></nav>
  <div class="library-atlas-tools"><div class="archive-categories archive-pills" role="group" aria-label="业务品类">${filters}</div>
  <div class="archive-actions"><button type="button" data-action="reply-sheet" data-category="${category}">企微草稿</button><button type="button" data-action="file-source" data-shelf="incoming" data-category="${category}">+ 投递来件</button><button type="button" data-action="file-source" data-shelf="templates" data-category="${category}">+ 上传母版</button></div></div>
  <nav class="library-atlas" aria-label="资料分库">${cards}</nav></section>`;
}

function renderLibrary(d,q,ui){
 const type=q.get('type')||'',project=q.get('project')||'',keyword=q.get('q')||'';
 const paging=libraryPage(d,q),params=Object.fromEntries(Object.entries({...Object.fromEntries(q),view:'files',type,project,q:keyword,page:paging.page}).filter(([,value])=>String(value).trim()));
 const categories=q.get('view')==='categories'||!['type','project','q','page','selected','shelf'].some(key=>q.get(key))&&q.get('view')!=='files';
 delete params.selected;delete params.version;
 const categoryParams={view:'categories',category:q.get('category')||''};
 const material=paging.matched;
 if(material)return renderMaterial(d,material,q,params,categoryParams,paging,ui);
 if(categories)return renderLibraryAtlas(d,q,paging,ui);
 return renderLibraryLoop(d,q,paging,ui);
}

function renderMaterial(d,m,q,params,categoryParams,paging,ui){
 const {e,a,badge,preview}=ui;
 const {destination,version}=paging.selectedEntry;
 if(destination==='artifacts'){
  return `<div class="night-workspace night-library night-material-view" data-reference-text-motion="off">
    <article class="night-material"><header class="night-material-heading"><p class="night-eyebrow">定稿归档 / ${e(version.label)}</p><h3>${e(m.name)}</h3></header>
    <div class="night-material-preview">${a('artifacts','查看定稿',{selected:m.id,version:version.id})}${preview(d,m,version.id)}</div></article></div>`;
 }
 const builtIn=m.standard||m.resource;
 const requested=builtIn?null:q.get('version')||(destination?version.id:null);
 const v=builtIn?m.versions[0]:materialVersion(d,m.id,requested)||materialVersion(d,m.id);
 const refs=m.standard?d.projects.filter(p=>p.order?.templateId===m.id).map(p=>({projectId:p.id})):paging.index.references.get(m.id)||[];
 const active=d.projects.some(p=>p.lifecycle==='active');
 const meta=m.resource?m.resource.label:[typeNames[m.type],v.label,v.id!==m.currentVersionId?'历史版本':''].filter(Boolean).join(' / ');
 const heading=`<header class="night-material-heading"><p class="night-eyebrow">${e(meta)}</p><h3>${e(m.name)}</h3>${m.resource?'':badge(m.standard?'标准母版':d.isDemo?'本地示例':m.source,true)}</header>`;
 const handoffs=refs.map(ref=>projectHandoffLink(d,ref.projectId,{label:refs.length>1?((paging.index.projectNames.get(ref.projectId)||'项目')+' · 文字交接'):'文字交接'})).join(' ');
 const notice=requested&&!materialVersion(d,m.id,requested)?'<p class="notice" role="status">请求的来源版本不存在，当前显示最新版本。</p>':'';
 const content=m.resource?resourceMarkup(m.resource,categoryParams.category):m.standard?standardActions(m.id,!d.isDemo)+standardBody(v):
  `<div class="night-material-preview"><a class="outline-button" href="${e(fileDetailHref(m.id,v.id,'library',q.get('project')))}">预览文件</a>${preview(d,m,v.id,'library')}</div>`;
 const projects=refs.length?`<details class="night-disclosure night-source-links"><summary>关联项目 <span>${refs.length}</span></summary><div class="night-disclosure-body">${refs.map(r=>`<div class="night-binding"><div><strong>${e(paging.index.projectNames.get(r.projectId)||'未找到项目')}</strong><small>${m.standard?'接单模板':e(materialVersion(d,m.id,r.versionId)?.label)}${!m.standard&&r.versionId!==m.currentVersionId?' · 保留既有引用':''}</small></div>${a('projects/'+r.projectId,'查看项目',{tab:'materials'},'text-link')}</div>`).join('')}</div></details>`:'';
 const versions=builtIn?'':`<div class="button-row night-source-actions">${active?`<button type="button" class="outline-button" data-action="link-material" data-material="${e(m.id)}" data-version="${e(v.id)}">引用到项目</button>`:''}</div>
  <details class="night-disclosure night-versions"><summary>来源版本 <span>${m.versions.length}</span></summary><div class="night-disclosure-body">${materialHistory(m,v.id,params)}<div class="button-row">${!d.isDemo?`<button type="button" class="outline-button" data-action="file-source" data-material="${e(m.id)}">选择文件创建来源新版</button>`:''}${m.type==='text'?`<button type="button" class="outline-button" data-action="source-version" data-material="${e(m.id)}">${d.isDemo?'创建来源新版本（演示）':'创建来源新版本'}</button>`:''}</div></div></details>`;
 return `<div class="night-workspace night-library night-material-view" data-reference-text-motion="off">
  <nav class="night-material-breadcrumb" aria-label="资料位置">${a('library','← 返回资料列表',params,'text-link')}${a('library','资料分类',categoryParams,'text-link')}</nav>
  <article class="night-material">${heading}${handoffs}${notice}${content}${projects}${versions}</article></div>`;
}

const railSteps=Object.entries(phaseLabel);
const railAction={working:'查看进度',review:'审阅交付',delivered:'查看归档'};

function workflowCard(d,p,index,selected,{e}){
 const phase=projectPhase(d,p),record=projectRounds(d,p.id);
 const number=record?.finalRound||record?.rounds.length;
 const round=number&&record.rounds[number-1];
 const results=round?roundResults(d,round):[];
 const submitted=results.filter(row=>row.version);
 const submitters=[...new Set(submitted.map(row=>agentName(row.agent)))];
 const due=round?.plan&&phase==='working'?results.filter(row=>row.missing.length).map(row=>agentName(row.agent)+' · 待交'+pendingLabel(round.plan,row.agent,row.missing)):[];
 const summary=due.length?due.join(' / '):submitters.length?submitters.join(' · ')+' 已提交本轮产物':round?.brief||p.description;
 const formats=new Map();
 for(const row of submitted){
  const kind=resultFormat(row)||'产物';
  formats.set(kind,(formats.get(kind)||0)+1);
 }
 const tags=[...formats].map(([format,count])=>format+' × '+count);
 if(!round){
  const count=d.files.filter(file=>file.projectId===p.id).length;
  if(count)tags.push('产物 × '+count);
 }
 if(round?.plan)tags.push(round.assignments.length?'business 派单':'待 business 派单');
 else if(round?.assignments.length)tags.push('Grok Bot 派单');
 else if(p.owner)tags.push(p.owner+' 负责');
 const current=railSteps.findIndex(([key])=>key===phase);
 const steps=railSteps.map(([,label],i)=>`<li data-step-state="${i===current?'current':i<current?'complete':'upcoming'}"${i===current?' aria-current="step"':''}><span class="workflow-step-track" aria-hidden="true"></span><span>0${i+1} ${label}</span></li>`).join('');
 const background=workflowBackground(p,index),action=railAction[phase];
 const href=e(workflowProjectHref(p.id));
 return `<article class="workflow-journey-card" data-workflow-card="${e(p.id)}" data-phase="${phase}" data-workflow-bg-src="${e(background.src)}" data-workflow-bg-focal="${e(focalStyle(background.focalPoint))}"${background.fallback?` data-workflow-bg-fallback="${e(background.fallback)}"`:''} data-workflow-current="${p.id===selected}" aria-label="${e(p.name)} · 工作流">
  <div class="workflow-journey-card-surface">
   <header class="workflow-order-heading"><small>${e([projectCategory(p.category),number?roundName(number):'',stages[round?.plan?.stage]].filter(Boolean).join(' · '))}</small><span class="workflow-card-phase" data-phase="${phase}"><i aria-hidden="true"></i>${projectState(d,p)}</span></header>
   <div class="workflow-order-copy"><h3>${e(p.name)}</h3>${summary?`<p>${e(summary)}</p>`:''}${tags.length?`<div class="workflow-card-tags">${tags.map(tag=>`<span>${e(tag)}</span>`).join('')}</div>`:''}</div>
   <footer class="workflow-card-footer"><ol class="workflow-card-steps" aria-label="工作流进度">${steps}</ol><div class="workflow-card-action"><a id="workflow-rounds-${e(p.id)}" class="workflow-current-link" data-workflow-step="rounds" data-workflow-project-id="${e(p.id)}" href="${href}" aria-haspopup="dialog" aria-controls="workflow-case-dialog" aria-label="${action} · ${e(p.name)}" data-reference-text-motion="off"><span class="workflow-card-hit" aria-hidden="true"></span>${action} <span class="workflow-card-arrow" aria-hidden="true">↗</span></a></div></footer>
  </div></article>`;
}

function renderWorkflow(d,q,ui){
 const {a}=ui;
 if(!d.projects.length)return `<div class="night-workspace night-workflows"><p class="night-empty">暂无项目运行。</p>${a('projects','进入项目',{},'text-link')}</div>`;
 const requested=q.get('project');
 const project=requested?d.projects.find(p=>p.id===requested):d.projects[0];
 const cards=d.projects.map((p,index)=>workflowCard(d,p,index,project?.id,ui)).join('');
 return `<div class="night-workspace workflow-journey" data-workflow-journey><div class="workflow-rail-viewport"><div class="workflow-rail" aria-label="项目工作流">${cards}</div></div>${project?renderWorkflowCase(d,project.id,q.get('round')):'<p class="night-empty" role="status">未找到指定项目。</p>'}</div>`;
}
