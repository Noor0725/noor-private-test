// Publish the dynamic presentation and separately authenticated text workspace; retain static source.
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {build} from 'esbuild';
import {retiredStaticClient} from '../public/js/showcase-dynamic-only.js';
const output=path.resolve('dist-showcase');
if(fs.existsSync(output))throw Error('dist-showcase already exists; do not overwrite an existing build');
const shell=spawnSync(process.execPath,['scripts/build-shell.mjs','--public-dynamic-only'],{stdio:'inherit'});
if(shell.status!==0)throw Error('Shell build failed');
const {default:dynamicHtml,shellScriptHashes}=await import('../lib/noor/shell-dynamic.mjs');
const showcaseHtml=html=>html.replace('<html ','<html data-showcase="true" data-dynamic-only="true" ');
fs.cpSync('public',output,{recursive:true,errorOnExist:true,force:false,filter:source=>{
 const relative=path.relative('public',source).split(path.sep).join('/');
 // Keep older dynamic bundles for already-open tabs; omit the retired client
 // modules from every release and stale manifests that advertised such files.
 return relative!=='public-submit.html'&&!retiredStaticClient(relative)&&
  (!/^noor-visual\/[a-f0-9]{24}\/manifest\.json$/.test(relative)||
   JSON.parse(fs.readFileSync(source,'utf8')).core.every(asset=>!retiredStaticClient(asset.path)));
}});
fs.writeFileSync(path.join(output,'index.html'),showcaseHtml(dynamicHtml),{flag:'wx'});
await build({entryPoints:['worker/showcase.mjs'],outfile:path.join(output,'_worker.js'),bundle:true,format:'esm',platform:'browser',target:'es2022',conditions:['worker','browser'],logLevel:'warning'});
fs.writeFileSync(path.join(output,'public-submit.html'),'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>NOOR 展示版</title><body><p>公开展示版的匿名页面不接收上传或业务提交。本人登录后请回首页，切换到云端工作区再上传。此公开提交入口尚未接通。</p><a href="/">返回首页</a></body></html>',{flag:'wx'});
// Pages uses _worker.js as the advanced-mode script. Workers assets must not publish it.
fs.writeFileSync(path.join(output,'.assetsignore'),'_worker.js\n',{flag:'wx'});
const policy=`default-src 'self'; script-src 'self' ${shellScriptHashes.join(' ')}; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; frame-src 'none'; object-src 'none'; base-uri 'self'; form-action 'self'`;
fs.writeFileSync(path.join(output,'_headers'),`/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: same-origin\n  Content-Security-Policy: ${policy}\n/connect/*\n  Cache-Control: private, no-store\n  Referrer-Policy: no-referrer\n`,{flag:'wx'});
console.log('Built public showcase. Anonymous demo stays local. Owner cloud API is login-gated; public, agent, and status-report routes stay closed.');
