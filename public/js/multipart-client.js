import {restrictedOffice,RESTRICTED_MIME,PART_BYTES,MAX_MULTIPART_FILE_BYTES} from './local-files.js';
class PartError extends Error{constructor(status,message){super(message);this.status=status;}}
const digest=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function call(path,body,{signal,headers={},fetcher=fetch,retry=2}={}){
 for(let attempt=0;;attempt++){
  try{signal?.throwIfAborted();const r=await fetcher('/api/noor/uploads/'+path,{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'X-Noor-Request':'1','Content-Type':'application/json',...headers},body:body instanceof Uint8Array?body:JSON.stringify(body),signal});let result;try{result=await r.json();}catch{throw new PartError(503,'服务响应不完整');}if(!r.ok)throw new PartError(r.status,result.error||'分片上传失败');return result;}
  catch(e){if(signal?.aborted)throw signal.reason;const retryable=!e.status||[429,502,503,504].includes(e.status)||(e.status===409&&/忙/.test(e.message));if(attempt>=retry||!retryable)throw e;await sleep(100*2**attempt);}
 }
}
// Browser memory is bounded by one or two 5 MiB slices, plus fetch/WebCrypto overhead.
// Re-selecting a file verifies hashes of existing parts; name/size alone never skip bytes.
export async function multipartUpload(file,uploadId,{concurrency=1,signal,onProgress=()=>{},fetcher=fetch}={}){
 if(![1,2].includes(concurrency))throw Error('分片并发仅支持 1 或 2');
 const restricted=restrictedOffice(file?.name);
 if(!file||file.size<1||file.size>MAX_MULTIPART_FILE_BYTES||(!restricted&&(!/^.+\.pdf$/i.test(file.name)||!['','application/pdf'].includes(file.type))))throw Error('分片候选支持不超过 50 MiB 的 PDF / 受限 PPTX / DOCX');
 let started=false,completed=false,next=0,done=0,failure;
 const control=new AbortController(),abort=()=>control.abort(signal.reason||new DOMException('已取消','AbortError'));
 if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});
 const send=(path,body,extra={})=>call(path,body,{fetcher,signal:control.signal,...extra});
 try{
  // A failed/unknown start may already have reserved capacity. Cancellation uses the same ID.
  started=true;
  const session=await send('start',{uploadId,name:file.name,mime:restricted?RESTRICTED_MIME:'application/pdf',size:file.size,...(restricted?{restricted:true}:{})});
  const alreadyReady=session.status==='ready';
  if(!alreadyReady&&session.status!=='uploading')throw Error('上传会话为 '+session.status+'；请取消回收后重新选择文件');
  const ready=new Map(session.parts.map(p=>[p.part_number,p])),total=Math.ceil(file.size/PART_BYTES);
  const work=async()=>{while(!control.signal.aborted){const index=next++;if(index>=total)return;try{
    const bytes=new Uint8Array(await file.slice(index*PART_BYTES,Math.min(file.size,(index+1)*PART_BYTES)).arrayBuffer());control.signal.throwIfAborted();const sha=await digest(bytes),prior=ready.get(index+1);
    if(prior){if(prior.sha256!==sha||prior.size!==bytes.length)throw Error('同名文件内容已变化；请取消旧上传并重新选择');}
    else await send(uploadId+'/parts/'+(index+1),bytes,{headers:{'Content-Type':'application/octet-stream','X-Part-Sha256':sha}});
    done+=bytes.length;onProgress({stage:'uploading',loaded:done,total:file.size,parts:total});
   }catch(e){failure??=e;control.abort(e);return;}}};
  await Promise.all(Array.from({length:concurrency},work));if(failure)throw failure;control.signal.throwIfAborted();
  onProgress({stage:'verifying',loaded:done,total:file.size});
  const result=alreadyReady?session:await send(uploadId+'/complete',{});completed=true;return {attachment:result.attachment};
 }catch(e){
  if(signal?.aborted&&started&&!completed){
   // In-flight part requests have settled; cancellation is separate from their aborted signal.
   try{const r=await call(uploadId+'/cancel',{},{fetcher});if(r.status==='aborted'){const cancelled=new Error('上传已取消，未提交分片与预留容量已回收');cancelled.cancelled=true;throw cancelled;}}
   catch(cleanup){if(cleanup.cancelled)throw cleanup;if(cleanup.status===404){const cancelled=new Error('已取消，未建立上传记录');cancelled.cancelled=true;throw cancelled;}throw Error('取消尚未确认，请保留此表单重试取消；文件不会自动加入资料库');}
  }
  throw e;
 }finally{signal?.removeEventListener('abort',abort);}
}
export async function cancelMultipart(uploadId){return call(uploadId+'/cancel',{});}
