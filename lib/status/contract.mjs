import {createHash,createHmac} from 'node:crypto';
export const STATUS_PATH='/api/status-report';
export const STATUSES=Object.freeze(['queued','running','blocked','completed','failed','cancelled']);
export const AGENTS=Object.freeze(['HERMES','CODEX','GROK BOT','DEEPSEEK HARNESS']);
export const MAX_BODY_BYTES=4096;
export const MAX_OWNER_EVENTS=10000;
const fields=['schema','eventId','taskId','sequence','status','observedAt','evidenceCode'];
export class StatusError extends Error {
 constructor(status,code,retryable=false){super(code);this.status=status;this.code=code;this.retryable=retryable;}
}
export function requireStatus(ok,status,code,retryable=false){if(!ok)throw new StatusError(status,code,retryable);}
export const identifier=value=>typeof value==='string'&&/^[a-zA-Z0-9_-]{1,96}$/.test(value);
export function exact(value,allowed){return value&&Object.getPrototypeOf(value)===Object.prototype&&Object.keys(value).every(k=>allowed.includes(k));}
export function normalizeEvent(value){
 requireStatus(exact(value,fields)&&Object.keys(value).length===fields.length,400,'invalid_fields');
 requireStatus(value.schema===1&&identifier(value.eventId)&&identifier(value.taskId),400,'invalid_event');
 requireStatus(Number.isSafeInteger(value.sequence)&&value.sequence>0&&STATUSES.includes(value.status),400,'invalid_state');
 requireStatus(typeof value.observedAt==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value.observedAt)&&Number.isFinite(Date.parse(value.observedAt))&&new Date(value.observedAt).toISOString()===value.observedAt,400,'invalid_time');
 requireStatus(identifier(value.evidenceCode),400,'invalid_evidence');
 return Object.fromEntries(fields.map(k=>[k,value[k]]));
}
export const eventHash=event=>createHash('sha256').update(JSON.stringify(normalizeEvent(event))).digest('hex');
// Body, method and fixed path are signed. Credentials themselves are never transmitted.
export const signStatus=(bytes,key)=>'v1='+createHmac('sha256',key).update('POST\n'+STATUS_PATH+'\n').update(bytes).digest('hex');
export function validateRegistry(rows){
 requireStatus(Array.isArray(rows)&&rows.length>0&&rows.length<=32,503,'source_configuration_unavailable');
 const map=new Map();
 for(const row of rows){
  requireStatus(exact(row,['sourceId','ownerId','agent','taskIds','evidenceCodes','validFrom','validUntil','maxAgeMs','maxEvents','keyRef','synthetic'])&&identifier(row.sourceId)&&!map.has(row.sourceId),503,'source_configuration_unavailable');
  requireStatus(row.synthetic===undefined||typeof row.synthetic==='boolean',503,'source_configuration_unavailable');
  requireStatus(typeof row.ownerId==='string'&&row.ownerId.length>0&&row.ownerId.length<256&&AGENTS.includes(row.agent),503,'source_configuration_unavailable');
  requireStatus(Array.isArray(row.taskIds)&&row.taskIds.length>0&&row.taskIds.length<=100&&row.taskIds.every(identifier)&&new Set(row.taskIds).size===row.taskIds.length,503,'source_configuration_unavailable');
  requireStatus(Array.isArray(row.evidenceCodes)&&row.evidenceCodes.length>0&&row.evidenceCodes.length<=32&&row.evidenceCodes.every(identifier),503,'source_configuration_unavailable');
  requireStatus(Number.isSafeInteger(row.validFrom)&&Number.isSafeInteger(row.validUntil)&&row.validFrom<row.validUntil,503,'source_configuration_unavailable');
  requireStatus(Number.isInteger(row.maxAgeMs)&&row.maxAgeMs>=1000&&row.maxAgeMs<=86400000&&Number.isInteger(row.maxEvents)&&row.maxEvents>0&&row.maxEvents<=10000,503,'source_configuration_unavailable');
  requireStatus(typeof row.keyRef==='string'&&/^NOOR_STATUS_KEY_[A-Z0-9_]{1,48}$/.test(row.keyRef),503,'source_configuration_unavailable');
  map.set(row.sourceId,Object.freeze({...row,taskIds:Object.freeze([...row.taskIds]),evidenceCodes:Object.freeze([...row.evidenceCodes])}));
 }
 return map;
}
