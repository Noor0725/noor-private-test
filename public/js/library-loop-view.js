import {libraryPage} from './library-index.js';

const names={text:'文字资料',image:'图片素材',pdf:'PDF',restricted:'文档',documents:'文档与附件'};
const covers=new Map();
export function libraryLoopEligible(d,q,paging=libraryPage(d,q)){
 return !q.get('selected')&&paging.total>0;
}
export function materialKind(m,v){
 const name=v?.attachment?.name||m.name||'';
 if(/\.pptx?$/i.test(name))return 'PPT';
 if(/\.docx?$/i.test(name))return 'DOC';
 if(/\.xlsx?$/i.test(name))return 'XLS';
 return m.type==='pdf'?'PDF':m.type==='image'?'IMAGE':m.type==='text'?'TEXT':'FILE';
}
function xml(text){return String(text).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));}
function lines(text,width,limit){
 const result=[];
 for(const paragraph of String(text).split('\n')){
  let line='',size=0;
  for(const char of paragraph){const units=char.codePointAt(0)>255?2:1;if(size+units>width){result.push(line);line='';size=0;}line+=char;size+=units;}
  result.push(line);if(result.length>=limit)break;
 }
 return result.slice(0,limit);
}
// Fallback values are the existing library chapter palette in xdr-light.css
// and business-reading-refinement.css; the mounted view passes its live tokens.
const libraryPalette={ground:'#111e2c',surface:'#152230',ink:'#d2e0ff',edge:'#90aee8'};
function documentCover(m,v,palette=libraryPalette){
 const kind=materialKind(m,v),content=m.type==='text'&&typeof v?.content==='string'?v.content.slice(0,6000):'';
 const key=JSON.stringify([kind,m.name,content,v?.label,palette]);if(covers.has(key))return covers.get(key);
 const landscape=kind==='PPT',w=landscape?960:600,h=landscape?540:800;
 const label={PDF:'PDF',PPT:'PPT',DOC:'DOC',XLS:'XLS',TEXT:'文字资料',IMAGE:'图片',FILE:'文件'}[kind];
 const clean=content.replace(/^\s{0,3}#{1,6}\s+/gm,'').replace(/\[([^\]]+)\]\([^)]*\)/g,'$1').replace(/[*_`]/g,'');
 const heading=content?clean.split('\n').find(x=>x.trim())||m.name:m.name;
 const titleLines=lines(heading,landscape?48:28,3),body=content?lines(clean.split('\n').slice(1).join('\n').trim(),46,15):[];
 const titleY=content?152:landscape?290:350,titleSize=content?30:34;
 const textLines=(rows,y,size,leading)=>rows.map((line,i)=>`<text x="56" y="${y+i*leading}" font-size="${size}">${xml(line)}</text>`).join('');
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="100%" height="100%" fill="${xml(palette.ground)}"/><rect x="20" y="20" width="${w-40}" height="${h-40}" fill="${xml(palette.surface)}" stroke="${xml(palette.edge)}" stroke-opacity=".19"/><g fill="${xml(palette.ink)}" font-family="Arial,PingFang SC,Microsoft YaHei,sans-serif"><text x="56" y="62" font-size="14" letter-spacing="3">NOOR</text><text x="${w-56}" y="62" text-anchor="end" font-size="14">${xml(label)}</text><path d="M56 84H${w-56}" stroke="${xml(palette.edge)}" stroke-opacity=".19"/>${content?'':`<path d="M58 126H112L142 156V226H58Z M112 126V156H142 M76 180H122 M76 198H116" fill="none" stroke="${xml(palette.ink)}" stroke-width="3"/>`}${textLines(titleLines,titleY,titleSize,titleSize*1.5)}${textLines(body,Math.max(260,titleY+titleLines.length*45+32),19,28)}<path d="M56 ${h-72}H${w-56}" stroke="${xml(palette.edge)}" stroke-opacity=".19"/><text x="56" y="${h-44}" font-size="12">${xml(v?.label||label)}</text>${content?`<text x="${w-56}" y="${h-44}" text-anchor="end" font-size="12">1</text>`:''}</g></svg>`;
 const result='data:image/svg+xml,'+encodeURIComponent(svg);covers.set(key,result);if(covers.size>128)covers.delete(covers.keys().next().value);return result;
}
function imageURL(value){
 if(typeof value!=='string'||!value)return '';
 if(/^data:image\/(?:png|jpeg|webp|gif|svg\+xml)[;,]/i.test(value)||value.startsWith('blob:'))return value;
 try{
  const base=new URL(globalThis.location?.href||'https://ethansilas.com/');
  const url=new URL(value,base);
  if(base.origin==='https://business.ethansilas.com'&&url.origin==='https://ethansilas.com')url.hostname=base.hostname;
  return url.origin===base.origin&&['https:','http:'].includes(url.protocol)?url.href:'';
 }catch{return '';}
}
export function materialPreview(m,v,palette){
 const a=v?.attachment;
 if(m.type==='image'){
  if(a?.fileId)return '/api/noor/files/'+encodeURIComponent(a.fileId)+'?preview=1';
  if(a?.base64&&/^image\/(png|jpeg|webp|gif)$/.test(a.mime))return `data:${a.mime};base64,${a.base64}`;
  const original=imageURL(v?.url);if(original)return original;
 }
 for(const value of [v?.previewImage,v?.thumbnailUrl,v?.thumbnail?.url,a?.thumbnailUrl,m.thumbnailUrl]){const url=imageURL(value);if(url)return url;}
 return documentCover(m,v,palette);
}
export function libraryLoopItems(d,q,paging=libraryPage(d,q),palette){
 const params=Object.fromEntries([...q].filter(([,value])=>value.trim()));delete params.selected;delete params.version;delete params.page;params.view='files';
 return paging.filtered.map(m=>{
  const v=paging.index.versions.get(m.id)?.get(m.currentVersionId);
  return {text:m.name,img:materialPreview(m,v,palette),link:'#/library?'+new URLSearchParams({...params,selected:m.id})};
 });
}
export function renderLibraryLoop(d,q,paging,{e}){
 const type=q.get('type')||'',project=q.get('project')||'';
 return `<section class="night-workspace night-library night-library-list library-loop" data-reference-text-motion="off" aria-label="资料列表">
  <div class="library-loop-tools"><form data-filter="library" role="search" aria-label="查找资料"><input type="hidden" name="view" value="files"><input type="hidden" name="type" value="${e(type)}"><label class="library-loop-search"><span class="sr-only">搜索资料</span><input type="search" name="q" value="${e(q.get('q')||'')}" placeholder="搜索资料" aria-label="搜索资料" autocomplete="off"></label><label class="library-loop-project"><span class="sr-only">关联项目</span><select name="project" aria-label="关联项目"><option value="">全部项目</option>${d.projects.map(p=>`<option value="${e(p.id)}" ${project===p.id?'selected':''}>${e(p.name)}</option>`).join('')}</select></label><button type="submit" class="outline-button">搜索</button></form></div>
  ${paging.total?`<div class="vloop"><div id="library-loop-list" class="vloop__scrolling-container" role="listbox" tabindex="0" aria-label="${e(names[type]||'全部资料')}，${paging.total} 份。上下方向键浏览，回车打开资料"><div class="vloop__scrolling-content"></div></div><div class="vloop__cadre" role="img" aria-label="资料封面"></div></div>`:'<div class="library-loop-empty"><p class="night-empty" role="status">暂无符合条件的资料，可调整类型、项目或关键词。</p></div>'}
 </section>`;
}
