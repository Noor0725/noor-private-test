// One explicit run, no daemon/scheduler and no credential lookup. Real mode is opt-in.
import path from 'node:path';import {pipeJson,projectRoot} from '../lib/status/local-paths.mjs';import {runQueuedReport} from '../lib/status/queued-report.mjs';
process.umask(0o077);
async function main(){
 const [mode,...args]=process.argv.slice(2);if(!['--https','--test-local'].includes(mode)||!(args.length===0||(args.length===2&&args[0]==='--state-dir')))throw Error('invalid_arguments');
 const credential=await pipeJson(3),input=await pipeJson(4);let requestImpl;
 try{
  if(mode==='--test-local'){
   const {syntheticRequestImpl,validateSyntheticInjection}=await import('../tests/closure/local-wire.mjs');validateSyntheticInjection(credential);requestImpl=syntheticRequestImpl;
  }
  const result=await runQueuedReport({directory:args[1]||path.join(projectRoot,'.noor-status-local','queues'),credential,input,requestImpl});
  process.stdout.write(JSON.stringify({...result,mode:mode==='--test-local'?'local-synthetic':'https'})+'\n');process.exitCode=result.exitCode;
 }finally{credential.sourceKey=null;credential.passageToken=null;}
}
main().catch(()=>{process.stdout.write(JSON.stringify({ok:false,code:'input_or_local_state_error',exitCode:64})+'\n');process.exitCode=64;});
