// Best-effort plain text for the Xiezuogou content field. Binary papers that
// do not yield text are left for the caller to fail before any paid submit.
function uint16(bytes,offset){return bytes[offset]|bytes[offset+1]<<8;}
function uint32(bytes,offset){return (bytes[offset]|bytes[offset+1]<<8|bytes[offset+2]<<16|bytes[offset+3]<<24)>>>0;}

function findEocd(bytes){
 const start=Math.max(0,bytes.length-22-65535);
 for(let i=bytes.length-22;i>=start;i--)if(uint32(bytes,i)===0x06054b50)return i;
 return -1;
}

async function inflateRaw(bytes){
 const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
 return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function zipEntry(bytes,wanted){
 const eocd=findEocd(bytes);
 if(eocd<0)return null;
 const count=uint16(bytes,eocd+10);
 let offset=uint32(bytes,eocd+16);
 for(let n=0;n<count;n++){
  if(offset+46>bytes.length||uint32(bytes,offset)!==0x02014b50)return null;
  const method=uint16(bytes,offset+10);
  const compressedSize=uint32(bytes,offset+20);
  const nameLength=uint16(bytes,offset+28);
  const extraLength=uint16(bytes,offset+30);
  const commentLength=uint16(bytes,offset+32);
  const localOffset=uint32(bytes,offset+42);
  const name=new TextDecoder().decode(bytes.subarray(offset+46,offset+46+nameLength));
  offset+=46+nameLength+extraLength+commentLength;
  if(name!==wanted)continue;
  if(localOffset+30>bytes.length)return null;
  const dataStart=localOffset+30+uint16(bytes,localOffset+26)+uint16(bytes,localOffset+28);
  const compressed=bytes.subarray(dataStart,dataStart+compressedSize);
  if(method===0)return compressed;
  if(method===8)try{return await inflateRaw(compressed);}catch{return null;}
  return null;
 }
 return null;
}

function decodeXml(value){
 return value.replace(/&#x([0-9a-f]+);/gi,(_,hex)=>String.fromCodePoint(parseInt(hex,16)))
  .replace(/&#(\d+);/g,(_,dec)=>String.fromCodePoint(Number(dec)))
  .replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,'&');
}

export function docxXmlText(xml){
 const lines=[];
 for(const paragraph of xml.split(/<\/w:p>/)){
  const parts=[];
  const marks=/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g;
  let mark;
  while((mark=marks.exec(paragraph)))parts.push(decodeXml(mark[1]));
  if(parts.length)lines.push(parts.join(''));
 }
 return lines.join('\n').trim();
}

export async function extractDocxText(bytes){
 const xmlBytes=await zipEntry(bytes,'word/document.xml');
 if(!xmlBytes)return '';
 return docxXmlText(new TextDecoder('utf-8',{fatal:false}).decode(xmlBytes));
}

function latin1(bytes){
 let text='';
 for(let i=0;i<bytes.length;i+=8192)text+=String.fromCharCode(...bytes.subarray(i,Math.min(i+8192,bytes.length)));
 return text;
}

function pdfStrings(source){
 const parts=[];
 const pattern=/\(((?:\\.|[^\\)])*)\)\s*Tj|\[((?:[^[\]]|\((?:\\.|[^\\)])*\))*)\]\s*TJ/g;
 let match;
 while((match=pattern.exec(source))){
  const literal=match[1]??match[2].match(/\((?:\\.|[^\\)])*\)/g)?.join('')??'';
  const raw=literal.replace(/^\(|\)$/g,'').replace(/\\([()\\])/g,'$1').replace(/\\n/g,'\n').replace(/\\r/g,'\r').replace(/\\t/g,'\t');
  if(raw.trim())parts.push(raw);
 }
 return parts.join('').trim();
}

export async function extractPdfText(bytes){
 if(bytes.length>8_000_000)return '';
 const chunks=[latin1(bytes)];
 const source=chunks[0];
 const marker=/stream\r?\n/g;
 let match;
 while((match=marker.exec(source))){
  const dictStart=source.lastIndexOf('<<',match.index);
  if(dictStart<0||!/FlateDecode/.test(source.slice(dictStart,match.index)))continue;
  const end=source.indexOf('endstream',match.index);
  if(end<0)continue;
  const raw=bytes.subarray(match.index+match[0].length,end);
  try{chunks.push(latin1(await inflateRaw(raw)));}catch{/* skip undecodable streams */}
 }
 return chunks.map(pdfStrings).filter(Boolean).join('\n').trim();
}

export async function textFromBytes(name,mime,bytes){
 if(!(bytes instanceof Uint8Array)||!bytes.length)return '';
 if(mime==='text/plain'||/\.(?:txt|md|tex)$/i.test(name||'')){
  try{return new TextDecoder('utf-8',{fatal:true}).decode(bytes).trim();}catch{return '';}
 }
 if(/\.docx$/i.test(name||'')||mime==='application/vnd.openxmlformats-officedocument.wordprocessingml.document')return extractDocxText(bytes);
 if(mime==='application/pdf'||/\.pdf$/i.test(name||''))return extractPdfText(bytes);
 return '';
}
