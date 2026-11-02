import {request as httpsRequest} from 'node:https';
import {STATUS_HTTPS_TARGET} from './fixed-target.mjs';
import {MAX_BODY_BYTES,identifier} from './contract.mjs';

export class StatusTransportError extends Error {
 constructor(code,retryable){super(code);this.code=code;this.retryable=retryable;}
}
const reject=(code,retryable=false)=>{throw new StatusTransportError(code,retryable);};
const allowedHeaders=['content-type','x-noor-source-id','x-noor-source-signature'];
// Public mode is explicit and still requires the same source HMAC. No automatic auth fallback.
export function createHttpsTransport({passageToken,siteAccess='private',timeoutMs=30000,requestImpl=httpsRequest}={}){
 if(!['private','public'].includes(siteAccess))reject('transport_configuration_invalid');
 if(siteAccess==='public'?passageToken!==undefined:(typeof passageToken!=='string'||passageToken.length<16||passageToken.length>8192||!/^\S+$/.test(passageToken)||/[\x00-\x20\x7f]/.test(passageToken)))reject('transport_configuration_invalid');
 if(!Number.isSafeInteger(timeoutMs)||timeoutMs<10||timeoutMs>30000||typeof requestImpl!=='function')reject('transport_configuration_invalid');
 return async request=>{
  if(!(request instanceof Request)||request.url!==STATUS_HTTPS_TARGET||request.method!=='POST'||request.redirect!=='error')reject('target_or_method_refused');
  if([...request.headers.keys()].some(k=>!allowedHeaders.includes(k))||request.headers.get('content-type')!=='application/json'||!identifier(request.headers.get('x-noor-source-id'))||!/^v1=[a-f0-9]{64}$/.test(request.headers.get('x-noor-source-signature')||''))reject('request_headers_refused');
  if(!request.body)reject('request_body_invalid');
  const reader=request.body.getReader(),chunks=[];let size=0;
  try{for(;;){const p=await reader.read();if(p.done)break;size+=p.value.length;if(size>MAX_BODY_BYTES)reject('request_body_too_large');chunks.push(p.value);}}catch(e){await reader.cancel().catch(()=>{});throw e;}
  const bytes=Buffer.concat(chunks),target=new URL(STATUS_HTTPS_TARGET);
  return new Promise((resolve,rejectPromise)=>{
   let done=false,req,res,timer;
   const finish=(error,response)=>{if(done)return;done=true;clearTimeout(timer);request.signal.removeEventListener('abort',abort);if(error){req?.destroy();res?.destroy();rejectPromise(error);}else resolve(response);};
   const abort=()=>finish(new StatusTransportError('transport_aborted',true));
   if(request.signal.aborted){abort();return;}
   request.signal.addEventListener('abort',abort,{once:true});
   // A total deadline also covers DNS, TLS negotiation and a stalled response body.
   timer=setTimeout(()=>finish(new StatusTransportError('transport_timeout',true)),timeoutMs);
   try{
    req=requestImpl({protocol:'https:',hostname:target.hostname,port:443,path:target.pathname,method:'POST',rejectUnauthorized:true,agent:false,headers:{'Content-Type':'application/json','Content-Length':String(bytes.length),'X-Noor-Source-Id':request.headers.get('x-noor-source-id'),'X-Noor-Source-Signature':request.headers.get('x-noor-source-signature'),...(siteAccess==='private'?{'OAI-Sites-Authorization':'Bearer '+passageToken}:{})}},incoming=>{
     res=incoming;const status=res.statusCode;
     if(!Number.isInteger(status)||status<200||status>599){finish(new StatusTransportError('invalid_response',true));return;}
     if(status>=300&&status<400){finish(new StatusTransportError('redirect_refused',false));return;}
     let received=0;const parts=[];
     res.on('data',chunk=>{received+=chunk.length;if(received>4096){finish(new StatusTransportError('response_too_large',false));return;}parts.push(Buffer.from(chunk));});
     res.on('error',()=>finish(new StatusTransportError('transport_failed',true)));
     res.on('aborted',()=>finish(new StatusTransportError('transport_failed',true)));
     res.on('end',()=>{if(done)return;try{finish(null,new Response(status===204||status===205?null:Buffer.concat(parts),{status,headers:{'Content-Type':String(res.headers['content-type']||'')}}));}catch{finish(new StatusTransportError('invalid_response',true));}});
    });
    req.on('error',()=>finish(new StatusTransportError('transport_failed',true)));
    req.end(bytes);
   }catch{finish(new StatusTransportError('transport_failed',true));}
  });
 };
}
