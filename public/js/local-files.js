// Browser-local attachments. No paths, fetch, uploads, iframe or active document preview.
export const MAX_FILE_BYTES=5*1024*1024,MAX_FILES_BYTES=20*1024*1024,MAX_WORKSPACE_BYTES=1024*1024;
export const PART_BYTES=5*1024*1024;
export const MAX_MULTIPART_FILE_BYTES=50*1024*1024,MAX_CLOUD_FILES_BYTES=100*1024*1024;
export const RESTRICTED_MIME='application/octet-stream';
export function restrictedOffice(name){return typeof name==='string'&&/\.(pptx|docx|xlsx)$/i.test(name);}
const officeMime={docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'};
const codeExtensions=new Set('js mjs cjs ts tsx jsx py ipynb json yaml yml css sh bash sql c h cpp hpp java rs go swift kt rb toml ini conf xml csv log'.split(' '));
export const SOURCE_FILE_ACCEPT=['txt','md','tex','dxf','png','jpg','jpeg','webp','pdf','mp4',...Object.keys(officeMime),...codeExtensions].map(ext=>'.'+ext).join(',');
export const roundDownloadName=name=>typeof name==='string'&&/\.(step|stp|zip)$/i.test(name);
export const MAX_ROUND_DOWNLOAD_BYTES=10*1024*1024;
export function validateRoundDownload(name,bytes){
 ensure(roundDownloadName(name)&&name.length<=160&&!/[\\/\x00-\x1f]/.test(name),'文件名无效');
 ensure(bytes.length>0&&bytes.length<=MAX_ROUND_DOWNLOAD_BYTES,'附件超过 10 MiB');
 if(/\.(step|stp)$/i.test(name)){
  ensure(ascii(bytes,0,32).startsWith('ISO-10303-21;')&&/END-ISO-10303-21;\s*$/.test(ascii(bytes,Math.max(0,bytes.length-512))),'STEP 文件头或结尾不完整');
 }else {
  ensure(bytes.length>=22&&ascii(bytes,0,4)==='PK\x03\x04'&&ascii(bytes,Math.max(0,bytes.length-65557)).includes('PK\x05\x06'),'ZIP 文件容器不完整');
 }
 return {name,mime:RESTRICTED_MIME,size:bytes.length};
}
export const FILE_LIMIT_NOTE='上传范围：PDF、受限 PPTX/DOCX/XLSX ≤50 MiB（5 MiB 分片）；TXT/MD/TEX、代码、文本 DXF、PNG/JPEG/WebP、MP4 ≤5 MiB；待完成上传与全部历史文件合计 ≤100 MiB，旧本地文件仍 ≤20 MiB，结构化记录 ≤1 MiB。受限附件未经恶意软件扫描。旧 PPT/DOC 及宏格式不支持。以上为应用限制，非套餐额度。';
export class FileValidationError extends Error{constructor(message){super(message);this.name='FileValidationError';}}
const ensure=(yes,msg)=>{if(!yes)throw new FileValidationError(msg);};
export const byteLength=s=>new TextEncoder().encode(s).length;
export const formatFileSize=bytes=>bytes<1024?`${bytes} B`:bytes<1024**2?`${(bytes/1024).toFixed(1)} KiB`:`${(bytes/1024**2).toFixed(1)} MiB`;
export function encodeBytes(bytes){const chunks=[];for(let i=0;i<bytes.length;i+=8192)chunks.push(String.fromCharCode(...bytes.subarray(i,i+8192)));return btoa(chunks.join(''));}
export function decodeBytes(base64){ensure(typeof base64==='string'&&base64.length<=Math.ceil(MAX_FILE_BYTES/3)*4&&base64.length%4===0&&/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(base64),'文件编码无效或超限');let raw=atob(base64);ensure(btoa(raw)===base64,'文件编码不规范');return Uint8Array.from(raw,c=>c.charCodeAt(0));}
const ascii=(b,start=0,end=b.length)=>{let s='';for(let i=start;i<end;i+=8192)s+=String.fromCharCode(...b.subarray(i,Math.min(i+8192,end)));return s;};
function dimensions(w,h){ensure(w>0&&h>0&&w<=4096&&h<=4096&&w*h<=8*1024*1024,'图片尺寸超过 4096 边长或 800 万像素限制');}
function inspect(bytes,mime,code=false){
 const dv=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),n=bytes.length;
 if(mime==='image/png'){
  ensure(n>=45&&ascii(bytes,0,8)==='\x89PNG\r\n\x1a\n','PNG 文件头无效');let p=8,ihdr=false,idat=false,end=false;
  while(p+12<=n){const len=dv.getUint32(p),tag=ascii(bytes,p+4,p+8);ensure(len<=n-p-12,'PNG 数据块损坏');if(!ihdr){ensure(tag==='IHDR'&&len===13,'PNG 缺少图像头');dimensions(dv.getUint32(p+8),dv.getUint32(p+12));ihdr=true;}if(tag==='IDAT')idat=true;if(tag==='IEND'){ensure(len===0&&p+12===n,'PNG 结束标记无效');end=true;}p+=len+12;}
  ensure(p===n&&idat&&end,'PNG 文件不完整');
 }else if(mime==='image/jpeg'){
  ensure(n>=10&&bytes[0]===255&&bytes[1]===216&&bytes[n-2]===255&&bytes[n-1]===217,'JPEG 文件头或结尾无效');let p=2,found=false;
  while(p<n-2){ensure(bytes[p++]===255,'JPEG 标记损坏');while(bytes[p]===255)p++;const marker=bytes[p++];if(marker===218)break;if(marker===217)break;if(marker===1||(marker>=208&&marker<=215))continue;ensure(p+2<=n,'JPEG 数据损坏');const len=dv.getUint16(p);ensure(len>=2&&p+len<=n,'JPEG 数据长度无效');if([192,193,194].includes(marker)){ensure(len>=8,'JPEG 图像头损坏');dimensions(dv.getUint16(p+5),dv.getUint16(p+3));found=true;}p+=len;}
  ensure(found,'仅支持普通或渐进 JPEG');
 }else if(mime==='image/webp'){
  ensure(n>=30&&ascii(bytes,0,4)==='RIFF'&&ascii(bytes,8,12)==='WEBP'&&dv.getUint32(4,true)+8===n,'WebP 文件头或长度无效');let p=12,found=false;
  while(p+8<=n){const tag=ascii(bytes,p,p+4),len=dv.getUint32(p+4,true),s=p+8;ensure(s+len<=n,'WebP 数据块损坏');if(tag==='VP8X'){ensure(len===10,'WebP 扩展头无效');ensure(!(bytes[s]&2),'暂不支持动画 WebP');const u24=o=>bytes[o]+bytes[o+1]*256+bytes[o+2]*65536;dimensions(u24(s+4)+1,u24(s+7)+1);}if(tag==='VP8 '){ensure(len>=10&&ascii(bytes,s+3,s+6)==='\x9d\x01\x2a','WebP 图像头无效');dimensions(dv.getUint16(s+6,true)&16383,dv.getUint16(s+8,true)&16383);found=true;}if(tag==='VP8L'){ensure(len>=5&&bytes[s]===47,'WebP 无损头无效');let x=dv.getUint32(s+1,true);dimensions((x&16383)+1,((x>>>14)&16383)+1);found=true;}p=s+len+(len%2);}
  ensure(found&&p===n,'WebP 文件不完整');
 }else if(mime==='video/mp4'){
  let offset=0,ftyp=false,moov=false,mdat=false;
  while(offset+8<=n){
   let size=dv.getUint32(offset),header=8;const tag=ascii(bytes,offset+4,offset+8);
   if(size===1){ensure(offset+16<=n,'MP4 长度无效');size=Number(dv.getBigUint64(offset+8));header=16;}
   if(size===0)size=n-offset;
   ensure(Number.isSafeInteger(size)&&size>=header&&size<=n-offset,'MP4 数据块损坏');
   if(tag==='ftyp')ftyp=size>=header+8;
   if(tag==='moov')moov=size>header;
   if(tag==='mdat')mdat=size>header;
   offset+=size;
  }
  ensure(offset===n&&ftyp&&moov&&mdat,'MP4 缺少视频索引或媒体数据');
 }else if(mime==='application/pdf'){
  const s=ascii(bytes),decoded=s.replace(/#([a-fA-F0-9]{2})/g,(_,h)=>String.fromCharCode(parseInt(h,16)));
  ensure(/^%PDF-1\.[0-7][\r\n ]/.test(s)&&/%%EOF\s*$/.test(s)&&/startxref\s+\d+\s+%%EOF\s*$/.test(s)&&/\/Type\s*\/Catalog\b/.test(s),'PDF 损坏或不属于当前支持的普通 PDF 结构');
  ensure(!/\/(?:JavaScript|JS|OpenAction|AA|Launch|URI|EmbeddedFile|RichMedia|XFA|AcroForm|Encrypt|ObjStm)\b/.test(decoded),'此 PDF 含交互、外链、附件、加密或不支持的对象结构，未入库');
 }else if(mime===RESTRICTED_MIME){
  ensure(n>=22&&ascii(bytes,0,4)==='PK\x03\x04'&&ascii(bytes,Math.max(0,n-65557),n).includes('PK\x05\x06'),'Office 文件容器无效或不完整');
 }else if(mime==='text/plain'){
  let s;try{s=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{throw new FileValidationError('文字文件必须是 UTF-8 编码');}
  ensure(s.trim()&&s.length<=30000&&!/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(s),'文字为空、超过 30000 字或含二进制控制字符');
  ensure(code||!/<\s*(?:!doctype|html\b|svg\b|script\b)/i.test(s),'不接收 HTML、SVG 或脚本型文档，请使用纯文字资料');return s;
 }else throw new FileValidationError('不支持此文件类型');
}
export function validateFileBytes(name,declaredMime,bytes,{allowOffice=false}={}){
 ensure(typeof name==='string'&&name.length<=160&&!/[\\/\x00-\x1f]/.test(name),'文件名无效');ensure(bytes instanceof Uint8Array&&bytes.length>0&&bytes.length<=MAX_FILE_BYTES,'文件为空或超过 5 MiB');
 const ext=name.split('.').pop().toLowerCase(),code=codeExtensions.has(ext);
 const mime=code?'text/plain':restrictedOffice(name)?RESTRICTED_MIME:({png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',pdf:'application/pdf',mp4:'video/mp4',txt:'text/plain',md:'text/plain',tex:'text/plain',dxf:'text/plain'})[ext];
 ensure(mime&&(mime!==RESTRICTED_MIME||allowOffice),'不支持此扩展名');
 const textTypes={tex:['application/x-tex','text/x-tex','application/x-latex'],dxf:['image/vnd.dxf','application/dxf','image/x-dxf','application/octet-stream']};
 const allowed=mime==='text/plain'?['','text/plain','text/markdown',...(textTypes[ext]||[])]:mime===RESTRICTED_MIME?['',mime,officeMime[ext]]:['',mime];
 const codeType=code&&(/^(?:text\/[a-z0-9.+-]+|application\/(?:[a-z0-9.+-]+\+json|json|javascript|typescript|xml|yaml|x-[a-z0-9.+-]+|octet-stream))$/i.test(declaredMime));
 ensure(allowed.includes(declaredMime)||codeType,'文件类型与扩展名不符');
 const content=inspect(bytes,mime,code);return {name,mime,size:bytes.length,...(content===undefined?{}:{content})};
}
export function attachmentFromBytes(name,mime,bytes){return {...validateFileBytes(name,mime,bytes,{allowOffice:true}),base64:encodeBytes(bytes)};}
export async function decodeImageBytes(bytes,mime){if(!mime.startsWith('image/'))return;let bitmap;try{bitmap=await createImageBitmap(new Blob([bytes],{type:mime}));dimensions(bitmap.width,bitmap.height);}catch{throw Error('图片无法解码或尺寸不受支持');}finally{bitmap?.close();}}
export function validateAttachment(a){
 if(a?.fileId){ensure(Object.keys(a).every(k=>['fileId','name','mime','size','sha256'].includes(k))&&/^f_[a-f0-9-]{36}$/.test(a.fileId)&&/^[a-f0-9]{64}$/.test(a.sha256)&&typeof a.name==='string'&&a.name.length<=160&&!/[\\/\x00-\x1f]/.test(a.name)&&['text/plain','image/png','image/jpeg','image/webp','video/mp4','application/pdf',RESTRICTED_MIME].includes(a.mime)&&(a.mime!==RESTRICTED_MIME||restrictedOffice(a.name)||roundDownloadName(a.name))&&Number.isSafeInteger(a.size)&&a.size>0&&a.size<=(['application/pdf',RESTRICTED_MIME].includes(a.mime)?MAX_MULTIPART_FILE_BYTES:MAX_FILE_BYTES),'云端文件引用无效');return a;}

 ensure(a&&Object.keys(a).every(k=>['name','mime','size','base64'].includes(k)),'文件附件字段无效');
 const bytes=decodeBytes(a.base64),checked=attachmentFromBytes(a.name,a.mime,bytes);ensure(a.size===bytes.length&&checked.mime===a.mime,'文件大小或类型声明不符');return a;
}
export async function decodeImage(a){if(a.fileId||!a.mime.startsWith('image/'))return;const blob=new Blob([decodeBytes(a.base64)],{type:a.mime});let bitmap;try{bitmap=await createImageBitmap(blob);dimensions(bitmap.width,bitmap.height);}catch{throw Error('图片无法解码或尺寸不受支持');}finally{bitmap?.close();}}
export async function readLocalFile(file){ensure(file&&file.size>0&&file.size<=MAX_FILE_BYTES,'请选择不超过 5 MiB 的文件');const a=attachmentFromBytes(file.name,file.type,new Uint8Array(await file.arrayBuffer()));await decodeImage(a);return a;}
export function validateLocalCapacity(d){let total=0;for(const m of d.workspace?.materials||[])for(const v of m.versions||[])if(v.attachment){validateAttachment(v.attachment);total+=v.attachment.size;}const cloud=d.workspace?.materials?.some(m=>m.versions.some(v=>v.attachment?.fileId));const legacy=(d.workspace?.materials||[]).flatMap(m=>m.versions).reduce((n,v)=>n+(v.attachment&&!v.attachment.fileId?v.attachment.size:0),0);ensure(legacy<=MAX_FILES_BYTES,'旧本地附件合计超过 20 MiB');ensure(total<=(cloud?MAX_CLOUD_FILES_BYTES:MAX_FILES_BYTES),'全部文件历史版本合计超过应用容量');ensure(byteLength(JSON.stringify(d,(key,value)=>key==='base64'?undefined:value))<=MAX_WORKSPACE_BYTES-256,'结构化工作区超过 1 MiB，请勿继续添加');return total;}
export async function verifyBackupImages(d){for(const m of d.workspace.materials)for(const v of m.versions)if(v.attachment)await decodeImage(v.attachment);}
export function fileUsage(d){const bytes=(d.workspace?.materials||[]).flatMap(m=>m.versions).reduce((n,v)=>n+(v.attachment?.size||0),0);return `${(bytes/1024).toFixed(1)} KiB / ${(d.workspace?.materials||[]).some(m=>m.versions.some(v=>v.attachment?.fileId))?102400:20480} KiB（含文件历史版本）`;}
