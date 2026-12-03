import {attachmentKind,attachmentUrl,officeAttachmentFrame,signedAttachmentUrl} from './attachment-preview.js';
import {request} from './cloud-client.js';
import {decodeBytes} from './local-files.js';
import {renderNightMarkdown} from './night-markdown.js';
import {handoffJobId,projectHandoffLink} from './project-handoff.js';
import {agentName,projectRounds,roundName} from './project-rounds.js';

const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const stamp=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',dateStyle:'short',timeStyle:'short'});
const formatSize=bytes=>bytes<1024?`${bytes} B`:bytes<1024**2?`${(bytes/1024).toFixed(1)} KiB`:`${(bytes/1024**2).toFixed(1)} MiB`;
const unavailable='预览暂不可用，请下载文件后打开。';

export function artifactDetailRecord(data,q){
 const scope=q.get('scope')==='library'?'library':'output';
 const file=(scope==='library'?data.workspace?.materials:data.files)?.find(file=>file.id===q.get('selected'));
 const version=file?.versions.find(item=>item.id===(q.get('version')||file.currentVersionId))||file?.versions.find(item=>item.id===file.currentVersionId);
 if(!version)return null;

 const matches=item=>scope==='library'?item.materialId===file.id&&item.materialVersionId===version.id:item.fileId===file.id&&item.versionId===version.id;
 const job=data.agentWork?.jobs.find(job=>job.deliveries.some(matches));
 const delivery=job?.deliveries.find(matches);
 const source=scope==='output'&&data.workspace?.materials.find(item=>item.id===delivery?.materialId);
 const sourceVersion=source&&source.versions.find(item=>item.id===delivery.materialVersionId);
 const attachment=sourceVersion?.attachment||version.attachment;
 const boundProjects=[...new Set(data.workspace?.references.filter(ref=>ref.materialId===file.id&&ref.versionId===version.id).map(ref=>ref.projectId))];
 const projectId=file.projectId||job?.projectId||(boundProjects.length===1?boundProjects[0]:boundProjects.find(id=>id===q.get('project')));
 const project=data.projects.find(item=>item.id===projectId);
 const round=job?(projectRounds(data,projectId)?.rounds.findIndex(item=>item.assignments.some(assignment=>assignment.jobId===job.id))??-1)+1:0;
 const handoffId=round?'round:'+round:handoffJobId(data,scope==='library'?'materialId':'fileId',file.id);
 const handoff=(handoffId||data.workspace?.handoffs.some(item=>item.projectId===projectId))?projectHandoffLink(data,projectId,{jobId:handoffId}):'';
 const name=attachment?.name||file.name;
 const kind=attachmentKind({name,mime:attachment?.mime||({pdf:'application/pdf',text:'text/plain'})[file.type]});
 const content=sourceVersion?.content??version.content;
 const text=kind==='text'||kind==='markdown';
 const at=delivery?.at||version.at;
 const submittedBy=job?.agent;
 return {file,version,scope,project,round,handoff,name,kind,attachment,at,submittedBy,
  content:text?content:undefined,size:attachment?.size??(text&&typeof content==='string'?new TextEncoder().encode(content).length:undefined),
  pdfUrl:kind==='pdf'?version.url:undefined,imageUrl:file.type==='image'?version.url:version.previewImage};
}

export function artifactDetailMarkup(record,q,{returnHref,loading=false,error=false}){
 const back=returnHref?`<a class="artifact-reader-back" href="${escape(returnHref)}" data-detail-return>← 返回上一页</a>`:'';
 if(!record)return `<div class="artifact-reader">${back?`<nav aria-label="详情导航">${back}</nav>`:''}<h1 id="detail-page-title" tabindex="-1">文件与版本</h1><p role="status">${loading?'正在读取文件…':error?'文件暂不可读取。':'未找到文件。'}</p></div>`;
 const {file,version,scope,project,round,handoff,name,kind,attachment,at,submittedBy,content,size,pdfUrl,imageUrl}=record;
 const cloud=attachmentUrl(attachment);
 const download=cloud?`<a class="artifact-reader-download" href="${escape(cloud)}" download="${escape(name)}">下载文件</a>`:
  attachment||file.type==='text'||version.url?`<button type="button" class="artifact-reader-download" data-download="${escape(file.id)}" data-scope="${scope}" data-version="${escape(version.id)}" data-artifact-original-name>下载文件</button>`:'';
 const meta=[['所属项目',project?.name],['所属轮次',round?roundName(round):''],['提交智能体',submittedBy?agentName(submittedBy):''],
  ['文件大小',Number.isFinite(size)?formatSize(size):''],['提交时间',Number.isFinite(Date.parse(at))?stamp.format(new Date(at)):'']];
 const versions=file.versions.length>1?`<nav class="artifact-reader-versions" aria-label="文件版本">${[...file.versions].reverse().map(item=>{
  const params=new URLSearchParams(q);params.set('version',item.id);
  return `<a href="#/artifacts?${escape(params)}"${item.id===version.id?' aria-current="page"':''}>${escape(item.label)}</a>`;
 }).join('')}</nav>`:'';
 const text=kind==='text'||kind==='markdown';
 const inline=text&&typeof content==='string';
 const asyncPreview=!inline&&((kind!=='other'&&attachment)||pdfUrl||imageUrl);
 return `<article class="artifact-reader">
  <nav class="artifact-reader-nav" aria-label="详情导航">${back}${download}</nav>
  <header class="artifact-reader-header"><h1 id="detail-page-title" tabindex="-1">${escape(name)}</h1>
   <dl>${meta.filter(([,value])=>value).map(([label,value])=>`<div><dt>${label}</dt><dd>${escape(value)}</dd></div>`).join('')}</dl>${handoff}${versions}
  </header>
  <section class="artifact-reader-preview" aria-label="文件预览" data-artifact-preview="${escape(version.id)}">
   ${inline?textPreview(kind,content):`<p role="status">${asyncPreview?'正在载入预览…':unavailable}</p>`}
  </section>
 </article>`;
}

