import {projectBackgroundMarkup} from './project-background-transform.js';
import {currentReviews,projectState,fileVersion,fileState,approvalLabel} from './workflow-model.js';
import {renderReferenceActivity} from './reference-activity.js';
import {renderNightBusiness as renderLegacyBusiness} from './legacy/night-business-list.js';

// Remove accidental repeated Chinese separators only in rendered prose. The
// stored audit event and its raw JSON remain verbatim (including URLs/ellipsis).
export const activityDisplayText=value=>String(value??'').replace(/([。；，：、])(?:\s*\1)+/g,'$1');

// Presentation only. Links and controls keep the existing app's delegated contracts.
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const route=(path,params={})=>'#/'+path+(Object.keys(params).length?'?'+new URLSearchParams(params):'');
const link=(path,label,params={},cls='night-text-link')=>`<a class="${cls}" href="${escape(route(path,params))}">${escape(label)}</a>`;
const paramsWithout=(q,keys=['selected','version','tab'])=>{const params=Object.fromEntries(q);for(const key of keys)delete params[key];return params;};
const projectName=(d,id)=>d.projects.find(p=>p.id===id)?.name||'—';
const sourceLabel=source=>source==='personal'?'个人记录':'记录';
const noResults=text=>`<p class="night-empty" role="status">${escape(text)}</p>`;
const missingSelection=(requested,selected)=>requested&&!selected?noResults('所选记录不在当前结果中，请调整筛选或重新选择。'):'';
const tools=(filters,actions='')=>`<details class="night-tools"><summary aria-label="筛选与功能" title="筛选与功能"><svg class="night-tools-glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 17h16M9 4v6M15 14v6"/></svg></summary><div class="night-tools-content">${filters}${actions?`<div class="button-row">${actions}</div>`:''}</div></details>`;
const heading=(label,count,filters,actions='')=>`<div class="night-list-heading"><h3>${escape(label)} <small>${count}</small></h3>${tools(filters,actions)}</div>`;
const back=(page,params,label='返回列表')=>`<div class="night-detail-back">${link(page,'← '+label,params)}</div>`;

// Markdown is rendered from escaped text with a small fixed tag vocabulary.
// Raw HTML and image syntax never create elements or remote resource requests.
function inlineMarkdown(value){
 const tokens=[];
 let text=escape(value).replace(/`([^`]+)`/g,(_,code)=>{tokens.push(`<code>${code}</code>`);return `\u0000${tokens.length-1}\u0000`;});
 text=text.replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/__([^_]+)__/g,'<strong>$1</strong>').replace(/\*([^*\n]+)\*/g,'<em>$1</em>');
 return text.replace(/\u0000(\d+)\u0000/g,(_,i)=>tokens[Number(i)]||'');
}
export function renderNightMarkdown(value){
 const lines=String(value??'').replace(/\r\n?/g,'\n').split('\n'),out=[];
 let paragraph=[],items=[],listType='',code=null;
 const flushParagraph=()=>{if(paragraph.length){out.push(`<p>${paragraph.map(inlineMarkdown).join('<br>')}</p>`);paragraph=[];}};
 const flushList=()=>{if(items.length){out.push(`<${listType}>${items.map(item=>`<li>${inlineMarkdown(item)}</li>`).join('')}</${listType}>`);items=[];listType='';}};
 const flush=()=>{flushParagraph();flushList();};
 for(const line of lines){
  if(/^\s*```/.test(line)){flush();if(code===null)code=[];else{out.push(`<pre><code>${escape(code.join('\n'))}</code></pre>`);code=null;}continue;}
  if(code!==null){code.push(line);continue;}
  if(!line.trim()){flush();continue;}
  const heading=/^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
  if(heading){flush();const level=Math.min(heading[1].length+2,6);out.push(`<h${level}>${inlineMarkdown(heading[2])}</h${level}>`);continue;}
  const item=/^\s*(?:([-+*])|\d+[.)])\s+(.+)$/.exec(line);
  if(item){flushParagraph();const type=item[1]?'ul':'ol';if(listType&&listType!==type)flushList();listType=type;items.push(item[2]);continue;}
  flushList();
  if(/^\s*>\s?/.test(line)){flushParagraph();out.push(`<blockquote><p>${inlineMarkdown(line.replace(/^\s*>\s?/,''))}</p></blockquote>`);continue;}
  if(/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)){flush();out.push('<hr>');continue;}
  paragraph.push(line);
 }
 flush();if(code!==null)out.push(`<pre><code>${escape(code.join('\n'))}</code></pre>`);
 return `<article class="night-document" aria-label="格式化文字正文">${out.join('')}</article>`;
}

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
function fileIcon(type){
 const label={text:'TXT',pdf:'PDF',docx:'DOC',image:'IMG'}[type]||'FILE';
 return `<svg class="night-file-icon night-file-icon-${escape(type)}" viewBox="0 0 24 30" aria-hidden="true"><path d="M3 1h11l7 7v21H3z"/><path d="M14 1v7h7"/><text x="12" y="21" text-anchor="middle">${label}</text></svg>`;
}
function artifacts({d,q,list,selected,parts}){
 const params=paramsWithout(q),actions=d.isDemo?'':`<button class="primary-button" data-action="new-artifact" data-project="${escape(q.get('project')||'')}">＋ 登记文字产物</button>`;
 if(selected)return `<div class="night-business night-artifacts night-detail-view">${back('artifacts',params,'项目产物')}<section class="night-file-detail file-detail panel page-panel">${parts.detail}</section></div>`;
 return `<div class="night-business night-artifacts">${heading('项目产物',list.length,parts.filters,actions)}${missingSelection(q.get('selected'),selected)}<div class="night-file-ledger" role="table" aria-label="项目产物列表"><div class="night-file-ledger-head" role="row"><span role="columnheader">文件名称</span><span role="columnheader">所属项目</span><span role="columnheader">版本</span><span role="columnheader">状态</span><span role="columnheader">更新时间</span></div>${list.map(f=>{const v=fileVersion(d,f.id);return `<div class="night-file-ledger-row" role="row"><span role="cell" data-label="文件名称"><a class="night-file-content-link" aria-label="打开 ${escape(f.name)}" title="打开文件详情" href="${escape(route('artifacts',{...params,selected:f.id}))}">${escape(f.name)}</a></span><span role="cell" data-label="所属项目">${escape(projectName(d,f.projectId))}</span><span role="cell" data-label="版本">${escape(v.label)}</span><span role="cell" data-label="状态">${escape(fileState(d,f))}</span><span role="cell" data-label="更新时间">${escape(v.at?new Date(v.at).toLocaleString('zh-CN',{hour12:false}):'—')}</span></div>`;}).join('')||noResults('暂无符合条件的项目产物。')}</div></div>`;
}
export function renderNightBusiness(options){if(options.page==='activity')return options.q.get('view')==='list'?renderLegacyBusiness(options):renderReferenceActivity(options);return ({projects,approvals,artifacts})[options.page](options);}
export function collapseNightAgentTools(markup){
 return markup.replace(/(<div class="button-row agent-work-actions">[\s\S]*?<\/form>)/,block=>tools(block));
}
