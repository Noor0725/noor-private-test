import {attachmentUrl} from '../js/attachment-preview.js';

const loaders=new WeakMap();
const maxXmlBytes=12*1024*1024;
const decoder=new TextDecoder();

function documentEntry(bytes){
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const u16=offset=>view.getUint16(offset,true),u32=offset=>view.getUint32(offset,true);
 for(let end=bytes.length-22;end>=Math.max(0,bytes.length-65557);end--){
  if(u32(end)!==0x06054b50||end+22+u16(end+20)!==bytes.length)continue;
  const start=u32(end+16),limit=start+u32(end+12);
  if(limit>end)break;
  let offset=start;
  for(let index=0;index<u16(end+10)&&offset+46<=limit;index++){
   if(u32(offset)!==0x02014b50)break;
   const nameEnd=offset+46+u16(offset+28);
   if(nameEnd>limit)break;
   const name=decoder.decode(bytes.subarray(offset+46,nameEnd));
   if(name==='word/document.xml'){
    const size=u32(offset+24),local=u32(offset+42),method=u16(offset+10);
    if(!size||size>maxXmlBytes||local+30>start||u32(local)!==0x04034b50||(u16(offset+8)&1))break;
    const headerEnd=local+30+u16(local+26)+u16(local+28),dataEnd=headerEnd+u32(offset+20);
    if(dataEnd>start)break;
    return {compressed:bytes.subarray(headerEnd,dataEnd),size,method};
   }
   offset=nameEnd+u16(offset+30)+u16(offset+32);
  }
  break;
 }
 throw Error('Word 正文不可读取');
}

async function wordText(bytes){
 const {compressed,size,method}=documentEntry(bytes);
 const blob=new Blob([compressed]);
 let xml;
 if(method===0&&compressed.length===size)xml=await blob.text();
 else if(method===8){
  const reader=blob.stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const output=new Uint8Array(size);
  let offset=0;
  try{
   for(;;){
    const {value,done}=await reader.read();
    if(done)break;
    if(offset+value.length>size)throw Error('Word 正文长度无效');
    output.set(value,offset);offset+=value.length;
   }
  }finally{await reader.cancel().catch(()=>{});}
  if(offset!==size)throw Error('Word 正文长度无效');
  xml=decoder.decode(output);
 }else throw Error('不支持此 Word 容器');
 if(/<!DOCTYPE/i.test(xml))throw Error('Word 正文结构无效');
 const document=new DOMParser().parseFromString(xml,'application/xml');
 const namespace=document.documentElement.namespaceURI;
 const body=document.getElementsByTagNameNS(namespace,'body')[0];
 if(!body)throw Error('Word 正文不可读取');
 const paragraphs=Array.from(body.getElementsByTagNameNS(namespace,'p'),paragraph=>
  Array.from(paragraph.getElementsByTagNameNS(namespace,'*')).map(item=>{
   if(item.parentElement?.localName!=='r')return '';
   for(let parent=item.parentElement;parent&&parent!==paragraph;parent=parent.parentElement){
    if(['p','del','moveFrom'].includes(parent.localName))return '';
   }
   if(item.localName==='t')return item.textContent;
   return item.localName==='tab'?'\t':item.localName==='br'||item.localName==='cr'?'\n':'';
  }).join(''));
 const text=paragraphs.join('\n');
 if(!text.trim())throw Error('Word 正文为空');
 return text;
}

function node(doc,tag,text,className){
 const el=doc.createElement(tag);
 if(text!==undefined)el.textContent=text;
 if(className)el.className=className;
 return el;
}

function paperPanel(doc,label,record){
 const pane=node(doc,'section',undefined,'paper-comparison-sheet'),head=node(doc,'header');
 head.append(node(doc,'h4',label),node(doc,'p',record.name));
 const body=node(doc,'div',undefined,'paper-comparison-copy');
 body.tabIndex=0;body.setAttribute('role','region');body.setAttribute('aria-label',label);
 pane.append(head,body);
 const attachment=record.attachment,url=attachmentUrl(attachment);
 if(attachment){
  const link=node(doc,'a','下载','paper-download');
  link.download=attachment.name;
  if(url)link.href=url;
  else if(attachment.base64){
   link.href='#download';
   link.addEventListener('click',async event=>{
    event.preventDefault();
    const {downloadLocal}=await import('./letter-attachment.js');
    downloadLocal(attachment);
   });
  }else link.hidden=true;
  head.append(link);
 }else if(record.content){
  const button=node(doc,'button','下载','paper-download');button.type='button';
  button.addEventListener('click',()=>{
   const link=node(doc,'a');
   const objectUrl=URL.createObjectURL(new Blob([record.content],{type:'text/plain;charset=utf-8'}));
   link.href=objectUrl;link.download=/\.(?:txt|md|tex)$/i.test(record.name)?record.name:record.name+'.txt';
   doc.body.append(link);link.click();link.remove();
   setTimeout(()=>URL.revokeObjectURL(objectUrl),30000);
  });
  head.append(button);
 }
 const showText=text=>body.replaceChildren(node(doc,'p',text,'body-copy'));
 const unavailable=()=>body.replaceChildren(node(doc,'p','此文档暂无法在信纸中显示，请下载原件。','paper-preview-note'));
 if(record.content){showText(record.content);return {pane};}
 function load(){
  if(!url&&!attachment?.base64){unavailable();return;}
  if(/\.pdf$/i.test(attachment.name)||attachment.mime==='application/pdf'){
   if(!url||doc.defaultView.navigator.pdfViewerEnabled===false){unavailable();return;}
   const frame=node(doc,'iframe');frame.title=label;frame.referrerPolicy='no-referrer';
   frame.src=url+'?view=letter';
   frame.addEventListener('error',unavailable,{once:true});body.replaceChildren(frame);
   return;
  }
  body.textContent='正在读取正文…';
  (async()=>{
   let bytes;
   if(url){
    const response=await fetch(url,{credentials:'same-origin',cache:'no-store'});
    if(!response.ok)throw Error('正文读取失败');
    bytes=new Uint8Array(await response.arrayBuffer());
   }else bytes=Uint8Array.from(atob(attachment.base64),char=>char.charCodeAt(0));
   if(/\.docx$/i.test(attachment.name))showText(await wordText(bytes));
   else showText(decoder.decode(bytes));
  })().catch(unavailable);
 }
 return {pane,load};
}

export function paperComparison(doc,paper){
 const section=node(doc,'section',undefined,'paper-comparison');
 section.setAttribute('aria-label','论文原稿与降重稿对照');
 const original=paperPanel(doc,'选定终版原稿',paper.original),draft=paperPanel(doc,'写作狗降重稿',paper.draft);
 section.append(original.pane,draft.pane);
 loaders.set(section,()=>{original.load?.();draft.load?.();});
 return section;
}

export function loadPaperComparison(article){
 const section=article.querySelector('.paper-comparison');
 const load=loaders.get(section);
 if(load){loaders.delete(section);load();}
}
