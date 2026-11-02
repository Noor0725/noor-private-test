import {timingSafeEqual} from 'node:crypto';
import {StatusError,requireStatus,STATUS_PATH,MAX_BODY_BYTES,normalizeEvent,eventHash,signStatus,validateRegistry} from './contract.mjs';
import {statusStore} from './store.mjs';
import {READ_ONLY_MAINTENANCE} from '../noor/write-policy.mjs';
const response=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
export function createStatusRuntime({db,registry,keyForSource,audit=()=>{},clock=Date.now}){
 requireStatus(db&&typeof keyForSource==='function',503,'source_configuration_unavailable');
 return {store:statusStore(db),registry:validateRegistry(registry),keyForSource,audit,clock};
}
function log(runtime,code,status){try{runtime?.audit(Object.freeze({code,httpStatus:status}));}catch{/* Logging failure must not replay a successful write. */}}
async function readBytes(request){
 requireStatus(request.headers.get('content-type')?.split(';')[0]==='application/json',415,'json_required');
 requireStatus(!request.headers.has('content-encoding'),415,'encoded_body_not_allowed');
 const length=request.headers.get('content-length');requireStatus(length===null||(/^\d+$/.test(length)&&Number(length)<=MAX_BODY_BYTES),413,'body_too_large');
 requireStatus(request.body,400,'empty_body');const reader=request.body.getReader(),bytes=new Uint8Array(MAX_BODY_BYTES);let n=0;
 try{for(;;){const part=await reader.read();if(part.done)break;requireStatus(n+part.value.length<=MAX_BODY_BYTES,413,'body_too_large');bytes.set(part.value,n);n+=part.value.length;}}catch(error){await reader.cancel().catch(()=>{});throw error;}
 return bytes.subarray(0,n);
}
export async function handleSourceStatus(request,runtime,{readOnly=false}={}){
 try{
  const url=new URL(request.url);requireStatus(url.pathname===STATUS_PATH&&!url.search,404,'unknown_status_route');
  requireStatus(request.method==='POST',405,'status_post_only');requireStatus(!READ_ONLY_MAINTENANCE&&!readOnly,423,'maintenance_read_only');
  requireStatus(runtime,503,'source_ingest_not_enabled');
  requireStatus(!request.headers.has('origin'),403,'browser_ingest_not_allowed');
  const source=request.headers.get('x-noor-source-id'),grant=runtime.registry.get(source),signature=request.headers.get('x-noor-source-signature');
  requireStatus(grant&&/^v1=[a-f0-9]{64}$/.test(signature||''),401,'source_auth_required');
  const now=runtime.clock();requireStatus(now>=grant.validFrom&&now<grant.validUntil,401,'source_auth_required');
  const key=await runtime.keyForSource(grant);requireStatus((typeof key==='string'||key instanceof Uint8Array)&&Buffer.byteLength(key)>=32,503,'source_configuration_unavailable');
  const bytes=await readBytes(request),expected=signStatus(bytes,key);
  requireStatus(timingSafeEqual(Buffer.from(signature),Buffer.from(expected)),401,'source_auth_required');
  let value;try{value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw new StatusError(400,'invalid_json');}
  const event=normalizeEvent(value);requireStatus(grant.taskIds.includes(event.taskId)&&grant.evidenceCodes.includes(event.evidenceCode),403,'source_scope_denied');
  const hash=eventHash(event),seen=await runtime.store.event(grant,event.eventId);
  if(seen){requireStatus(seen.body_hash===hash,409,'event_conflict');log(runtime,'duplicate',200);return response({eventId:event.eventId,disposition:'duplicate',retryable:false});}
  const eventTime=Date.parse(event.observedAt);requireStatus(eventTime<=now+30000,422,'future_event');requireStatus(eventTime>=now-grant.maxAgeMs&&eventTime>=grant.validFrom,422,'expired_event');
  requireStatus(!await runtime.store.sequence(grant,event),409,'sequence_conflict');
  let saved;
  try{saved=await runtime.store.commit(grant,event,hash,new Date(now).toISOString());}
  catch(error){
   const replay=await runtime.store.event(grant,event.eventId);if(replay){requireStatus(replay.body_hash===hash,409,'event_conflict');log(runtime,'duplicate',200);return response({eventId:event.eventId,disposition:'duplicate',retryable:false});}
   requireStatus(!await runtime.store.sequence(grant,event),409,'sequence_conflict');throw error;
  }
  log(runtime,saved.disposition,202);return response({eventId:event.eventId,disposition:saved.disposition,retryable:false},202);
 }catch(error){const safe=error instanceof StatusError?error:new StatusError(503,'status_store_unavailable',true);log(runtime,safe.code,safe.status);return response({error:safe.code,retryable:safe.retryable},safe.status);}
}
export async function handleStatusView(request,runtime,owner,{readOnly=false}={}){
 try{
  readOnly=READ_ONLY_MAINTENANCE||readOnly;
  requireStatus(typeof owner==='string'&&owner.length>0&&owner.length<256,401,'user_login_required');
  const url=new URL(request.url);requireStatus(request.method==='GET'&&url.pathname===STATUS_PATH+'/view'&&!url.search,405,'owner_view_only');
  if(!runtime)return response({enabled:false,readOnly,reports:[]});
  const now=runtime.clock(),heads=await runtime.store.heads(owner);
  const reports=heads.flatMap(h=>{const g=runtime.registry.get(h.source_id);if(!g||g.ownerId!==owner||!g.taskIds.includes(h.task_id))return [];return [{sourceId:g.sourceId,agent:g.agent,taskId:h.task_id,eventId:h.event_id,sequence:h.sequence,status:h.status,evidenceCode:h.evidence_code,observedAt:h.observed_at,receivedAt:h.received_at,stale:Date.parse(h.observed_at)<now-g.maxAgeMs||now>=g.validUntil||now<g.validFrom,sourceBound:true,synthetic:g.synthetic===true,verifiedAgent:false}];});
  return response({enabled:true,readOnly,reports});
 }catch(error){const safe=error instanceof StatusError?error:new StatusError(503,'status_store_unavailable',true);return response({error:safe.code,retryable:safe.retryable},safe.status);}
}
