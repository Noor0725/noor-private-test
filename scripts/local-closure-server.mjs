// LOCAL SYNTHETIC HARNESS ONLY. Not imported by any hosted app route or build.
import {projectPathHash} from '../public/js/project-route.js';
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import {Readable} from 'node:stream';
import shell from '../lib/noor/shell.mjs';import staticShell from '../lib/noor/shell-static.mjs';import dynamicShell from '../lib/noor/shell-dynamic.mjs';import {handleNoor} from '../lib/noor/service.mjs';import {READ_ONLY_MAINTENANCE} from '../lib/noor/write-policy.mjs';
import {createStatusRuntime,handleSourceStatus,handleStatusView} from '../lib/status/service.mjs';import {handleStatusBackup} from '../lib/status/backup.mjs';import {openSqlite,initStatusSchema} from '../lib/status/sqlite-db.mjs';import {localDirectory,projectRoot} from '../lib/status/local-paths.mjs';
import {registry,KEYS} from '../tests/status/fixtures.mjs';import {PASSAGE} from '../tests/closure/local-wire.mjs';
const argv=process.argv.slice(2);if(argv.length&&!(argv.length===2&&argv[0]==='--status-name'&&/^[a-z0-9-]{1,60}$/.test(argv[1])))throw Error('invalid_local_server_arguments');
const directory=localDirectory(path.join(projectRoot,'qa/local-closure')),customer=openSqlite(path.join(directory,'customer.sqlite')),status=openSqlite(path.join(directory,(argv[1]||'status')+'.sqlite'));
for(const [table,name]of [['noor_workspaces','0000_pretty_punisher.sql'],['noor_uploads','0001_purple_magdalene.sql']])if(!customer.sql.prepare('SELECT name FROM sqlite_master WHERE name=?').get(table))customer.sql.exec(fs.readFileSync(path.join(projectRoot,'drizzle',name),'utf8'));
initStatusSchema(status.sql);
const fixedOwner='synthetic-local-owner';
const rows=registry(Date.now()).map(g=>({...g,ownerId:fixedOwner,synthetic:true,validFrom:Date.now()-86400000,validUntil:Date.now()+86400000}));
const runtime=createStatusRuntime({db:status.db,registry:rows,keyForSource:g=>KEYS[g.sourceId]});
const bucket={async get(){return null;},async put(){throw Error('SYNTHETIC_PREVIEW_FILES_DISABLED');}};
const mime={'.js':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml','.json':'application/json','.otf':'font/otf','.woff2':'font/woff2','.mp4':'video/mp4'};
const server=http.createServer(async(req,res)=>{
 try{
  if(req.headers.host!=='127.0.0.1:4195'||!['127.0.0.1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)){res.writeHead(403).end();return;}
  if(process.env.NOOR_TEST_REQUEST_LOG)fs.appendFileSync(process.env.NOOR_TEST_REQUEST_LOG,`${req.method} ${new URL(req.url,'http://127.0.0.1:4195').pathname}\n`);
  const url=new URL(req.url,'http://127.0.0.1:4195'),owner=(req.headers.cookie||'').split(';').some(c=>c.trim()==='noor_closure_synthetic_user=1')?fixedOwner:null;
  let data;if(!['GET','HEAD'].includes(req.method)){const chunks=[];let size=0;for await(const b of req){size+=b.length;if(size>4096){res.writeHead(413).end();return;}chunks.push(b);}data=Buffer.concat(chunks);}
  const request=new Request(url,{method:req.method,headers:req.headers,...(data?{body:data}:{})});let response,drop=false;
  const projectRoute=projectPathHash(url.pathname);
  if(url.pathname==='/api/status-report'){
   if(req.headers['oai-sites-authorization']!=='Bearer '+PASSAGE){res.writeHead(401,{'Content-Type':'application/json'}).end('{"error":"synthetic_passage_required"}');return;}
   const fault=path.join(directory,'fault.json');if(fs.existsSync(fault)){const f=JSON.parse(fs.readFileSync(fault,'utf8'));drop=f.next==='drop-reply';fs.writeFileSync(fault,'{}');}
   response=await handleSourceStatus(request,runtime,{readOnly:READ_ONLY_MAINTENANCE});
  }else if(url.pathname==='/api/status-report/view')response=await handleStatusView(request,runtime,owner,{readOnly:READ_ONLY_MAINTENANCE});
  else if(url.pathname==='/api/status-report/backup')response=await handleStatusBackup(request,runtime,owner);
  else if(url.pathname.startsWith('/api/noor/'))response=await handleNoor(request,{DB:customer.db,BUCKET:bucket},owner);
  else if(projectRoute&&['GET','HEAD'].includes(req.method))response=new Response(null,{status:308,headers:{Location:'/'+projectRoute+url.search}});
  else if(url.pathname==='/'&&['GET','HEAD'].includes(req.method)){
   const banner='<aside class="notice" role="status">本机合成来源验收 · 未真实连接 · 不会启动 Agent'+(READ_ONLY_MAINTENANCE?' · 只读维护中':'')+'</aside>';
   const selected=url.searchParams.get('display')==='static'?staticShell:url.searchParams.get('display')==='dynamic'?dynamicShell:shell;
   response=new Response(selected.replace('<section class="stats"',banner+'<section class="stats"'),{headers:{'Content-Type':'text/html; charset=utf-8','Set-Cookie':'noor_closure_synthetic_user=1; Path=/; HttpOnly; SameSite=Strict','Cache-Control':'no-store'}});
  }else if(['GET','HEAD'].includes(req.method)){
   const relative=decodeURIComponent(url.pathname==='/connect/'?'/connect/index.html':url.pathname).replace(/^\//,''),file=path.resolve(projectRoot,'dist/client',relative),base=path.join(projectRoot,'dist/client')+path.sep;
   if(!file.startsWith(base)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return;}
   let noRanges=false;
   if(path.extname(file)==='.mp4'){
    const fault=path.join(directory,'media-fault.json');
    if(fs.existsSync(fault)){const f=JSON.parse(fs.readFileSync(fault,'utf8'));if(f.file===path.basename(file)){noRanges=f.noRanges===true;if(f.fail){res.writeHead(503,{'Content-Type':'text/plain','Cache-Control':'no-store'}).end('Local media test failure');return;}if(Number.isFinite(f.delay))await new Promise(resolve=>setTimeout(resolve,Math.min(2000,Math.max(0,f.delay))));}}
   }
   const bytes=fs.readFileSync(file),headers={'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store','Accept-Ranges':'bytes'};
   if(noRanges)delete headers['Accept-Ranges'];
   const range=!noRanges&&/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'');
   if(range){const start=Number(range[1]),end=Math.min(range[2]?Number(range[2]):bytes.length-1,bytes.length-1);if(start>end||start>=bytes.length){res.writeHead(416,{'Content-Range':`bytes */${bytes.length}`}).end();return;}headers['Content-Range']=`bytes ${start}-${end}/${bytes.length}`;headers['Content-Length']=String(end-start+1);response=new Response(req.method==='HEAD'?null:bytes.subarray(start,end+1),{status:206,headers});}
   else{headers['Content-Length']=String(bytes.length);response=new Response(req.method==='HEAD'?null:bytes,{headers});}
  }else response=new Response('',{status:405});
  if(drop){req.socket.destroy();return;}
  res.writeHead(response.status,Object.fromEntries(response.headers));if(response.body)Readable.fromWeb(response.body).pipe(res);else res.end();
 }catch{if(!res.headersSent)res.writeHead(500,{'Content-Type':'application/json'});res.end('{"error":"local_synthetic_error"}');}
});
server.listen(4195,'127.0.0.1',()=>console.log('LOCAL_SYNTHETIC_READY http://127.0.0.1:4195/#/agents'));
let ending=false;function stop(){if(ending)return;ending=true;server.close(()=>{customer.close();status.close();console.log('LOCAL_SYNTHETIC_STOPPED');process.exit(0);});server.closeAllConnections();}
process.on('SIGTERM',stop);process.on('SIGINT',stop);
