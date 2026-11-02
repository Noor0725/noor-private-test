// Build the public, synthetic-data-only dynamic showcase, without the private API.
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
const output=path.resolve('dist-showcase');
if(fs.existsSync(output))throw Error('dist-showcase already exists; do not overwrite an existing build');
const shell=spawnSync(process.execPath,['scripts/build-shell.mjs'],{stdio:'inherit'});
if(shell.status!==0)throw Error('Shell build failed');
const {default:html,shellScriptHashes}=await import('../lib/noor/shell-dynamic.mjs');
fs.cpSync('public',output,{recursive:true,errorOnExist:true,force:false,filter:source=>path.basename(source)!=='public-submit.html'});
fs.writeFileSync(path.join(output,'index.html'),html,{flag:'wx'});
fs.copyFileSync('worker/showcase.mjs',path.join(output,'_worker.js'),fs.constants.COPYFILE_EXCL);
fs.writeFileSync(path.join(output,'public-submit.html'),'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>NOOR 展示版</title><body><p>公开展示版仅供浏览，上传和业务提交尚未接通。</p><a href="/">返回首页</a></body></html>',{flag:'wx'});
const policy=`default-src 'self'; script-src 'self' ${shellScriptHashes.join(' ')}; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; frame-src 'none'; object-src 'none'; base-uri 'self'; form-action 'self'`;
fs.writeFileSync(path.join(output,'_headers'),`/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: same-origin\n  Content-Security-Policy: ${policy}\n`,{flag:'wx'});
console.log('Built public dynamic showcase to dist-showcase. Private APIs are disabled.');
