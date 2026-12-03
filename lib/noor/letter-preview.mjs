const lifetime=10*60;
const root='/api/noor/letter-preview/office/';
const mimeTypes={pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation',
 docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
 xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',pdf:'application/pdf'};
const responseHeaders={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'};
const reject=(status,message)=>Response.json({error:message},{status,headers:responseHeaders});
export function signedPreviewMime(file){
 const ext=/\.([a-z0-9]+)$/i.exec(file.name)?.[1].toLowerCase();
 const mime=Object.hasOwn(mimeTypes,ext)?mimeTypes[ext]:null;
 return file.mime==='application/octet-stream'||file.mime===mime?mime:null;
}
export function fileDisposition(mode,name){
 const encoded=encodeURIComponent(name).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
 return mode+"; filename*=UTF-8''"+encoded;
}
const payload=(url,owner,file,expires)=>new TextEncoder().encode(JSON.stringify(['noor-office-v1',url.origin,owner,file.file_id,file.sha256,file.name,expires]));
async function key(db){
 const row=await db.prepare('SELECT secret FROM noor_letter_signer WHERE id=1').bind().first();
 if(!row?.secret)throw Error('preview signing unavailable');
 return crypto.subtle.importKey('raw',new Uint8Array(row.secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
}
export async function issueOfficeLink(request,db,owner,file){
 if(!signedPreviewMime(file))return reject(415,'此文件不支持在线预览');
 const url=new URL(request.url),expires=Math.floor(Date.now()/1000)+lifetime;
 const signature=await crypto.subtle.sign('HMAC',await key(db),payload(url,owner,file,expires));
 const signed=new URL(root+file.file_id+'/'+encodeURIComponent(file.name),url.origin);
 signed.searchParams.set('expires',expires);
 signed.searchParams.set('sig',Array.from(new Uint8Array(signature),b=>b.toString(16).padStart(2,'0')).join(''));
 return Response.json({url:signed.href,expires},{headers:responseHeaders});
}

export async function serveOfficeLink(request,env,owner){
 if(!['GET','HEAD'].includes(request.method))return reject(405,'仅支持只读预览');
 const url=new URL(request.url),[id,name,...rest]=url.pathname.slice(root.length).split('/');
 const expires=Number(url.searchParams.get('expires')),now=Math.floor(Date.now()/1000),sig=url.searchParams.get('sig')||'';
 if(rest.length||!/^f_[a-f0-9-]{36}$/.test(id)||!Number.isSafeInteger(expires)||expires<=now||expires>now+lifetime||!/^[a-f0-9]{64}$/.test(sig))return reject(403,'预览链接无效或已过期');
 const file=await env.DB.prepare("SELECT file_id,object_key,name,mime,size,sha256 FROM noor_files WHERE owner_id=? AND file_id=? AND status='ready'").bind(owner,id).first();
 let requestedName;
 try{requestedName=decodeURIComponent(name);}catch{return reject(403,'预览链接无效');}
 const mime=file&&signedPreviewMime(file);
 if(!mime||requestedName!==file.name)return reject(403,'预览链接无效');
 const valid=await crypto.subtle.verify('HMAC',await key(env.DB),Uint8Array.from(sig.match(/../g),pair=>parseInt(pair,16)),payload(url,owner,file,expires));
 if(!valid)return reject(403,'预览链接无效');
 return readLetterFile(request,env.BUCKET,file,mime);
}

// A browser PDF viewer, video player or Office reader may use HEAD and single byte ranges.
export async function readLetterFile(request,bucket,file,mime){
 const headers=new Headers({...responseHeaders,'Content-Type':mime,'Accept-Ranges':'bytes','Content-Length':String(file.size),
  'Content-Disposition':fileDisposition('inline',file.name),'ETag':'"'+file.sha256+'"',
  'Content-Security-Policy':"default-src 'none'; base-uri 'none'; frame-ancestors 'self'"});
 let range;
 const raw=request.headers.get('range');
 if(raw){
  const match=/^bytes=(\d*)-(\d*)$/.exec(raw);
  const start=match?.[1]?Number(match[1]):Math.max(0,file.size-Number(match?.[2]));
  const end=match?.[1]&&match[2]?Math.min(Number(match[2]),file.size-1):file.size-1;
  if(!match||(!match[1]&&!match[2])||!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>end||start>=file.size){
   headers.set('Content-Range','bytes */'+file.size);headers.set('Content-Length','0');return new Response(null,{status:416,headers});
  }
  range={offset:start,length:end-start+1};
  headers.set('Content-Range','bytes '+start+'-'+end+'/'+file.size);headers.set('Content-Length',String(range.length));
 }
 if(request.method==='HEAD')return new Response(null,{status:range?206:200,headers});
 const object=await bucket.get(file.object_key,range?{range}:undefined);
 if(!object)return reject(404,'原件暂不可读取');
 return new Response(object.body,{status:range?206:200,headers});
}