function textPreview(kind,content){
 return kind==='markdown'?renderNightMarkdown(content,{links:false}):`<pre class="artifact-reader-plain">${escape(content)}</pre>`;
}

export function mountArtifactPreview(host,record){
 const preview=host.querySelector('[data-artifact-preview]');
 const {attachment,kind,name,content,pdfUrl,imageUrl}=record;
 if(!preview||((kind==='markdown'||kind==='text')&&typeof content==='string'))return ()=>{};
 if(!attachment&&!pdfUrl&&!imageUrl)return ()=>{};
 const doc=host.ownerDocument,controller=new AbortController();
 const alive=()=>preview.isConnected&&!controller.signal.aborted;
 let objectUrl,timeout;
 const fail=()=>{
  clearTimeout(timeout);
  if(!alive())return;
  const status=doc.createElement('p');status.setAttribute('role','status');status.textContent=unavailable;
  preview.replaceChildren(status);
 };
 const fetchPreview=(url,options={})=>fetch(url,{credentials:'same-origin',cache:'no-store',signal:controller.signal,...options});
 const grant=path=>request(path.slice('/api/noor/'.length),{},{signal:controller.signal});
 const embed=(tag,src)=>{
  const element=doc.createElement(tag);
  if(tag==='video'){element.controls=true;element.playsInline=true;element.preload='metadata';}
  if(tag==='img')element.alt=name;
  if(tag==='iframe'){element.title=name;element.referrerPolicy='no-referrer';}
  element.src=src;
  return element;
 };
 async function render(){
  const cloud=attachmentUrl(attachment);
  let media;
  if(kind==='office'){
   media=await officeAttachmentFrame(doc,attachment,grant);
  }else if(kind==='text'||kind==='markdown'){
   if(!cloud)throw Error('preview unavailable');
   const response=await fetchPreview(cloud);
   if(!response.ok)throw Error('preview unavailable');
   const text=await response.text();
   clearTimeout(timeout);if(alive())preview.innerHTML=textPreview(kind,text);
   return;
  }else if(kind==='pdf'){
   if(doc.defaultView.navigator.pdfViewerEnabled===false)throw Error('preview unavailable');
   let src=pdfUrl;
   if(cloud){
    src=await signedAttachmentUrl(doc,attachment,grant);
    const head=await fetchPreview(src,{method:'HEAD'});
    if(!head.ok||head.headers.get('content-type')!=='application/pdf')throw Error('preview unavailable');
   }else if(attachment?.base64&&alive()){
    src=objectUrl=URL.createObjectURL(new Blob([decodeBytes(attachment.base64)],{type:'application/pdf'}));
   }
   if(!src)throw Error('preview unavailable');
   media=embed('iframe',src);
  }else if(kind==='image'||kind==='video'||imageUrl){
   let src=cloud?(cloud+(kind==='video'?'?view=letter':'?preview=1')):imageUrl;
   if(!src&&attachment?.base64&&alive()){
    src=objectUrl=URL.createObjectURL(new Blob([decodeBytes(attachment.base64)],{type:attachment.mime}));
   }
   if(!src)throw Error('preview unavailable');
   media=embed(kind==='video'?'video':'img',src);
  }else{fail();return;}
  if(!alive())return;
  media.addEventListener('error',fail,{once:true});
  media.addEventListener(media.tagName==='VIDEO'?'loadedmetadata':'load',()=>clearTimeout(timeout),{once:true});
  preview.replaceChildren(media);
 }
 timeout=setTimeout(()=>{fail();controller.abort();},15000);
 void render().catch(fail);
 return ()=>{controller.abort();clearTimeout(timeout);if(objectUrl)URL.revokeObjectURL(objectUrl);};
}
