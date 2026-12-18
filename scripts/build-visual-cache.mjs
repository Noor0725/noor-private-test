import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {retiredStaticClient} from '../lib/noor/showcase-dynamic-only.mjs';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const mime=file=>({js:'text/javascript',mjs:'text/javascript',css:'text/css',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',svg:'image/svg+xml',webp:'image/webp',gif:'image/gif',avif:'image/avif',mp4:'video/mp4',otf:'font/otf',ttf:'font/ttf',woff:'font/woff',woff2:'font/woff2'})[file.split('.').at(-1).toLowerCase()];
function files(directory){return fs.existsSync(directory)?fs.readdirSync(directory,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(path.join(directory,e.name)):[path.join(directory,e.name)]):[];}
export function buildVisualRelease({root=process.cwd(),dynamicOnly=false}={}){
 const pub=path.join(root,'public'),lockPath=path.join(root,'scripts/visual-assets-lock.json');
 const prior=fs.existsSync(lockPath)?JSON.parse(fs.readFileSync(lockPath,'utf8')):{};
 const assets=files(path.join(pub,'assets')).filter(file=>/\.(?:jpe?g|png|svg|webp|gif|avif|mp4|otf|ttf|woff2?)$/i.test(file)).sort().map(file=>{
  const resource='/'+path.relative(pub,file).split(path.sep).join('/'),bytes=fs.readFileSync(file),hash=sha(bytes);
  if(prior[resource]&&prior[resource]!==hash)throw Error(`Public visual bytes changed under an existing filename: ${resource}. Keep the original and use a new versioned filename; do not mix cached releases.`);
  return {path:resource,size:bytes.length,sha256:hash,type:mime(file)};
 });
 const sources=['js','css'].flatMap(directory=>files(path.join(pub,directory))).filter(file=>/\.(?:js|mjs|css)$/.test(file)).filter(file=>!dynamicOnly||!retiredStaticClient(path.relative(pub,file).split(path.sep).join('/'))).sort().map(file=>({path:path.relative(pub,file).split(path.sep).join('/'),body:fs.readFileSync(file,'utf8').replaceAll('../assets/','/assets/'),type:mime(file)}));
 const release=sha(JSON.stringify({sources,assets})).slice(0,24),prefix='/noor-visual/'+release+'/';
 const directory=path.join(pub,'noor-visual',release),core=[];
 for(const source of sources){const target=path.join(directory,source.path);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,source.body);core.push({path:prefix+source.path,size:Buffer.byteLength(source.body),sha256:sha(source.body),type:source.type});}
 const manifest={schema:1,generatedBy:'NOOR visual cache build v1',release,core,assets};
 const worker=`import {createVisualCache} from '${prefix}js/visual-cache-sw-runtime.js';\nconst runtime=createVisualCache({manifest:${JSON.stringify(manifest)},origin:self.location.origin});\nself.addEventListener('install',event=>event.waitUntil(runtime.install({firstInstall:!self.registration.active})));\nself.addEventListener('activate',event=>event.waitUntil(runtime.activate({claim:()=>self.clients.claim()})));\nself.addEventListener('fetch',event=>{if(runtime.matches(event.request))event.respondWith(runtime.handle(event.request,{waitUntil:promise=>event.waitUntil(promise)}));});\nself.addEventListener('message',event=>{const data=event.data,client=event.source?.id;if(!client)return;if(data?.type==='NOOR_VISUAL_READY'&&event.source.type==='window')event.waitUntil(runtime.pageReady());else if(data?.type==='NOOR_VISUAL_SEED')event.waitUntil(runtime.seed(data.paths).then(ok=>event.ports[0]?.postMessage({ok})).catch(()=>event.ports[0]?.postMessage({ok:false})));else if(data?.type==='NOOR_VISUAL_CANCEL')runtime.cancel(client,data.id);else if(data?.type==='NOOR_VISUAL_WARM')event.waitUntil(runtime.warm(data.path,client,data.id).then(ok=>event.ports[0]?.postMessage({ok})).catch(()=>event.ports[0]?.postMessage({ok:false})));});\n`;
 fs.writeFileSync(path.join(pub,'noor-visual-sw.js'),worker);
 fs.writeFileSync(path.join(directory,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
 // This directory is generated only: retain the current and newest previous
 // complete snapshot, not every transient QA build. Original sources/assets
 // are never removed or rewritten.
 const previous=fs.readdirSync(path.join(pub,'noor-visual')).filter(name=>name!==release&&/^[a-f0-9]{24}$/.test(name)).flatMap(name=>{const file=path.join(pub,'noor-visual',name,'manifest.json');try{const saved=JSON.parse(fs.readFileSync(file,'utf8'));return saved.schema===1&&saved.release===name&&Array.isArray(saved.core)?[{name,at:fs.statSync(file).mtimeMs}]:[];}catch{return [];}}).sort((a,b)=>b.at-a.at);
 for(const old of previous.slice(1))fs.rmSync(path.join(pub,'noor-visual',old.name),{recursive:true});
 fs.writeFileSync(lockPath,JSON.stringify({...prior,...Object.fromEntries(assets.map(a=>[a.path,a.sha256]))},null,2)+'\n');
 // Only core JS/CSS is copied. Media stays byte-for-byte at its existing public
 // versioned filename, with a build-time immutability guard above.
 return {release,manifest,rewriteShell:html=>html.replace(/((?:src|href|data-(?:static|dynamic)-css)=")\.?(?:\/)?((?:js|css)\/[^"?#]+)(")/g,(_all,start,file,end)=>start+prefix+file+end)};
}
