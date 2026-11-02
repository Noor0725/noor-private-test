import {createHash} from 'node:crypto';
import {PART_BYTES,verifyPdfStream} from './pdf-stream.mjs';
import {MAX_CLOUD_PDF_BYTES,MAX_CLOUD_FILES_BYTES,RESTRICTED_MIME,restrictedOffice} from '../../public/js/local-files.js';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/,SHA=/^[a-f0-9]{64}$/;
const LEASE=120000,STALE_AFTER=24*60*60*1000;
class UploadError extends Error{constructor(status,message){super(message);this.status=status;}}
const check=(yes,status,message)=>{if(!yes)throw new UploadError(status,message);};
const q=(db,sql,...args)=>db.prepare(sql).bind(...args);
const hash=b=>createHash('sha256').update(b).digest('hex');
const response=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','Vary':'Cookie','X-Content-Type-Options':'nosniff'}});
const fields=(x,keys)=>check(x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&Object.keys(x).every(k=>keys.includes(k)),400,'上传字段无效');
async function bytesOf(request,max,exact){
 check(request.body,400,'上传内容为空');const declared=request.headers.get('content-length');if(declared)check(Number(declared)<=max,413,'分片超过上限');
 // One fixed bounded buffer; no chunks array or whole-file copy.
 const bytes=new Uint8Array(exact??max);let used=0;const reader=request.body.getReader();
 try{for(;;){const {value,done}=await reader.read();if(done)break;check(used+value.byteLength<=bytes.length,413,'分片超过上限');bytes.set(value,used);used+=value.byteLength;}}
 catch(e){await reader.cancel().catch(()=>{});throw e;}
 check(exact===undefined||used===exact,400,'分片大小不符');return bytes.subarray(0,used);
}
async function body(request){try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await bytesOf(request,2048)));}catch(e){if(e instanceof UploadError)throw e;throw new UploadError(400,'上传 JSON 无效');}}
async function session(db,owner,id){check(UUID.test(id),404,'上传不存在');const row=await q(db,'SELECT * FROM noor_uploads WHERE owner_id=? AND upload_id=?',owner,id).first();check(row,404,'上传不存在');return row;}
const attachment=r=>({fileId:r.file_id,name:r.name,mime:r.mime,size:r.size,sha256:r.sha256});
async function status(db,row){const parts=(await q(db,'SELECT part_number,size,sha256,etag FROM noor_upload_parts WHERE owner_id=? AND upload_id=? AND status=\'ready\' ORDER BY part_number',row.owner_id,row.upload_id).all()).results;
 const file=row.status==='ready'?await q(db,'SELECT * FROM noor_files WHERE owner_id=? AND file_id=? AND status=\'ready\'',row.owner_id,'f_'+row.upload_id).first():null;
 return {uploadId:row.upload_id,status:row.status,partBytes:PART_BYTES,parts,...(file?{attachment:attachment(file)}:{})};}
