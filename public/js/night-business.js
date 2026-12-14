import {projectBackgroundMarkup} from './project-background-transform.js';
import {fileVersion,approvalLabel} from './workflow-model.js';
import {renderReferenceActivity} from './reference-activity.js';
import {renderNightBusiness as renderLegacyBusiness} from './legacy/night-business-list.js';
import {artifactCollectionMarkup} from './artifact-collection.js';

import {escapeHtml as escape,routeHref as route} from './markup.js';
import {noResults,paramsWithout,projectName,missingSelection,tools,heading,back} from './night-list.js';
export {activityDisplayText} from './legacy/night-business-list.js';
export {renderNightMarkdown} from './night-markdown.js';

function projects({d,q,list,selected,selectedId,parts}){
 const params=paramsWithout(q);
 if(selected)return `<div class="night-business night-projects night-detail-view">${back('projects',params,'全部项目')}${parts.detail}</div>`;
 return `<template data-project-tools><div data-project-menu><button type="button" data-project-filter-toggle aria-expanded="false" aria-controls="project-menu-filters"><strong>筛选项目</strong></button><div id="project-menu-filters" class="local-sidebar" data-project-filter-panel hidden inert>${parts.filters}</div></div></template>${missingSelection(selectedId,selected)}${projectBackgroundMarkup({d,list,params})}`;
}
function approvals({d,q,list,selected,parts}){
 const params=paramsWithout(q),detail=selected?`<section class="night-review-detail review-detail" aria-label="审批详情">${back('approvals',params,'审批列表')}${parts.detail}</section>`:'';
 const pending=(q.get('status')||'pending')==='pending';
 const keyword=(q.get('q')||'').trim().toLowerCase();
 const textJobs=q.get('project')?[]:(d.textQueue||[]).filter(job=>(pending?job.status==='pending_review':['confirmed','returned'].includes(job.status))&&job.title.toLowerCase().includes(keyword));
 const textRows=textJobs.map(job=>`<a class="night-review-row" role="listitem" href="${escape(job.href)}"><span class="night-review-title"><strong>${escape(job.title)}</strong><small>文字交接</small></span><span class="night-review-version"></span><span class="night-review-state">${pending?'待审批':job.status==='confirmed'?'已确认':'已退回'}</span><span class="night-row-action">审阅文字</span></a>`).join('');
 const queueError=d.textQueue===null&&!q.get('project')?'<p role="status">文字审批暂时读不到。 <button class="text-link" data-action="retry">重新加载</button></p>':'';
 return `<div class="night-business night-approvals">${heading((q.get('status')||'pending')==='pending'?'待处理审批':'已处理审批',list.length+textJobs.length,parts.filters)}${missingSelection(q.get('selected'),selected)}<div class="night-review-layout ${selected?'has-selection':''}"><div class="night-review-list" role="list" aria-label="审批列表">${list.map(r=>{const f=d.files.find(f=>f.id===r.fileId),v=fileVersion(d,r.fileId,r.versionId);return `<a class="night-review-row ${selected?.id===r.id?'is-selected':''}" role="listitem" ${selected?.id===r.id?'aria-current="true"':''} href="${escape(route('approvals',{...params,selected:r.id}))}"><span class="night-review-title"><strong>${escape(f?.name||r.kind)}</strong><small>${escape(projectName(d,r.projectId))} · ${escape(r.kind)}</small></span><span class="night-review-version">${escape(v?.label||'—')}</span><span class="night-review-state">${escape(approvalLabel(r))}</span><span class="night-row-action">审阅详情</span></a>`;}).join('')+textRows||noResults('暂无符合条件的审批。')}${queueError}</div>${detail}</div></div>`;
}
function artifacts({d,q,selected,parts}){
 const params=paramsWithout(q);
 if(selected)return `<div class="night-business night-artifacts night-detail-view">${back('artifacts',params,'项目产物')}<section class="night-file-detail file-detail panel page-panel">${parts.detail}</section></div>`;
 return missingSelection(q.get('selected'),selected)+artifactCollectionMarkup(d,q);
}
export function renderNightBusiness(options){if(options.page==='activity')return options.q.get('view')==='list'?renderLegacyBusiness(options):renderReferenceActivity(options);return ({projects,approvals,artifacts})[options.page](options);}
export function collapseNightAgentTools(markup){
 return markup.replace(/(<div class="button-row agent-work-actions">[\s\S]*?<\/form>)/,block=>tools(block));
}
