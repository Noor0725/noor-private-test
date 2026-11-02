import {DatabaseSync} from 'node:sqlite';import fs from 'node:fs';
// Local simulator/operator adapter. Hosted routes continue using the provided D1 binding.
export function openSqlite(file){
 if(fs.existsSync(file)&&(!fs.lstatSync(file).isFile()||fs.lstatSync(file).isSymbolicLink()))throw Error('local_database_refused');
 const sql=new DatabaseSync(file);if(file!==':memory:')fs.chmodSync(file,0o600);sql.exec('PRAGMA busy_timeout=2000; PRAGMA synchronous=FULL');
 const db={prepare(query){return {bind(...args){return {first:async()=>sql.prepare(query).get(...args)||null,all:async()=>({results:sql.prepare(query).all(...args)}),run:async()=>/^\s*SELECT/i.test(query)?{results:sql.prepare(query).all(...args),meta:{changes:0}}:{meta:{changes:sql.prepare(query).run(...args).changes}}};}};},async batch(items){sql.exec('BEGIN IMMEDIATE');try{const r=[];for(const i of items)r.push(await i.run());sql.exec('COMMIT');return r;}catch(e){if(sql.isTransaction)sql.exec('ROLLBACK');throw e;}}};
 return {sql,db,close:()=>sql.close()};
}
export function initStatusSchema(sql){if(!sql.prepare("SELECT name FROM sqlite_master WHERE name='noor_status_events'").get())sql.exec(fs.readFileSync(new URL('../../status-migrations/0001_status_only.sql',import.meta.url),'utf8'));}
