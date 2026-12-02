import {renderNightMarkdown} from '../js/night-markdown.js';

function node(tag,text,className){
 const el=document.createElement(tag);
 if(text!=null)el.textContent=text;
 if(className)el.className=className;
 return el;
}
function localBlob(file){
 return new Blob([Uint8Array.from(atob(file.base64),c=>c.charCodeAt(0))],{type:file.mime});
}
export function downloadLocal(file){
 const url=URL.createObjectURL(localBlob(file)),a=node('a');
 a.href=url;a.download=file.name;document.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),30000);
}
export function attachmentKind(file){
 if(/\.(docx|pptx|xlsx)$/i.test(file.name))return 'office';
 if(file.mime==='application/pdf')return 'pdf';
 if(['image/jpeg','image/webp','image/png'].includes(file.mime))return 'image';
 if(file.mime==='video/mp4')return 'video';
 if(file.mime==='text/plain')return /\.md$/i.test(file.name)?'markdown':'text';
 return 'other';
}
const externalOrigin=origin=>origin==='https://business.ethansilas.com'||origin==='https://ethansilas.com';

export async function openAttachment(doc,file,opener,client){
 const old=doc.getElementById('letter-file-view');if(old?.open)old.close();
 const modal=node('dialog',null,'letter-file-view');modal.id='letter-file-view';
 modal.setAttribute('aria-labelledby','letter-file-name');
 const head=node('header'),info=node('div'),title=node('h2',file.name);title.id='letter-file-name';
 const kind=attachmentKind(file),format=file.name.split('.').at(-1).toUpperCase();
 info.append(title,node('small',format+' · '+new Intl.NumberFormat('zh-CN').format(file.size)+' 字节','attachment-size'));
 const close=node('button','关闭');close.type='button';close.autofocus=true;
 const tools=node('div',null,'file-view-actions'),download=node('a','下载原件');
 const cloud=file.fileId&&'/api/noor/files/'+encodeURIComponent(file.fileId);
 if(cloud||file.base64){
  download.download=file.name;download.href=cloud||'#download';
  if(!cloud)download.addEventListener('click',e=>{e.preventDefault();downloadLocal(file);});
  tools.append(download);
 }
 tools.append(close);head.append(info,tools);
 const content=node('div',null,'file-view-content');modal.append(head,content);doc.body.append(modal);
 const controller=new AbortController();let objectUrl,timer;
 const message=text=>{const p=node('p',text,'file-view-message');p.setAttribute('role','status');content.replaceChildren(p);};
 function unavailable(){message('此文件暂时无法在网页内显示。可下载原件后打开。');}
 close.addEventListener('click',()=>modal.close());
 modal.addEventListener('click',e=>{if(e.target===modal&&e.clientX<modal.getBoundingClientRect().left)modal.close();});
 modal.addEventListener('close',()=>{
  controller.abort();clearTimeout(timer);
  content.querySelector('video')?.pause();modal.remove();
  if(objectUrl)URL.revokeObjectURL(objectUrl);
  if(opener.isConnected)opener.focus({preventScroll:true});
  else [...doc.querySelectorAll('article:not([hidden]) [data-attachment-name]')].find(el=>el.dataset.attachmentName===file.name)?.focus({preventScroll:true});
 },{once:true});
 modal.showModal();
 try{
  if(kind==='office'){
   if(!cloud||!externalOrigin(doc.location.origin)){message('本地文件无法由在线预览器读取。可下载原件后打开。');return;}
   message('正在打开文档…');
   const grant=await client.request(cloud+'/office-preview',{method:'POST',body:'{}'});
   if(!modal.open)return;
   const source=new URL(grant.url);
   if(source.origin!==doc.location.origin||!source.pathname.startsWith('/api/noor/letter-preview/office/'))throw Error('invalid link');
   const viewer=new URL('https://view.officeapps.live.com/op/embed.aspx');viewer.searchParams.set('src',source.href);
   const frame=node('iframe');frame.title=file.name;frame.referrerPolicy='no-referrer';
   frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-forms allow-presentation');
   frame.addEventListener('error',unavailable,{once:true});frame.src=viewer.href;
   const fallback=node('p','若在线预览器未能显示内容，可下载原件后打开。','file-view-message');
   content.replaceChildren(frame);
   // A cross-origin viewer may return an error document without an iframe error.
   timer=setTimeout(()=>{if(modal.open&&frame.isConnected)content.append(fallback);},9000);
   return;
  }
  if(kind==='other'){unavailable();return;}
  let url=cloud;
  if(!url&&file.base64){objectUrl=URL.createObjectURL(localBlob(file));url=objectUrl;}
  if(!url){message('正在读取原件，稍后可重新预览。');return;}
  if(kind==='markdown'||kind==='text'){
   message('正在读取原文…');
   const response=await fetch(url,{credentials:'same-origin',cache:'no-store',signal:controller.signal});
   if(!response.ok)throw Error('unavailable');
   const text=await response.text();if(!modal.open)return;
   if(kind==='markdown'){
    const parsed=new DOMParser().parseFromString(renderNightMarkdown(text),'text/html');content.replaceChildren(parsed.body.firstElementChild);
   }else{const pre=node('pre',text,'file-source');content.replaceChildren(pre);}
   return;
  }
  const src=cloud?url+'?view=letter':url;
  if(cloud){
   const head=await fetch(src,{method:'HEAD',credentials:'same-origin',cache:'no-store',signal:controller.signal});
   if(!head.ok||head.headers.get('content-type')?.split(';')[0]!==file.mime)throw Error('unavailable');
  }
  if(!modal.open)return;
  let media;
  if(kind==='image'){media=node('img');media.alt=file.name;media.decoding='async';}
  else if(kind==='video'){media=node('video');media.controls=true;media.playsInline=true;media.preload='metadata';}
  else{
   if(doc.defaultView.navigator.pdfViewerEnabled===false){unavailable();return;}
   media=node('iframe');media.title=file.name;media.referrerPolicy='no-referrer';
  }
  media.addEventListener('error',unavailable,{once:true});media.src=src;content.replaceChildren(media);
 }catch(error){if(modal.open&&!controller.signal.aborted)unavailable();}
}
