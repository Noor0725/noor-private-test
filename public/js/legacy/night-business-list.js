import {currentReviews,projectState,fileVersion,fileState,approvalLabel} from '../workflow-model.js';

// Remove accidental repeated Chinese separators only in rendered prose. The
// stored audit event and its raw JSON remain verbatim (including URLs/ellipsis).
export const activityDisplayText=value=>String(value??'').replace(/([。；，：、])(?:\s*\1)+/g,'$1');

// Presentation only. Links and controls keep the existing app's delegated contracts.
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const route=(path,params={})=>'#/'+path+(Object.keys(params).length?'?'+new URLSearchParams(params):'');
const link=(path,label,params={},cls='night-text-link')=>`<a class="${cls}" href="${escape(route(path,params))}">${escape(label)}</a>`;
const paramsWithout=(q,keys=['selected','version','tab'])=>{const params=Object.fromEntries(q);for(const key of keys)delete params[key];return params;};
const projectName=(d,id)=>d.projects.find(p=>p.id===id)?.name||'—';
const sourceLabel=source=>source==='personal'?'个人记录':source==='sample'?'固定示例':'本地演示';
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
 const params=paramsWithout(q),actions='<button class="primary-button" data-action="new-project">＋ 新建项目</button>';
 if(selected)return `<div class="night-business night-projects night-detail-view">${back('projects',params,'全部项目')}${parts.detail}</div>`;
 const rowMarkup=items=>items.map(p=>{const pending=currentReviews(d,p.id).filter(r=>r.status==='pending').length;return `<a class="night-project-row" role="listitem" href="${escape(route('projects/'+p.id,params))}"><span class="night-project-name"><strong>${escape(p.name)}</strong><small>${escape(p.description)}</small></span><span class="night-project-stage"><span>${escape(p.category)}</span><small>${escape(p.stage)}</small></span><span class="night-project-status">${escape(projectState(d,p))}${pending?`<small>${pending} 项待审批</small>`:''}</span><span class="night-project-owner">${escape(p.owner)}</span><time class="night-project-deadline">${escape(p.deadline||'未设置')}</time><span class="night-row-action">查看详情 <span class="night-action-arrow" aria-hidden="true">↗</span></span></a>`;}).join('');
 const initial=list.slice(0,2),extra=list.slice(2);
 return `<div class="night-business night-projects">${heading('全部项目',list.length,parts.filters,actions)}${missingSelection(selectedId,selected)}<div class="night-project-ledger" role="list" aria-label="项目列表"><div class="night-project-columns" aria-hidden="true"><span>项目名称</span><span>类型 / 阶段</span><span>状态</span><span>负责人</span><span>截止日期</span><span>操作</span></div>${rowMarkup(initial)||noResults('暂无符合条件的项目。')}${extra.length?`<div class="night-project-extra" id="projects-extra" inert aria-hidden="true"><div class="night-project-extra-inner">${rowMarkup(extra)}</div></div>`:''}</div>${extra.length?`<div class="night-project-expand-controls"><button type="button" class="text-link" data-projects-toggle data-total="${list.length}" data-extra="${extra.length}" aria-expanded="false" aria-controls="projects-extra">展开全部${list.length}个项目（还有${extra.length}项） ↓</button></div>`:''}</div>`;
}
function approvals({d,q,list,selected,parts}){
 const params=paramsWithout(q),detail=selected?`<section class="night-review-detail review-detail" aria-label="审批详情">${back('approvals',params,'审批列表')}${parts.detail}</section>`:'';
 return `<div class="night-business night-approvals">${heading((q.get('status')||'pending')==='pending'?'待处理审批':'已处理审批',list.length,parts.filters)}${missingSelection(q.get('selected'),selected)}<div class="night-review-layout ${selected?'has-selection':''}"><div class="night-review-list" role="list" aria-label="审批列表">${list.map(r=>{const f=d.files.find(f=>f.id===r.fileId),v=fileVersion(d,r.fileId,r.versionId);return `<a class="night-review-row ${selected?.id===r.id?'is-selected':''}" role="listitem" ${selected?.id===r.id?'aria-current="true"':''} href="${escape(route('approvals',{...params,selected:r.id}))}"><span class="night-review-title"><strong>${escape(f?.name||r.kind)}</strong><small>${escape(projectName(d,r.projectId))} · ${escape(r.kind)}</small></span><span class="night-review-version">${escape(v?.label||'—')}</span><span class="night-review-state">${escape(approvalLabel(r))}</span><span class="night-row-action">审阅详情 <span class="night-action-arrow" aria-hidden="true">↗</span></span></a>`;}).join('')||noResults('暂无符合条件的审批。')}</div>${detail}</div></div>`;
}
function fileIcon(type){
 const label={text:'TXT',pdf:'PDF',docx:'DOC',image:'IMG'}[type]||'FILE';
 return `<svg class="night-file-icon night-file-icon-${escape(type)}" viewBox="0 0 24 30" aria-hidden="true"><path d="M3 1h11l7 7v21H3z"/><path d="M14 1v7h7"/><text x="12" y="21" text-anchor="middle">${label}</text></svg>`;
}
function artifacts({d,q,list,selected,parts}){
 const params=paramsWithout(q),actions=d.isDemo?'':`<button class="primary-button" data-action="new-artifact" data-project="${escape(q.get('project')||'')}">＋ 登记文字产物</button>`;
 if(selected)return `<div class="night-business night-artifacts night-detail-view">${back('artifacts',params,'项目产物')}<section class="night-file-detail file-detail panel page-panel">${parts.detail}</section></div>`;
 return `<div class="night-business night-artifacts">${heading('项目产物',list.length,parts.filters,actions)}${missingSelection(q.get('selected'),selected)}<div class="night-file-ledger" role="table" aria-label="项目产物列表"><div class="night-file-ledger-head" role="row"><span role="columnheader">文件名称</span><span role="columnheader">所属项目</span><span role="columnheader">版本</span><span role="columnheader">状态</span><span role="columnheader">更新时间</span><span role="columnheader">操作</span></div>${list.map(f=>{const v=fileVersion(d,f.id);return `<div class="night-file-ledger-row" role="row"><span role="cell" data-label="文件名称">${escape(f.name)}</span><span role="cell" data-label="所属项目">${escape(projectName(d,f.projectId))}</span><span role="cell" data-label="版本">${escape(v.label)}</span><span role="cell" data-label="状态">${escape(fileState(d,f))}</span><span role="cell" data-label="更新时间">${escape(v.at?new Date(v.at).toLocaleString('zh-CN',{hour12:false}):'—')}</span><span role="cell"><a class="night-text-link night-file-open" aria-label="打开 ${escape(f.name)}" title="打开文件详情" href="${escape(route('artifacts',{...params,selected:f.id}))}"><span class="night-action-arrow" aria-hidden="true">↗</span></a></span></div>`;}).join('')||noResults('暂无符合条件的项目产物。')}</div></div>`;
}
function activity({d,q,list,parts}){
 const selected=list.find(x=>x.id===q.get('selected')),params=paramsWithout(q,['selected','version','tab','page']),previewCount=3;
 const expanded=Boolean(selected&&list.indexOf(selected)>=previewCount);
 const renderRows=items=>items.map(item=>{const open=selected?.id===item.id;return `<li class="night-event ${open?'is-open':''}" data-event-id="${escape(item.id)}"><a class="night-event-trigger" href="${escape(route('activity',open?params:{...params,selected:item.id}))}" aria-expanded="${open}" aria-controls="night-event-${escape(item.id)}"><time datetime="${escape(item.at)}">${escape(parts.time(item.at))}</time><strong>${escape(activityDisplayText(item.title))}</strong><span class="night-event-summary">${escape(activityDisplayText(item.result||sourceLabel(item.source)))}</span><span class="night-event-toggle">${open?'收起记录':'展开记录'} <span aria-hidden="true">＋</span></span></a><div class="night-event-body" id="night-event-${escape(item.id)}" ${open?'':'hidden'}>${parts.rows([['项目',projectName(d,item.projectId)],['执行者',item.actor],['结果',item.result],...(item.versionId?[['绑定版本',fileVersion(d,item.fileId,item.versionId)?.label||'—']]:[])])}<p class="night-event-description">${escape(activityDisplayText(item.detail))}</p><div class="button-row">${link('projects/'+item.projectId,'查看项目')}${item.fileId?link('artifacts','查看绑定版本',{selected:item.fileId,...(item.versionId?{version:item.versionId}:{})}):''}</div><details class="raw-log"><summary>本条记录详情</summary><pre>${escape(JSON.stringify(item,null,2))}</pre></details></div></li>`;}).join('');
 const first=renderRows(list.slice(0,previewCount))||`<li>${noResults('暂无符合条件的活动记录。')}</li>`;
 const rest=list.slice(previewCount);
 const drawer=rest.length?`<div id="night-activity-extra" class="night-activity-extra ${expanded?'is-expanded':''}" data-activity-selected-extra="${expanded}" aria-hidden="${!expanded}" ${expanded?'':'inert'}><div class="night-activity-extra-inner"><ol class="night-event-timeline" start="${previewCount+1}">${renderRows(rest)}</ol></div></div><div class="night-activity-expand-controls"><button type="button" class="text-link" data-activity-toggle data-total="${list.length}" data-extra="${rest.length}" aria-expanded="${expanded}" aria-controls="night-activity-extra">${expanded?'收起其余记录 ↑':`展开全部${list.length}条记录（还有${rest.length}条） ↓`}</button><span>共 ${list.length} 条</span></div>`:'';
 return `<div class="night-business night-activity">${heading('活动记录',list.length,parts.filters)}${missingSelection(q.get('selected'),selected)}<ol class="night-event-timeline">${first}</ol>${drawer}</div>`;
}
export function renderNightBusiness(options){return ({projects,approvals,artifacts,activity})[options.page](options);}
export function collapseNightAgentTools(markup){
 return markup.replace(/(<div class="button-row agent-work-actions">[\s\S]*?<\/form>)/,block=>tools(block));
}
