import {escapeHtml as escape} from './markup.js';
// Build links from their destination and escaped label separately. Source HTML
// and image syntax never create elements or initiate remote resource requests.
function archiveLinks(source, render) {
 const opening = /(!?)\[([^\[\]\n]+)\]\(/g;
 let result = '', offset = 0, match;
 while ((match = opening.exec(source))) {
  if (source[match.index - 1] === '\\') continue;
  let end = opening.lastIndex, depth = 1;
  for (; end < source.length && depth; end++) {
   if (source[end] === '\\') end++;
   else if (source[end] === '(') depth++;
   else if (source[end] === ')') depth--;
  }
  if (depth) break;
  const destination = source.slice(opening.lastIndex, end - 1).trim();
  const parts = /^(?:<([^<>]+)>|(\S+?))(?:\s+(?:"[^"]*"|'[^']*'))?$/.exec(destination);
  const raw = (parts?.[1] || parts?.[2] || '').replace(/\\([()])/g, '$1');
  let href;
  if (!match[1] && raw && !/[\u0000-\u001f\u007f\\]/.test(raw)) {
   try {
    const url = new URL(raw, globalThis.location?.href || 'https://business.ethansilas.com/');
    if (['https:', 'http:', 'mailto:'].includes(url.protocol) && !url.username && !url.password) href = url.href;
   } catch { /* An invalid destination leaves a readable label. */ }
  }
  result += source.slice(offset, match.index) + render(match[2], href);
  offset = end;
  opening.lastIndex = end;
 }
 return result + source.slice(offset);
}
function inlineMarkdown(value, links = false) {
 const tokens = [];
 const protect = html => '\u0000' + (tokens.push(html) - 1) + '\u0000';
 const restore = text => text.replace(/\u0000(\d+)\u0000/g, (_, i) => tokens[i]);
 const emphasis = text => escape(text).replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>')
  .replace(/__([^_]+)__/g,'<strong>$1</strong>').replace(/\*([^*\n]+)\*/g,'<em>$1</em>');
 let text = value.replace(/\u0000/g,'\uFFFD').replace(/(`+)(.+?)\1/g, (_, fence, code) => protect('<code>' + escape(code) + '</code>'));
 if (links) text = archiveLinks(text, (label, href) => {
  const body = restore(emphasis(label));
  return protect(href ? `<a href="${escape(href)}" target="_blank" rel="noopener noreferrer">${body}<span aria-hidden="true" class="archive-link-mark">↗</span></a>` : body);
 });
 return restore(emphasis(text));
}
const scalar = '[+−-]?(?:\\d+(?:[,，]\\d{3})*(?:\\.\\d+)?|\\.\\d+)';
const numberCell = new RegExp('^' + scalar + '(?:\\s*[/：:]\\s*' + scalar + ')?\\s*[%％‰]?$');
function numericColumn(rows, column) {
 const values = rows.map(row => row[column] || '').filter(value => value && !/^[-–—]$/.test(value));
 return values.length > 0 && values.every(value => numberCell.test(value));
}
function tableCells(line){
 const text=line.trim(),cells=[];
 let cell='';
 for(let i=text.startsWith('|')?1:0;i<text.length;i++){
  if(text[i]==='\\' && ['|','\\'].includes(text[i+1]))cell+=text[++i];
  else if(text[i]==='|'){cells.push(cell.trim());cell='';if(i===text.length-1)return cells;}
  else cell+=text[i];
 }
 cells.push(cell.trim());
 return cells;
}
export function renderNightMarkdown(value,{archivePreview=false,links=archivePreview,afterSection}={}){
 const inline=text=>inlineMarkdown(text,links);
 const lines=String(value??'').replace(/\r\n?/g,'\n').split('\n'),out=[];
 let paragraph=[],items=[],listType='',code=null;
 let section='';
 const finishSection=()=>{if(afterSection&&section)out.push(afterSection(section));};
 const flushParagraph=()=>{if(paragraph.length){out.push(`<p>${paragraph.map(inline).join('<br>')}</p>`);paragraph=[];}};
 const flushList=()=>{if(items.length){out.push(`<${listType}>${items.map(item=>`<li>${inline(item)}</li>`).join('')}</${listType}>`);items=[];listType='';}};
 const flush=()=>{flushParagraph();flushList();};
 for(let i=0;i<lines.length;i++){
  const line=lines[i];
  if(/^\s*```/.test(line)){flush();if(code===null)code=[];else{out.push(`<pre><code>${escape(code.join('\n'))}</code></pre>`);code=null;}continue;}
  if(code!==null){code.push(line);continue;}
  if(!line.trim()){flush();continue;}
  if(line.includes('|') && lines[i+1]?.includes('|')){
   const headers=tableCells(line), ruler=tableCells(lines[i+1]);
   if(headers.length===ruler.length && ruler.every(cell=>/^:?-+:?$/.test(cell))){
    flush();i++;
    const rows=[];
    while(i+1<lines.length && lines[i+1].includes('|') && !/^\s*```/.test(lines[i+1]))rows.push(tableCells(lines[++i]));
    const numeric=headers.map((_,col)=>archivePreview && numericColumn(rows,col));
    const row=(tag,cells)=>'<tr>'+headers.map((_,col)=>{
     const marked=ruler[col].endsWith(':')?(ruler[col].startsWith(':')?'center':'right'):'left';
     let align=marked,extra='';
     if(archivePreview){
      align='left';
      if(tag==='td' && numeric[col]){
       align=marked==='center'?'center':'right';
       extra=' archive-number';
      }
     }
     return `<${tag} class="cell-${align}${extra}">${inline(cells[col]||'')}</${tag}>`;
    }).join('')+'</tr>';
    out.push('<div class="archive-table"><table><thead>'+row('th',headers)+'</thead><tbody>'+rows.map(cells=>row('td',cells)).join('')+'</tbody></table></div>');continue;
   }
  }
  const heading=/^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
  if(heading){
   flush();
   if(heading[1].length<=2){finishSection();section=heading[2];}
   const level=Math.min(heading[1].length+(archivePreview?0:2),6);
   out.push(`<h${level}>${inline(heading[2])}</h${level}>`);
   continue;
  }
  const item=/^\s*(?:([-+*])|\d+[.)])\s+(.+)$/.exec(line);
  if(item){flushParagraph();const type=item[1]?'ul':'ol';if(listType&&listType!==type)flushList();listType=type;items.push(item[2]);continue;}
  flushList();
  if(/^\s*>\s?/.test(line)){flushParagraph();out.push(`<blockquote><p>${inline(line.replace(/^\s*>\s?/,''))}</p></blockquote>`);continue;}
  if(/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)){flush();out.push('<hr>');continue;}
  paragraph.push(line);
 }
 flush();if(code!==null)out.push(`<pre><code>${escape(code.join('\n'))}</code></pre>`);
 finishSection();
 return `<article class="${archivePreview?'archive-document':'night-document'}" aria-label="格式化文字正文">${out.join('')}</article>`;
}
