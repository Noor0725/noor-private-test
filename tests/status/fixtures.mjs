// PUBLIC SYNTHETIC PLACEHOLDERS. Never provision these values in any hosted service.
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import {createStatusRuntime} from '../../lib/status/service.mjs';
import {signStatus} from '../../lib/status/contract.mjs';
export const KEYS=Object.freeze({hermes:'SYNTHETIC_ONLY_HERMES_NOT_A_REAL_CREDENTIAL_052',codex:'SYNTHETIC_ONLY_CODEX_NOT_A_REAL_CREDENTIAL_052',grok:'SYNTHETIC_ONLY_GROK_NOT_A_REAL_CREDENTIAL_052',deepseek:'SYNTHETIC_ONLY_DEEPSEEK_NOT_A_REAL_CREDENTIAL_052'});
export const TEST_NOW=Date.parse('2026-10-25T10:00:00.000Z');
export function registry(now=TEST_NOW){return ['hermes','codex','grok','deepseek'].map((sourceId,i)=>({sourceId,synthetic:true,ownerId:i<2?'synthetic-owner-a':'synthetic-owner-b',agent:['HERMES','CODEX','GROK BOT','DEEPSEEK HARNESS'][i],taskIds:['synthetic-'+sourceId+'-task'],evidenceCodes:['synthetic-ready','synthetic-input-missing','synthetic-output-ready'],validFrom:now-3600000,validUntil:now+3600000,maxAgeMs:600000,maxEvents:100,keyRef:'NOOR_STATUS_KEY_'+sourceId.toUpperCase()}));}
export function setupStatus({file=':memory:',now=TEST_NOW,rows=registry(now),audit=()=>{}}={}){
 const sql=new DatabaseSync(file);sql.exec('PRAGMA busy_timeout=1000');
 if(!sql.prepare("SELECT name FROM sqlite_master WHERE name='noor_status_events'").get())sql.exec(fs.readFileSync(new URL('../../status-migrations/0001_status_only.sql',import.meta.url),'utf8'));
 const db={failBatch:false,loseResponse:false,prepare(query){return {bind(...args){return {first:async()=>sql.prepare(query).get(...args)||null,all:async()=>({results:sql.prepare(query).all(...args)}),run:async()=>/^\s*SELECT/i.test(query)?{results:sql.prepare(query).all(...args),meta:{changes:0}}:{meta:{changes:sql.prepare(query).run(...args).changes}}};}};},async batch(items){sql.exec('BEGIN IMMEDIATE');try{const result=[];for(const item of items)result.push(await item.run());if(this.failBatch){this.failBatch=false;throw Error('SYNTHETIC_INTERNAL_FAILURE_NEVER_LOG');}sql.exec('COMMIT');if(this.loseResponse){this.loseResponse=false;throw Error('SYNTHETIC_AFTER_COMMIT_FAILURE');}return result;}catch(error){if(sql.isTransaction)sql.exec('ROLLBACK');throw error;}}};
 const runtime=createStatusRuntime({db,registry:rows,keyForSource:g=>KEYS[g.sourceId],audit,clock:()=>now});return {db,sql,runtime,close:()=>sql.close()};
}
export const event=(source='hermes',overrides={})=>({schema:1,eventId:'synthetic-event-1',taskId:'synthetic-'+source+'-task',sequence:1,status:'running',observedAt:new Date(TEST_NOW-1000).toISOString(),evidenceCode:'synthetic-ready',...overrides});
export function statusRequest(source='hermes',value=event(source),{key=KEYS[source],headers={},method='POST',path='/api/status-report',raw}={}){const body=raw??JSON.stringify(value);return new Request('https://synthetic.invalid'+path,{method,headers:{'Content-Type':'application/json','X-Noor-Source-Id':source,'X-Noor-Source-Signature':signStatus(body,key),...headers},...(['GET','HEAD'].includes(method)?{}:{body})});}
