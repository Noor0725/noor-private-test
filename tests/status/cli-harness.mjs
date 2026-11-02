import {spawn} from 'node:child_process';import path from 'node:path';import {fileURLToPath} from 'node:url';
import {KEYS,event} from './fixtures.mjs';
const root=fileURLToPath(new URL('../../',import.meta.url));
export const freshEvent=(source='hermes',overrides={})=>event(source,{observedAt:new Date(Date.now()-1000).toISOString(),...overrides});
export function runOnce(dir,{source='hermes',input={event:freshEvent(source)},scenario='normal',credential=KEYS[source]}={}){
 return new Promise((resolve,reject)=>{
  // Only non-secret control options go through argv; no inherited credentials/env are forwarded.
  const child=spawn(process.execPath,['scripts/submit-status-once.mjs','--test-only','--state-dir',path.resolve(dir),'--scenario',scenario],{cwd:root,env:{PATH:process.env.PATH,NODE_NO_WARNINGS:'1'},stdio:['ignore','pipe','pipe','pipe','pipe']});
  let stdout='',stderr='';child.stdout.on('data',b=>stdout+=b);child.stderr.on('data',b=>stderr+=b);child.once('error',reject);const timeout=setTimeout(()=>{child.kill('SIGTERM');reject(Error('synthetic CLI timeout'));},10000);
  child.stdio[3].on('error',()=>{});child.stdio[4].on('error',()=>{});child.stdio[3].end(JSON.stringify({sourceId:source,credential}));child.stdio[4].end(JSON.stringify(input));
  child.once('exit',code=>{clearTimeout(timeout);resolve({code,stdout,stderr,result:stdout?JSON.parse(stdout):null});});
 });
}
