import {escapeHtml as escape} from './markup.js';
import {agentWorkspaceMarkup} from './agent-workspace.js';
import {internalActionMarkup} from './internal-actions.js';
import {resourceContents} from './library-resource-view.js';
const labels={projects:'项目详情',artifacts:'文件与版本',library:'资料库',agents:'智能体工作'};

export function detailPageMarkup({doc=document,route,html,returnHref,data,scope,loading=false,unavailable=false,hostedShowcase=false}){
 const template=doc.createElement('template');template.innerHTML=html;
 const page=route.path[0];
 let detail=template.content.querySelector('.night-detail-view,.night-file-detail,.night-material-view,.night-library-list');
 const missing=!detail&&page!=='agents';
 if(missing)detail=template.content.querySelector('.night-business');
 if(page==='agents'&&!unavailable){
  template.content.querySelector('.page-heading')?.remove();
  detail=doc.createElement('section');detail.append(...template.content.childNodes);
 }
 if(detail)for(const back of detail.querySelectorAll('.night-detail-back,.night-material-breadcrumb,.agent-detail-heading a'))back.remove();
 // The library loop is a full-viewport canvas with its own compact search.
 // Keep a named focus destination without adding visible detail-page chrome.
 if(page==='library'&&detail?.matches('.library-loop')){
  detail.id='detail-page-title';detail.tabIndex=-1;
  // Category and tab changes may have added history entries since the atlas.
  const original=new URLSearchParams(returnHref?.split('?')[1]);
  if(/^#\/library(?:\?|$)/.test(returnHref)&&!/[?&](?:view=files|selected=|type=|shelf=|project=|q=)/.test(returnHref)&&original.get('category')===route.q.get('category'))
   detail.querySelector('.archive-back')?.setAttribute('data-detail-return','');
  return internalActionMarkup(`<div class="noor-detail-body">${detail.outerHTML}</div>`);
 }
 if(page==='projects'&&detail?.querySelector('.round-project')){
  const heading=detail.querySelector('h3');
  heading.id='detail-page-title';heading.tabIndex=-1;
  return internalActionMarkup(`<div class="noor-detail-body">${detail.outerHTML}</div>`);
 }
 const heading=detail?.querySelector('.agent-workspace-hero h2')||detail?.querySelector('.detail-intro h3,.night-material-heading h3,.agent-detail-heading h3,.night-library-top h3,h3');
 const title=heading?.textContent||labels[page];
 if(heading){heading.id='detail-page-title';heading.tabIndex=-1;}
 const notice='<p role="status">当前结果中未找到这条记录。请返回列表重新选择。</p>';
 const workspace=page==='agents'&&!detail?.querySelector('[data-upload-workspace]')&&['local','demo'].includes(scope)&&!loading&&!unavailable;
 const contents=page==='library'&&!loading?resourceContents(detail):'';
 const body=workspace?agentWorkspaceMarkup(data,route.q.get('agent'),scope,{hostedShowcase}):loading?'':(detail?(missing?notice:'')+detail.outerHTML:notice);
 const category=route.q.get('category');
 const atlas='#/library'+(category?'?'+new URLSearchParams({view:'categories',category}):'');
 const destination=page==='library'?`<a class="noor-detail-kind text-link" href="${escape(atlas)}">资料库</a>`:`<span class="noor-detail-kind">${escape(labels[page])}</span>`;
 return internalActionMarkup(`<nav class="noor-detail-nav" aria-label="详情导航"${page==='library'?' data-library-nav data-reference-text-motion="off"':''}><a class="text-link" href="${escape(returnHref)}" data-detail-return>← 返回${route.path[0]==='library'&&!route.q.get('selected')?'资料分类':'上一页'}</a>${contents}${destination}</nav><div class="noor-detail-body">${heading||workspace?'':`<h2 id="detail-page-title" tabindex="-1">${escape(title)}</h2>`}${body}</div>`);
}