async function start(request,env,owner,appendOnly=false){
 const p=await body(request);fields(p,p.restricted===true?['uploadId','name','mime','size','restricted']:['uploadId','name','mime','size']);
 const restricted=p.restricted===true&&restrictedOffice(p.name)&&p.mime===RESTRICTED_MIME;
 check(UUID.test(p.uploadId)&&typeof p.name==='string'&&p.name.length<=160&&!/[\\/\x00-\x1f]/.test(p.name)&&(restricted||(!p.restricted&&/\.pdf$/i.test(p.name)&&p.mime==='application/pdf')),400,'分片候选仅支持 PDF 或明确选择的受限 PPTX/DOCX');
 check(Number.isSafeInteger(p.size)&&p.size>0&&p.size<=MAX_CLOUD_PDF_BYTES,413,'文件超过本地候选 50 MiB 上限');
 const {DB:db,BUCKET:bucket}=env,existing=await q(db,'SELECT * FROM noor_uploads WHERE owner_id=? AND upload_id=?',owner,p.uploadId).first();
 if(existing){check(!appendOnly||existing.object_key.startsWith(hash(owner)+'/public/'),409,'公开上传不能接管已有文件');check(existing.name===p.name&&existing.mime===p.mime&&existing.size===p.size,409,'上传标识内容冲突');await q(db,"UPDATE noor_uploads SET lock_until=? WHERE owner_id=? AND upload_id=? AND status='uploading'",Date.now()+STALE_AFTER,owner,p.uploadId).run();return response(await status(db,existing));}
 const key=hash(owner)+(appendOnly?'/public/multipart/':'/multipart/')+p.uploadId,t=new Date().toISOString(),lock=crypto.randomUUID(),file='f_'+p.uploadId;
 const result=await db.batch([
  q(db,"INSERT OR IGNORE INTO noor_uploads(owner_id,upload_id,object_key,name,mime,size,parts,status,lock_id,lock_until,created_at) SELECT ?,?,?,?,?,?,?,'preparing',?,?,? WHERE NOT EXISTS(SELECT 1 FROM noor_files WHERE owner_id=? AND file_id=?) AND (SELECT COALESCE(SUM(size),0) FROM noor_files WHERE owner_id=?) + ? <= ?",owner,p.uploadId,key,p.name,p.mime,p.size,Math.ceil(p.size/PART_BYTES),lock,Date.now()+LEASE,t,owner,file,owner,p.size,MAX_CLOUD_FILES_BYTES),
  q(db,"INSERT OR IGNORE INTO noor_files(owner_id,file_id,object_key,name,mime,size,sha256,status,created_at) SELECT ?,?,?,?,?,?,?,'pending',? WHERE EXISTS(SELECT 1 FROM noor_uploads WHERE owner_id=? AND upload_id=? AND lock_id=?)",owner,file,key,p.name,p.mime,p.size,'0'.repeat(64),t,owner,p.uploadId,lock)
 ]);
 if(!result[0].meta.changes){const same=await q(db,'SELECT * FROM noor_uploads WHERE owner_id=? AND upload_id=?',owner,p.uploadId).first();if(same){check(same.name===p.name&&same.size===p.size&&same.mime===p.mime,409,'上传标识内容冲突');return response(await status(db,same));}throw new UploadError(413,'候选容量不足或上传标识已被使用');}
 let created;
 try{created=await bucket.createMultipartUpload(key,{httpMetadata:{contentType:p.mime}});
  const saved=await q(db,"UPDATE noor_uploads SET r2_id=?,status='uploading',lock_id=NULL,lock_until=? WHERE owner_id=? AND upload_id=? AND status='preparing' AND lock_id=?",created.uploadId,Date.now()+STALE_AFTER,owner,p.uploadId,lock).run();
  if(!saved.meta.changes){await created.abort();throw new UploadError(409,'上传已取消');}
 }catch(e){if(created)await created.abort().catch(()=>{});throw e;}
 return response(await status(db,await session(db,owner,p.uploadId)));
}
async function part(request,env,owner,id,number){
 const db=env.DB,row=await session(db,owner,id),n=Number(number);check(row.status==='uploading',409,'上传不在接收分片状态');
 check(/^[1-9][0-9]*$/.test(number)&&Number.isInteger(n)&&n<=row.parts,400,'分片序号无效');
 await q(db,"UPDATE noor_uploads SET lock_until=? WHERE owner_id=? AND upload_id=? AND status='uploading'",Date.now()+STALE_AFTER,owner,id).run();
 const size=n===row.parts?row.size-(n-1)*PART_BYTES:PART_BYTES,expected=request.headers.get('x-part-sha256');check(SHA.test(expected||''),400,'分片摘要无效');
 const bytes=await bytesOf(request,PART_BYTES,size);check(hash(bytes)===expected,400,'分片摘要不符');
 await q(db,"INSERT OR IGNORE INTO noor_upload_parts(owner_id,upload_id,part_number,size,sha256,status) SELECT ?,?,?,?,?,'pending' WHERE EXISTS(SELECT 1 FROM noor_uploads WHERE owner_id=? AND upload_id=? AND status='uploading')",owner,id,n,size,expected,owner,id).run();
 let record=await q(db,'SELECT * FROM noor_upload_parts WHERE owner_id=? AND upload_id=? AND part_number=?',owner,id,n).first();
 check(record,409,'上传状态已变化');check(record.sha256===expected&&record.size===size,409,'同序分片内容冲突');
 if(record.status==='ready')return response({partNumber:n,etag:record.etag,replayed:true});
 const token=crypto.randomUUID(),now=Date.now();
 const claim=await q(db,"UPDATE noor_upload_parts SET status='writing',lock_id=?,lock_until=? WHERE owner_id=? AND upload_id=? AND part_number=? AND (status='pending' OR (status='writing' AND lock_until<?)) AND EXISTS(SELECT 1 FROM noor_uploads WHERE owner_id=? AND upload_id=? AND status='uploading')",token,now+LEASE,owner,id,n,now,owner,id).run();
 check(claim.meta.changes,409,'分片忙，请稍后重试');
 try{const result=await env.BUCKET.resumeMultipartUpload(row.object_key,row.r2_id).uploadPart(n,bytes);
  const saved=await q(db,"UPDATE noor_upload_parts SET status='ready',etag=?,lock_id=NULL,lock_until=0 WHERE owner_id=? AND upload_id=? AND part_number=? AND lock_id=? AND EXISTS(SELECT 1 FROM noor_uploads WHERE owner_id=? AND upload_id=? AND status='uploading')",result.etag,owner,id,n,token,owner,id).run();
  check(saved.meta.changes,409,'上传状态已变化');return response({partNumber:n,etag:result.etag,replayed:false});
 }catch(e){await q(db,"UPDATE noor_upload_parts SET status='pending',lock_id=NULL,lock_until=0 WHERE owner_id=? AND upload_id=? AND part_number=? AND lock_id=?",owner,id,n,token).run();throw e;}
}
async function complete(env,owner,id){
 const db=env.DB,row=await session(db,owner,id);if(row.status==='ready')return response(await status(db,row));
 const token=crypto.randomUUID(),now=Date.now();
 const claim=await q(db,"UPDATE noor_uploads SET status='completing',lock_id=?,lock_until=? WHERE owner_id=? AND upload_id=? AND (status='uploading' OR (status='completing' AND lock_until<?)) AND (SELECT COUNT(*) FROM noor_upload_parts WHERE owner_id=? AND upload_id=? AND status='ready')=parts",token,now+LEASE,owner,id,now,owner,id).run();
 check(claim.meta.changes,409,'分片尚未齐全或提交忙');
 try{const parts=(await q(db,"SELECT part_number,etag,sha256,size FROM noor_upload_parts WHERE owner_id=? AND upload_id=? ORDER BY part_number",owner,id).all()).results;
  let object=await env.BUCKET.get(row.object_key);
  if(!object){await env.BUCKET.resumeMultipartUpload(row.object_key,row.r2_id).complete(parts.map(p=>({partNumber:p.part_number,etag:p.etag})));object=await env.BUCKET.get(row.object_key);}
  check(object,503,'已提交文件暂不可读取，请重试');
  let sha;try{sha=await verifyPdfStream(object.body,row.size,parts,row.mime===RESTRICTED_MIME);}catch(e){await q(db,"UPDATE noor_uploads SET status='failed',lock_id=NULL,lock_until=0 WHERE owner_id=? AND upload_id=? AND lock_id=?",owner,id,token).run();throw new UploadError(400,e.message);}
  const changes=await db.batch([
   q(db,"UPDATE noor_files SET sha256=?,status='ready' WHERE owner_id=? AND file_id=? AND status='pending' AND EXISTS(SELECT 1 FROM noor_uploads WHERE owner_id=? AND upload_id=? AND status='completing' AND lock_id=?)",sha,owner,'f_'+id,owner,id,token),
   q(db,"UPDATE noor_uploads SET status='ready',lock_id=NULL,lock_until=0 WHERE owner_id=? AND upload_id=? AND lock_id=? AND EXISTS(SELECT 1 FROM noor_files WHERE owner_id=? AND file_id=? AND status='ready')",owner,id,token,owner,'f_'+id)
  ]);check(changes[1].meta.changes,409,'提交状态已变化');return response(await status(db,await session(db,owner,id)));
 }catch(e){await q(db,"UPDATE noor_uploads SET status='uploading',lock_id=NULL,lock_until=0 WHERE owner_id=? AND upload_id=? AND status='completing' AND lock_id=?",owner,id,token).run();throw e;}
}
async function cancel(env,owner,id){
 const db=env.DB;check(UUID.test(id),404,'上传不存在');
 let row=await q(db,'SELECT * FROM noor_uploads WHERE owner_id=? AND upload_id=?',owner,id).first();
 if(!row){
  // Cancellation may overtake a start whose response was aborted or lost. Keep
  // an owner-scoped tombstone so that delayed start cannot reserve bytes later.
  const file=await q(db,'SELECT file_id FROM noor_files WHERE owner_id=? AND file_id=?',owner,'f_'+id).first();check(!file,409,'已有文件不能通过分片取消删除');
  await q(db,"INSERT OR IGNORE INTO noor_uploads(owner_id,upload_id,object_key,name,mime,size,parts,status,lock_until,created_at) VALUES(?,?,?,'cancelled','application/octet-stream',0,0,'aborted',0,?)",owner,id,hash(owner)+'/multipart/'+id,new Date().toISOString()).run();
  row=await session(db,owner,id);
 }
 if(row.status==='aborted')return response({uploadId:id,status:'aborted'});
 check(row.status!=='ready',409,'文件已提交，取消不会删除已保存文件');
 const claim=await q(db,"UPDATE noor_uploads SET status='cancelling',lock_id=NULL,lock_until=0 WHERE owner_id=? AND upload_id=? AND status IN ('preparing','uploading','failed','cancelling')",owner,id).run();check(claim.meta.changes,409,'文件正在提交，稍后核对结果');
 // A failed structural check can follow a successful R2 completion. Its private
 // object must be reclaimed without requiring a now-completed multipart session.
 const object=await env.BUCKET.get(row.object_key);
 if(object)await object.body.cancel?.();
 else if(row.r2_id)await env.BUCKET.resumeMultipartUpload(row.object_key,row.r2_id).abort();
 await env.BUCKET.delete(row.object_key);
 await db.batch([
  q(db,"DELETE FROM noor_upload_parts WHERE owner_id=? AND upload_id=? AND EXISTS(SELECT 1 FROM noor_uploads WHERE owner_id=? AND upload_id=? AND status='cancelling')",owner,id,owner,id),
  q(db,"DELETE FROM noor_files WHERE owner_id=? AND file_id=? AND status='pending' AND EXISTS(SELECT 1 FROM noor_uploads WHERE owner_id=? AND upload_id=? AND status='cancelling')",owner,'f_'+id,owner,id),
  q(db,"UPDATE noor_uploads SET status='aborted' WHERE owner_id=? AND upload_id=? AND status='cancelling'",owner,id)
 ]);return response({uploadId:id,status:'aborted'});
}
async function reclaim(env,owner){
 const cutoff=new Date(Date.now()-STALE_AFTER).toISOString();
 const rows=(await q(env.DB,"SELECT upload_id FROM noor_uploads WHERE owner_id=? AND created_at<? AND lock_until<? AND status IN ('preparing','uploading','failed','cancelling') LIMIT 20",owner,cutoff,Date.now()).all()).results;
 let reclaimed=0,failed=0;for(const r of rows){try{await cancel(env,owner,r.upload_id);reclaimed++;}catch{failed++;}}
 return response({reclaimed,failed,limit:20});
}
export async function handleMultipart(request,env,owner,path,{appendOnly=false}={}){
 try{check(typeof owner==='string'&&owner.length>0&&owner.length<256,401,'请登录');const url=new URL(request.url);
  check(request.method==='GET'||request.method==='POST',405,'方法不支持');
  if(request.method==='POST')check(request.headers.get('origin')===url.origin&&request.headers.get('x-noor-request')==='1'&&request.headers.get('sec-fetch-site')!=='cross-site',403,'跨来源写入已拒绝');
  if(path==='uploads/start'&&request.method==='POST')return await start(request,env,owner,appendOnly);
  if(path==='uploads/reclaim'&&request.method==='POST'){fields(await body(request),[]);return await reclaim(env,owner);}
  const match=path.match(/^uploads\/([^/]+)(?:\/(complete|cancel|parts\/([0-9]+)))?$/);check(match,404,'上传接口不存在');
  const [,id,action,n]=match;
  if(appendOnly){check(action!=='cancel',403,'公开上传不提供删除或回收');const row=await session(env.DB,owner,id);check(row.object_key.startsWith(hash(owner)+'/public/'),403,'公开上传不能接管已有文件');}
  if(!action&&request.method==='GET')return response(await status(env.DB,await session(env.DB,owner,id)));
  check(request.method==='POST',405,'方法不支持');
  if(n)return await part(request,env,owner,id,n);
  const payload=await body(request);fields(payload,[]);
  if(action==='complete')return await complete(env,owner,id);
  if(action==='cancel')return await cancel(env,owner,id);
  throw new UploadError(404,'上传接口不存在');
 }catch(e){return response({error:e instanceof UploadError?e.message:'上传暂未完成；保留标识重试，不会绑定未完成文件'},e instanceof UploadError?e.status:503);}
}
