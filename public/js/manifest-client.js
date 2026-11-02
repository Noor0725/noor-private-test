import {MANIFEST_MAGIC,MAX_MANIFEST_BYTES,MAX_CONTAINER_BYTES,validateManifest,buildManifest} from './manifest-format.js';
import {hashBlob} from './sha256-stream.js';
export async function parseManifestFile(file,onProgress=()=>{}){
 if(!file||file.size>MAX_CONTAINER_BYTES)throw Error('分文件备份超过 102 MiB');const prefix=new Uint8Array(await file.slice(0,MANIFEST_MAGIC.length+4).arrayBuffer());if(prefix.length!==MANIFEST_MAGIC.length+4||new TextDecoder().decode(prefix.subarray(0,MANIFEST_MAGIC.length))!==MANIFEST_MAGIC)throw Error('分文件备份标识无效');
 const length=new DataView(prefix.buffer).getUint32(MANIFEST_MAGIC.length);if(!length||length>MAX_MANIFEST_BYTES)throw Error('备份清单超过 2 MiB');let value;try{value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await file.slice(prefix.length,prefix.length+length).arrayBuffer()));}catch{throw Error('备份清单损坏');}validateManifest(value);
 let offset=prefix.length+length;const files=value.files.map(a=>{const v={...a,offset};offset+=a.size;return v;});if(offset!==file.size)throw Error('备份被截断或存在多余字节');
 let n=0;for(const a of files){onProgress(`正在校验 ${++n} / ${files.length}：${a.name}`);if(await hashBlob(file.slice(a.offset,a.offset+a.size))!==a.sha256)throw Error('备份文件摘要不符：'+a.name);}
 onProgress('全部文件校验通过，尚未替换工作区');return {...value,file,entries:files};
}
export async function requestStreamBackup(revision,request){const snapshot=await request('backup',{expectedRevision:revision});buildManifest(snapshot.data);return {receiptId:snapshot.receiptId,revision:snapshot.revision,url:'/api/noor/backup-stream/'+snapshot.receiptId};}
export async function restoreManifest(preview,request,uploadFile){
 if(!preview.downloaded||!preview.confirmed||!preview.receiptId)throw Error('请先保存当前备份并明确确认');const backup=preview.backup,data=structuredClone(backup.data);validateManifest({format:backup.format,version:backup.version,data:backup.data,files:backup.files});
 preview.uploadIds??={};for(const a of backup.entries){
  const existing=await request('files/lookup',{name:a.name,mime:a.mime,size:a.size,sha256:a.sha256});let attachment=existing.attachment;
  if(!attachment){const uploadId=preview.uploadIds[a.fileId]??=crypto.randomUUID();const part=new File([backup.file.slice(a.offset,a.offset+a.size)],a.name,{type:a.mime});attachment=(await uploadFile(part,uploadId)).attachment;}
  if(attachment.name!==a.name||attachment.mime!==a.mime||attachment.size!==a.size||attachment.sha256!==a.sha256)throw Error('恢复文件校验不符，工作区尚未替换');
  for(const m of data.workspace.materials)for(const v of m.versions)if(v.attachment?.fileId===a.fileId)v.attachment=attachment;
 }
 preview.operationId??=crypto.randomUUID();return request('restore',{operationId:preview.operationId,expectedRevision:preview.expectedRevision,data,receiptId:preview.receiptId,confirmed:true});
}
