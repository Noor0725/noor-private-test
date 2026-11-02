import fs from 'node:fs';import path from 'node:path';import {spawn} from 'node:child_process';
import {KEYS} from '../status/fixtures.mjs';import {PASSAGE} from './local-wire.mjs';import {projectRoot} from '../../lib/status/local-paths.mjs';
export const observation=(source='hermes',id='observation-1',extra={})=>({observationId:id,taskId:'synthetic-'+source+'-task',status:'running',observedAt:new Date(Date.now()-2000).toISOString(),evidenceCode:'synthetic-ready',...extra});
export function temp(name='closure-'){const qa=path.join(projectRoot,'qa');fs.mkdirSync(qa,{recursive:true});return fs.mkdtempSync(path.join(qa,name));}
export const credentials=sourceId=>({sourceId,sourceKey:KEYS[sourceId],passageToken:PASSAGE});
export function reportChild(directory,input,source='hermes',override){return new Promise((resolve,reject)=>{
 const child=spawn(process.execPath,['scripts/report-status.mjs','--test-local','--state-dir',directory],{cwd:projectRoot,env:{PATH:process.env.PATH,NODE_NO_WARNINGS:'1'},stdio:['ignore','pipe','pipe','pipe','pipe']});let stdout='',stderr='';child.stdout.on('data',b=>stdout+=b);child.stderr.on('data',b=>stderr+=b);child.on('error',reject);child.stdio[3].end(JSON.stringify(override??credentials(source)));child.stdio[4].end(JSON.stringify(input));const timer=setTimeout(()=>{child.kill('SIGTERM');reject(Error('child_timeout'));},12000);child.on('exit',code=>{clearTimeout(timer);try{resolve({code,stdout,stderr,result:JSON.parse(stdout)});}catch{reject(Error('invalid_child_output'));}});
});}
