import {libraryPage} from './library-index.js';

const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const route=(path,params)=>'#/'+path+'?'+new URLSearchParams(params);
const names={text:'文字资料',image:'图片素材',documents:'文档与附件',pdf:'PDF 文档',restricted:'受限附件'};
const categories=[['','全部资料'],['text','文字资料'],['image','图片素材'],['documents','文档与附件']];

// The native inspector owns the single visible title and all navigation/state.
export function libraryInspectorTitle(q){return names[q?.get('type')||'']||'全部资料';}

export function renderLibraryInspector(d,q=new URLSearchParams(),helpers={}){
 const e=helpers.escape||helpers.e||escape,url=helpers.url||route;
 const type=q.get('type')||'',project=q.get('project')||'',keyword=q.get('q')||'';
 const paging=libraryPage(d,q),materials=d.workspace.materials;
 const params={view:'files',type,project,q:keyword,page:paging.page};
 const counts={
  '':materials.length,
  text:materials.filter(m=>m.type==='text').length,
  image:materials.filter(m=>m.type==='image').length,
  documents:materials.filter(m=>m.type==='pdf'||m.type==='restricted').length
 };
 const selectedProject=d.projects.find(p=>p.id===project);
 const projectLabel=project?(selectedProject?.name||'未找到项目'):'全部';
 const projectOption=(id,label)=>`<button type="button" class="library-project-option" data-library-project="${e(id)}" aria-pressed="${String(project===id)}">${e(label)}</button>`;
 const pageButton=(label,page,enabled)=>`<button type="button" class="text-link library-page-button" ${enabled?`data-noor-route="${e(url('library',{...params,page}))}"`:'disabled'}>${label}</button>`;
 return `<section class="night-workspace night-library night-library-list library-inspector-list" aria-label="资料列表">
  <div class="library-inspector-tools">
   <label class="library-inspector-search"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/></svg><span class="sr-only">搜索资料</span><input type="search" name="q" data-library-search value="${e(keyword)}" placeholder="搜索名称、来源或关键词…" aria-label="搜索资料" autocomplete="off"></label>
${d.isDemo?'<button type="button" class="library-inspector-upload outline-button" data-action="library-open-local" aria-label="添加资料" title="添加资料"><span aria-hidden="true">↑</span></button>':'<button type="button" class="library-inspector-upload outline-button" data-action="file-source" aria-label="上传文件到云端" title="上传文件到本人云端"><span aria-hidden="true">↑</span></button>'}
  </div>
  <div class="library-inspector-filters">
   <div class="library-type-pills" role="group" aria-label="资料类型">${categories.map(([id,label])=>`<button type="button" class="library-type-pill" data-library-type="${id}" aria-pressed="${String(type===id||(id==='documents'&&['pdf','restricted'].includes(type)))}"><span>${label}</span><span class="library-type-count" data-library-count>${counts[id]}</span></button>`).join('')}</div>
   <details class="library-project-picker"><summary>项目：${e(projectLabel)} <span aria-hidden="true">▾</span></summary><div class="library-project-popover" role="group" aria-label="项目筛选">${projectOption('','全部项目')}${d.projects.map(p=>projectOption(p.id,p.name)).join('')}</div></details>
  </div>
  <div class="night-list-caption"><span role="status" aria-live="polite">${paging.total} 份</span><span>名称 / 来源 / 当前版本</span></div>
  <ul class="night-file-list">${paging.items.map(m=>{
   const refs=paging.index.references.get(m.id)||[],version=paging.index.versions.get(m.id)?.get(m.currentVersionId);
   return `<li><button type="button" class="night-file-row" data-noor-route="${e(url('library',{...params,selected:m.id}))}"><span class="night-file-copy"><strong>${e(m.name)}</strong><span>${e(m.source)}</span><small>${e(refs.map(r=>paging.index.projectNames.get(r.projectId)||'未找到项目').join(' / ')||'尚未关联项目')}</small></span><span class="night-file-meta"><span>${e(names[m.type]||m.type)}</span><span>${e(version?.label||'版本缺失')}</span></span></button></li>`;
  }).join('')||'<li class="night-empty">暂无符合条件的资料，可调整类型、项目或关键词。</li>'}</ul>
  ${paging.pages>1?`<nav class="night-pagination library-inspector-pagination" aria-label="资料分页">${pageButton('← 上一页',paging.page-1,paging.page>1)}<span>第 ${paging.page} / ${paging.pages} 页</span>${pageButton('下一页 →',paging.page+1,paging.page<paging.pages)}</nav>`:`<footer class="library-inspector-footer"><span class="library-list-complete">已显示全部 ${paging.total} 份资料</span></footer>`}
 </section>`;
}
