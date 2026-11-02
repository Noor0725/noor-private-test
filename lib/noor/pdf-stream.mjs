import {createHash} from 'node:crypto';
export const PART_BYTES=5*1024*1024;
// Conservative download-only PDF structural screen, preserving the legacy exclusions.
// Not a full PDF parser or malware scan. No document is rendered or executed.
export async function verifyPdfStream(stream, expectedSize, parts, restricted=false){
 const whole=createHash('sha256');let partHash=createHash('sha256'),partBytes=0,partIndex=0,size=0,head='',tail='',carry='',catalog=false;
 for await(const chunk of stream){
  const bytes=chunk instanceof Uint8Array?chunk:new Uint8Array(chunk);size+=bytes.length;
  if(size>expectedSize)throw Error('PDF 文件大小不符');
  whole.update(bytes);
  for(let offset=0;offset<bytes.length;){const n=Math.min(PART_BYTES-partBytes,bytes.length-offset);partHash.update(bytes.subarray(offset,offset+n));offset+=n;partBytes+=n;
   if(partBytes===PART_BYTES){if(partHash.digest('hex')!==parts[partIndex]?.sha256)throw Error('PDF 分片校验不符');partIndex++;partHash=createHash('sha256');partBytes=0;}}
  if(restricted){if(head.length<4)head=(head+Buffer.from(bytes.subarray(0,4)).toString('latin1')).slice(0,4);continue;}
  // Bound string allocations to 64 KiB independently of R2 chunk sizes.
  for(let offset=0;offset<bytes.length;offset+=65536){const text=Buffer.from(bytes.buffer,bytes.byteOffset+offset,Math.min(65536,bytes.length-offset)).toString('latin1');
   if(head.length<16)head=(head+text).slice(0,16);tail=(tail+text).slice(-8192);
   const raw=carry+text,decoded=raw.replace(/#([a-fA-F0-9]{2})/g,(_,h)=>String.fromCharCode(parseInt(h,16)));
   if(!restricted&&/\/(?:JavaScript|JS|OpenAction|AA|Launch|URI|EmbeddedFile|RichMedia|XFA|AcroForm|Encrypt|ObjStm)\b/.test(decoded))throw Error('PDF 含交互、外链或不支持的对象结构');
   catalog ||= /\/Type\s*\/Catalog\b/.test(decoded);carry=raw.slice(-256);
  }
 }
 if(partBytes){if(partHash.digest('hex')!==parts[partIndex]?.sha256)throw Error('PDF 分片校验不符');partIndex++;}
 if(size!==expectedSize||partIndex!==parts.length)throw Error('文件大小或分片数量不符');
 if(restricted){if(!head.startsWith('PK\x03\x04'))throw Error('受限附件缺少 ZIP 容器标识；未验证内部 Office 结构');return whole.digest('hex');}
 if(!/^%PDF-1\.[0-7][\r\n ]/.test(head)||!catalog||!/startxref\s+\d+\s+%%EOF\s*$/.test(tail))throw Error('PDF 文件结构或大小不符');
 return whole.digest('hex');
}
