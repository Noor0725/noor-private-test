import {createHash} from 'node:crypto';import {exact,identifier,normalizeEvent,eventHash,MAX_OWNER_EVENTS,requireStatus,StatusError} from './contract.mjs';
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const iso=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const eventFields=['owner_id','source_id','event_id','task_id','body_hash','sequence','observed_at','received_at','status','evidence_code','disposition'];
const headFields=['owner_id','source_id','task_id','event_id','sequence','observed_at','received_at','status','evidence_code'];
export function validateStatusBackup(value,{owner,registry}={}){
 requireStatus(exact(value,['format','version','createdAt','ownerId','events','heads','sha256'])&&Object.keys(value).length===7&&value.format==='noor-status-backup'&&value.version===1&&iso(value.createdAt),400,'invalid_status_backup');
 requireStatus(typeof owner==='string'&&owner.length>0&&value.ownerId===owner,403,'backup_owner_mismatch');
 const {sha256,...body}=value;requireStatus(typeof sha256==='string'&&sha256===hash(body),400,'backup_digest_mismatch');
 requireStatus(Array.isArray(value.events)&&value.events.length<=MAX_OWNER_EVENTS&&Array.isArray(value.heads)&&value.heads.length<=3200,413,'backup_capacity_exceeded');
 const ids=new Set(),seqs=new Set(),latest=new Map();
 for(const r of value.events){
  requireStatus(exact(r,eventFields)&&Object.keys(r).length===eventFields.length&&r.owner_id===owner&&identifier(r.source_id)&&iso(r.received_at)&&['accepted','ignored_older'].includes(r.disposition),400,'invalid_backup_event');
  const e=normalizeEvent({schema:1,eventId:r.event_id,taskId:r.task_id,sequence:r.sequence,status:r.status,observedAt:r.observed_at,evidenceCode:r.evidence_code});requireStatus(r.body_hash===eventHash(e),400,'backup_event_digest_mismatch');
  if(registry){const g=registry.get(r.source_id);requireStatus(g&&g.ownerId===owner&&g.taskIds.includes(r.task_id)&&g.evidenceCodes.includes(r.evidence_code),403,'backup_scope_denied');}
  const key=r.source_id+'\n'+r.task_id,id=r.source_id+'\n'+r.event_id,seq=key+'\n'+r.sequence;requireStatus(!ids.has(id)&&!seqs.has(seq),400,'backup_duplicate_event');ids.add(id);seqs.add(seq);
  if(r.disposition==='accepted'&&(!latest.has(key)||latest.get(key).sequence<r.sequence))latest.set(key,r);
 }
 const scopes=new Set();for(const r of value.heads){requireStatus(exact(r,headFields)&&Object.keys(r).length===headFields.length,400,'invalid_backup_head');const key=r.source_id+'\n'+r.task_id,expected=latest.get(key);requireStatus(!scopes.has(key)&&expected&&headFields.every(k=>r[k]===expected[k]),400,'backup_head_mismatch');scopes.add(key);}
 requireStatus(scopes.size===latest.size,400,'backup_missing_head');return value;
}
export async function exportStatusBackup(runtime,owner){
 requireStatus(runtime,503,'source_ingest_not_enabled');const rows=await runtime.store.snapshot(owner);const body={format:'noor-status-backup',version:1,createdAt:new Date(runtime.clock()).toISOString(),ownerId:owner,events:rows.events.map(r=>({...r})),heads:rows.heads.map(r=>({...r}))};const result={...body,sha256:hash(body)};
 validateStatusBackup(result,{owner});requireStatus(Buffer.byteLength(JSON.stringify(result))<=8*1024*1024,413,'backup_capacity_exceeded');return result;
}
export async function handleStatusBackup(request,runtime,owner){
 try{requireStatus(typeof owner==='string'&&owner.length>0&&owner.length<256,401,'user_login_required');const u=new URL(request.url);requireStatus(request.method==='GET'&&u.pathname==='/api/status-report/backup'&&!u.search,405,'owner_backup_only');return new Response(JSON.stringify(await exportStatusBackup(runtime,owner)),{headers:{'Content-Type':'application/json','Content-Disposition':'attachment; filename="NOOR-status-events.json"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Vary':'Cookie'}});}
 catch(e){const safe=e instanceof StatusError?e:new StatusError(503,'status_backup_unavailable');return new Response(JSON.stringify({error:safe.code}),{status:safe.status,headers:{'Content-Type':'application/json','Cache-Control':'private, no-store'}});}
}
