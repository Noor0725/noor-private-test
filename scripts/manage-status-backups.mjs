// Offline backup operator. No remote lookup, cloud restore or credentials are used.
import path from 'node:path';import {pipeJson,projectRoot} from '../lib/status/local-paths.mjs';import {validateRegistry,exact} from '../lib/status/contract.mjs';import {saveStatusBackup,restoreStatusBackupNewDatabase} from '../lib/status/local-backups.mjs';
process.umask(0o077);
async function main(){
 const [mode,...args]=process.argv.slice(2);if(!['--save','--restore-new'].includes(mode))throw Error('invalid_mode');const options={};for(let i=0;i<args.length;i+=2){if(!['--state-dir','--name'].includes(args[i])||!args[i+1]||options[args[i]])throw Error('invalid_arguments');options[args[i]]=args[i+1];}
 const control=await pipeJson(3),backup=await pipeJson(4,8*1024*1024);if(!exact(control,['ownerId','registry'])||typeof control.ownerId!=='string'||!control.ownerId)throw Error('invalid_control');
 const registry=validateRegistry(control.registry),shared={backup,owner:control.ownerId,registry,directory:options['--state-dir']||path.join(projectRoot,'.noor-status-local','backups')};
 const result=mode==='--save'?saveStatusBackup(shared):restoreStatusBackupNewDatabase({...shared,name:options['--name']});process.stdout.write(JSON.stringify({ok:true,mode,...result})+'\n');
}
main().catch(()=>{process.stdout.write(JSON.stringify({ok:false,code:'backup_operation_refused',exitCode:65})+'\n');process.exitCode=65;});
