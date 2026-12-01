const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Markdown is rendered from escaped text with a small fixed tag vocabulary.
// Raw HTML and image syntax never create elements or remote resource requests.
function inlineMarkdown(value){
 const tokens=[];
 let text=escape(value).replace(/`([^`]+)`/g,(_,code)=>{tokens.push(`<code>${code}</code>`);return `\u0000${tokens.length-1}\u0000`;});
 text=text.replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/__([^_]+)__/g,'<strong>$1</strong>').replace(/\*([^*\n]+)\*/g,'<em>$1</em>');
 return text.replace(/\u0000(\d+)\u0000/g,(_,i)=>tokens[Number(i)]||'');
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
export function renderNightMarkdown(value){
 const lines=String(value??'').replace(/\r\n?/g,'\n').split('\n'),out=[];
 let paragraph=[],items=[],listType='',code=null;
 const flushParagraph=()=>{if(paragraph.length){out.push(`<p>${paragraph.map(inlineMarkdown).join('<br>')}</p>`);paragraph=[];}};
 const flushList=()=>{if(items.length){out.push(`<${listType}>${items.map(item=>`<li>${inlineMarkdown(item)}</li>`).join('')}</${listType}>`);items=[];listType='';}};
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
    const row=(tag,cells)=>'<tr>'+headers.map((_,col)=>{
     const align=ruler[col].endsWith(':')?(ruler[col].startsWith(':')?'center':'right'):'left';
     return `<${tag} class="cell-${align}">${inlineMarkdown(cells[col]||'')}</${tag}>`;
    }).join('')+'</tr>';
    const body=[];
    while(i+1<lines.length && lines[i+1].includes('|') && !/^\s*```/.test(lines[i+1]))body.push(row('td',tableCells(lines[++i])));
    out.push('<div class="archive-table"><table><thead>'+row('th',headers)+'</thead><tbody>'+body.join('')+'</tbody></table></div>');continue;
   }
  }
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
