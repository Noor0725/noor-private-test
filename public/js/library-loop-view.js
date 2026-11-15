import {libraryPage} from './library-index.js';

const names={text:'文字资料',image:'图片素材',pdf:'PDF',restricted:'文档',documents:'文档与附件'};
const covers=new Map();
export function libraryMotionQuiet(d){return Boolean(d.preferences?.reducedMotion||globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);}
export function libraryLoopEligible(d,q,paging=libraryPage(d,q)){
 return !q.get('selected')&&paging.total>=8&&!libraryMotionQuiet(d);
}
export function materialKind(m,v){
 const name=v?.attachment?.name||m.name||'';
 if(/\.pptx?$/i.test(name))return 'PPT';
 if(/\.docx?$/i.test(name))return 'DOC';
 if(/\.xlsx?$/i.test(name))return 'XLS';
 return m.type==='pdf'?'PDF':m.type==='image'?'IMAGE':m.type==='text'?'TEXT':'FILE';
}
function cover(kind){
 if(covers.has(kind))return covers.get(kind);
 const landscape=kind==='PPT',w=landscape?960:600,h=landscape?540:800;
 const tone={PDF:'#bd7455',PPT:'#c89157',DOC:'#b4a18c',XLS:'#9d9e76',TEXT:'#d0baa0',IMAGE:'#ba947e',FILE:'#ae9484'}[kind];
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="100%" height="100%" fill="#291f1a"/><path d="M36 36H${w-36}V${h-36}H36Z" fill="none" stroke="${tone}" stroke-opacity=".4"/><path d="M64 82H${w-64}" stroke="${tone}"/><text x="64" y="132" fill="#e6d8c7" font-family="Arial,sans-serif" font-size="22" letter-spacing="6">NOOR</text><text x="60" y="${h*.61}" fill="${tone}" font-family="Arial,sans-serif" font-size="${landscape?120:92}" font-weight="700">${kind}</text><path d="M64 ${h-122}H${w-64}M64 ${h-100}H${w*.58}" stroke="${tone}" stroke-opacity=".4" stroke-width="2"/></svg>`;
 const result='data:image/svg+xml,'+encodeURIComponent(svg);covers.set(kind,result);return result;
}
function imageURL(value){
 if(typeof value!=='string'||!value)return '';
 if(/^data:image\/(?:png|jpeg|webp|gif|svg\+xml)[;,]/i.test(value)||value.startsWith('blob:'))return value;
 try{const base=globalThis.location?.href||'https://ethansilas.com/';const url=new URL(value,base);return url.origin===new URL(base).origin&&['https:','http:'].includes(url.protocol)?url.href:'';}catch{return '';}
}
export function materialPreview(m,v){
 const a=v?.attachment;
 if(m.type==='image'){
  if(a?.fileId)return '/api/noor/files/'+encodeURIComponent(a.fileId)+'?preview=1';
  if(a?.base64&&/^image\/(png|jpeg|webp|gif)$/.test(a.mime))return `data:${a.mime};base64,${a.base64}`;
  const original=imageURL(v?.url);if(original)return original;
 }
 for(const value of [v?.previewImage,v?.thumbnailUrl,v?.thumbnail?.url,a?.thumbnailUrl,m.thumbnailUrl]){const url=imageURL(value);if(url)return url;}
 return cover(materialKind(m,v));
}
export function libraryLoopItems(d,q,paging=libraryPage(d,q)){
 const params=Object.fromEntries(q);delete params.selected;delete params.version;delete params.page;params.view='files';
 return paging.filtered.map(m=>{
  const v=paging.index.versions.get(m.id)?.get(m.currentVersionId);
  const projects=[...new Set((paging.index.references.get(m.id)||[]).map(r=>paging.index.projectNames.get(r.projectId)).filter(Boolean))].join('、')||'未关联项目';
  const at=v?.at||m.createdAt||'',date=/^\d{4}-\d{2}-\d{2}/.test(at)?at.slice(0,10):'未记录日期';
  const kind=materialKind(m,v),type=['PPT','DOC','XLS'].includes(kind)?kind:(names[m.type]||m.type);
  return {text:m.name,subtitle:`${type} / ${projects} / ${date}`,img:materialPreview(m,v),link:'#/library?'+new URLSearchParams({...params,selected:m.id})};
 });
}
export function renderLibraryLoop(d,q,paging,{e}){
 const type=q.get('type')||'',project=q.get('project')||'';
 return `<section class="night-workspace night-library night-library-list library-loop" data-reference-text-motion="off" aria-label="资料列表">
  <header class="library-loop-tools"><h3>${e(names[type]||'全部资料')}</h3><form data-filter="library" role="search" aria-label="查找资料"><input type="hidden" name="view" value="files"><input type="hidden" name="type" value="${e(type)}"><label class="library-loop-search"><span class="sr-only">搜索资料</span><input type="search" name="q" value="${e(q.get('q')||'')}" placeholder="搜索资料" aria-label="搜索资料" autocomplete="off"></label><label class="library-loop-project"><span class="sr-only">关联项目</span><select name="project" aria-label="关联项目"><option value="">全部项目</option>${d.projects.map(p=>`<option value="${e(p.id)}" ${project===p.id?'selected':''}>${e(p.name)}</option>`).join('')}</select></label><button type="submit" class="text-link">搜索</button></form></header>
  <div class="vloop"><div class="vloop__scrolling-container" role="listbox" tabindex="0" aria-label="${e(names[type]||'全部资料')}，${paging.total} 份。上下方向键浏览，回车打开资料"><div class="vloop__scrolling-content"></div></div><div class="vloop__cadre" role="img" aria-label="资料封面"></div></div>
 </section>`;
}
