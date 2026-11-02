import fs from 'node:fs';import path from 'node:path';import {createHash,randomUUID} from 'node:crypto';
import {validateStatusBackup} from './backup.mjs';import {identifier} from './contract.mjs';import {localDirectory,plainFile} from './local-paths.mjs';import {openSqlite,initStatusSchema} from './sqlite-db.mjs';import {READ_ONLY_MAINTENANCE} from '../noor/write-policy.mjs';
const ownerTag=o=>createHash('sha256').update(o).digest('hex').slice(0,16);
export function saveStatusBackup({backup,directory,owner,registry,keep=3,readOnly=false}){
 validateStatusBackup(backup,{owner,registry});if(!Number.isInteger(keep)||keep<2||keep>20)throw Error('invalid_retention');
 const dir=localDirectory(directory),prefix='status-'+ownerTag(owner)+'-',name=prefix+Date.now()+'-'+randomUUID()+'.json',file=path.join(dir,name),temp=file+'.tmp';
 const fd=fs.openSync(temp,'wx',0o600);try{fs.writeFileSync(fd,JSON.stringify(backup));fs.fsyncSync(fd);}finally{fs.closeSync(fd);}fs.renameSync(temp,file);
 validateStatusBackup(JSON.parse(plainFile(file)),{owner,registry});
 const verified=fs.readdirSync(dir).filter(n=>n.startsWith(prefix)&&/^status-[a-f0-9]{16}-\d+-[a-f0-9-]{36}\.json$/.test(n)).flatMap(n=>{const p=path.join(dir,n);try{validateStatusBackup(JSON.parse(plainFile(p)),{owner,registry});return [{name:n,mtime:fs.statSync(p).mtimeMs}];}catch{return [];}}).sort((a,b)=>a.name===name?-1:b.name===name?1:b.mtime-a.mtime||b.name.localeCompare(a.name));
 const removed=[];if(!READ_ONLY_MAINTENANCE&&!readOnly)for(const old of verified.slice(keep)){if(old.name===name)continue;fs.unlinkSync(path.join(dir,old.name));removed.push(old.name);}
 return {file,sha256:backup.sha256,retained:verified.filter(x=>!removed.includes(x.name)).map(x=>x.name),removed};
}
export function restoreStatusBackupNewDatabase({backup,directory,name,owner,registry,readOnly=false}){
 if(READ_ONLY_MAINTENANCE||readOnly)throw Error('maintenance_read_only');
 validateStatusBackup(backup,{owner,registry});if(!identifier(name))throw Error('invalid_restore_name');
 const file=path.join(localDirectory(directory),name+'.sqlite');const fd=fs.openSync(file,'wx',0o600);fs.closeSync(fd);let handle;
 try{handle=openSqlite(file);initStatusSchema(handle.sql);handle.sql.exec('BEGIN IMMEDIATE');
  for(const r of backup.events)handle.sql.prepare('INSERT INTO noor_status_events VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(r.owner_id,r.source_id,r.event_id,r.task_id,r.body_hash,r.sequence,r.observed_at,r.received_at,r.status,r.evidence_code,r.disposition);
  for(const r of backup.heads)handle.sql.prepare('INSERT INTO noor_status_heads VALUES(?,?,?,?,?,?,?,?,?)').run(r.owner_id,r.source_id,r.task_id,r.event_id,r.sequence,r.observed_at,r.received_at,r.status,r.evidence_code);
  handle.sql.exec('COMMIT');handle.close();return {file,events:backup.events.length,heads:backup.heads.length,sha256:backup.sha256};
 }catch(e){if(handle?.sql.isTransaction)handle.sql.exec('ROLLBACK');handle?.close();fs.unlinkSync(file);throw e;}
}
