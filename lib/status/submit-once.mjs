import {normalizeEvent,signStatus} from './contract.mjs';
import {STATUS_HTTPS_TARGET} from './fixed-target.mjs';
import {StatusTransportError} from './https-transport.mjs';
const safeTransportCodes=new Map([['transport_configuration_invalid',false],['target_or_method_refused',false],['request_headers_refused',false],['request_body_invalid',false],['request_body_too_large',false],['transport_aborted',true],['transport_timeout',true],['transport_failed',true],['invalid_response',true],['redirect_refused',false],['response_too_large',false]]);
// Transport must be explicitly injected. This module has no default network transport.
export async function submitOnce({sourceId,event,key,transport}){
 const clean=normalizeEvent(event),body=JSON.stringify(clean);
 try{
  const response=await transport(new Request(STATUS_HTTPS_TARGET,{method:'POST',redirect:'error',headers:{'Content-Type':'application/json','X-Noor-Source-Id':sourceId,'X-Noor-Source-Signature':signStatus(body,key)},body}));
  if(response.headers.get('content-type')?.split(';')[0]!=='application/json')return {ok:false,code:'ambiguous_response',retryable:true,exitCode:75};
  let receipt;try{receipt=await response.json();}catch{return {ok:false,code:'ambiguous_response',retryable:true,exitCode:75};}
  if(response.ok&&receipt.eventId===event.eventId&&['accepted','duplicate','ignored_older'].includes(receipt.disposition))return {ok:true,disposition:receipt.disposition,retryable:false,exitCode:0};
  const retryable=response.status>=500||receipt.retryable===true;
  return {ok:false,code:response.status===401?'source_auth_failed':response.status===423?'maintenance_read_only':'status_rejected',httpStatus:response.status,retryable,exitCode:response.status===401?77:retryable?75:65};
 }catch(error){const code=error instanceof StatusTransportError&&safeTransportCodes.has(error.code)?error.code:'transport_failed';const retryable=safeTransportCodes.get(code);return {ok:false,code,retryable,exitCode:retryable?75:65};}
}
