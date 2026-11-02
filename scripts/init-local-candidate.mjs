// Initialize only the candidate's local emulator, never a remote database.
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {getPlatformProxy} from 'wrangler';
process.chdir(fileURLToPath(new URL('../',import.meta.url)));
const proxy=await getPlatformProxy({configPath:path.resolve('dist/server/wrangler.json'),envFiles:[],remoteBindings:false,persist:{path:path.resolve('.wrangler/state/v3')}});
try{for(const [table,file] of [['noor_workspaces','0000_pretty_punisher.sql'],['noor_uploads','0001_purple_magdalene.sql']]){const exists=await proxy.env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").bind(table).first();if(!exists){const statements=fs.readFileSync('drizzle/'+file,'utf8').replace(/--> statement-breakpoint/g,'').split(';').filter(s=>s.trim()).map(s=>proxy.env.DB.prepare(s));await proxy.env.DB.batch(statements);}}
 console.log(JSON.stringify({localOnly:true,existingWorkspaces:(await proxy.env.DB.prepare('SELECT COUNT(*) n FROM noor_workspaces').first()).n}));
}finally{await proxy.dispose();}
