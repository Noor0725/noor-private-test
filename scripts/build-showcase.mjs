// Keep the public display and bundle the separately authenticated text workspace.
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {build} from 'esbuild';
const output=path.resolve('dist-showcase');
if(fs.existsSync(output))throw Error('dist-showcase already exists; do not overwrite an existing build');
const shell=spawnSync(process.execPath,['scripts/build-shell.mjs'],{stdio:'inherit'});
if(shell.status!==0)throw Error('Shell build failed');
const {default:html,shellScriptHashes}=await import('../lib/noor/shell-dynamic.mjs');
fs.cpSync('public',output,{recursive:true,errorOnExist:true,force:false,filter:source=>path.basename(source)!=='public-submit.html'});
fs.writeFileSync(path.join(output,'index.html'),html,{flag:'wx'});
await build({entryPoints:['worker/showcase.mjs'],outfile:path.join(output,'_worker.js'),bundle:true,format:'esm',platform:'browser',target:'es2022',logLevel:'warning'});
fs.writeFileSync(path.join(output,'public-submit.html'),'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>NOOR 展示版</title><body><p>公开展示版仅供浏览，上传和业务提交尚未接通。</p><a href="/">返回首页</a></body></html>',{flag:'wx'});
const policy=`default-src 'self'; script-src 'self' ${shellScriptHashes.join(' ')}; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; frame-src 'none'; object-src 'none'; base-uri 'self'; form-action 'self'`;
fs.writeFileSync(path.join(output,'_headers'),`/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: same-origin\n  Content-Security-Policy: ${policy}\n/connect/*\n  Cache-Control: private, no-store\n  Referrer-Policy: no-referrer\n`,{flag:'wx'});
console.log('Built public display and owner-only synthetic text workspace. Legacy/private upload APIs remain disabled.');
