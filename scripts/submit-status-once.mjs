// Local synthetic test program only. No platform or real source credentials accepted.
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createHash,randomUUID} from 'node:crypto';
import {setupStatus,KEYS} from '../tests/status/fixtures.mjs';
import {normalizeEvent,identifier,exact} from '../lib/status/contract.mjs';
import {handleSourceStatus} from '../lib/status/service.mjs';
import {submitOnce} from '../lib/status/submit-once.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
process.umask(0o077);
globalThis.fetch=()=>{throw Error('NETWORK_DISABLED_IN_SYNTHETIC_PROGRAM');};
function fail(){throw Error('invalid_test_input');}
async function pipeJson(fd){
 const stat=fs.fstatSync(fd);if(!stat.isFIFO()&&!stat.isSocket())fail();
 const stream=fs.createReadStream(null,{fd,autoClose:true}),parts=[];let count=0,timer;
 try{return await Promise.race([(async()=>{for await(const part of stream){count+=part.length;if(count>8192)fail();parts.push(part);}const bytes=Buffer.concat(parts);try{return JSON.parse(bytes.toString('utf8'));}finally{bytes.fill(0);parts.forEach(b=>b.fill(0));}})(),new Promise((_,reject)=>{timer=setTimeout(()=>{stream.destroy();reject(Error('input_timeout'));},2000);})]);}finally{clearTimeout(timer);stream.destroy();}
}
function safeDir(dir){
 const base=path.join(root,'qa'),dest=path.resolve(dir);if(!dest.startsWith(base+path.sep))fail();
 let cur=base;for(const piece of path.relative(base,dest).split(path.sep)){cur=path.join(cur,piece);if(fs.existsSync(cur)&&(!fs.lstatSync(cur).isDirectory()||fs.lstatSync(cur).isSymbolicLink()))fail();}
 fs.mkdirSync(dest,{recursive:true,mode:0o700});return dest;
}
function readPlain(file){const s=fs.lstatSync(file);if(!s.isFile()||s.isSymbolicLink()||s.size>8192)fail();return fs.readFileSync(file,'utf8');}
function atomic(file,text){const temp=file+'.'+randomUUID()+'.tmp';const fd=fs.openSync(temp,'wx',0o600);try{fs.writeFileSync(fd,text);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}fs.renameSync(temp,file);}
async function main(){
 const argv=process.argv.slice(2);if(!argv.includes('--test-only'))fail();
 const opts={};for(let i=0;i<argv.length;i++){if(argv[i]==='--test-only')continue;if(!['--state-dir','--scenario'].includes(argv[i])||i+1>=argv.length||opts[argv[i]])fail();opts[argv[i]]=argv[++i];}
 const dir=safeDir(opts['--state-dir']||path.join(root,'qa/status-once')),scenario=opts['--scenario']||'normal';
 if(!['normal','storage-failure','response-loss','network-failure','unauthorized','maintenance'].includes(scenario))fail();
 const credential=await pipeJson(3),input=await pipeJson(4);
 if(!exact(credential,['sourceId','credential'])||!Object.hasOwn(KEYS,credential.sourceId)||typeof credential.credential!=='string'||!credential.credential.startsWith('SYNTHETIC_ONLY_')||credential.credential.length>256)fail();
 const outbox=path.join(dir,'outbox');fs.mkdirSync(outbox,{mode:0o700,recursive:true});
 let event;if(exact(input,['event'])&&input.event)event=normalizeEvent(input.event);else if(exact(input,['retryEventId'])&&identifier(input.retryEventId)){
  const name=createHash('sha256').update(credential.sourceId+'\n'+input.retryEventId).digest('hex')+'.json';const stored=JSON.parse(readPlain(path.join(outbox,name)));if(stored.sourceId!==credential.sourceId)fail();event=normalizeEvent(stored.event);
 }else fail();
 const filename=createHash('sha256').update(credential.sourceId+'\n'+event.eventId).digest('hex')+'.json',pending=path.join(outbox,filename),text=JSON.stringify({sourceId:credential.sourceId,event});
 if(fs.existsSync(pending)){if(readPlain(pending)!==text)fail();}else atomic(pending,text);
 // This database contains only the fixed synthetic bindings, never customer data.
 const database=path.join(dir,'synthetic-status.sqlite');if(fs.existsSync(database)&&(!fs.lstatSync(database).isFile()||fs.lstatSync(database).isSymbolicLink()))fail();
 const h=setupStatus({file:database,now:Date.now()});fs.chmodSync(database,0o600);
 try{
  if(scenario==='storage-failure')h.db.failBatch=true;
  const key=scenario==='unauthorized'?'SYNTHETIC_ONLY_WRONG_CREDENTIAL_FOR_NEGATIVE_CASE':credential.credential;
  const result=await submitOnce({sourceId:credential.sourceId,event,key,transport:async request=>{
   if(scenario==='network-failure')throw Error('SYNTHETIC_TRANSPORT_FAILURE');
   const response=await handleSourceStatus(request,h.runtime,{readOnly:scenario==='maintenance'});
   if(scenario==='response-loss')throw Error('SYNTHETIC_RESPONSE_LOST');return response;
  }});
  if(result.ok){const receipts=path.join(dir,'receipts');fs.mkdirSync(receipts,{recursive:true,mode:0o700});atomic(path.join(receipts,filename),JSON.stringify({eventId:event.eventId,disposition:result.disposition}));fs.unlinkSync(pending);}
  process.stdout.write(JSON.stringify({...result,eventRetained:!result.ok,syntheticOnly:true,networkUsed:false})+'\n');process.exitCode=result.exitCode;
 }finally{credential.credential=null;h.close();}
}
main().catch(()=>{process.stdout.write(JSON.stringify({ok:false,code:'invalid_test_input_or_local_io',exitCode:64,syntheticOnly:true,networkUsed:false})+'\n');process.exitCode=64;});
