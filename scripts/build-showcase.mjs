// Publish the dynamic presentation and separately authenticated text workspace; retain static source.
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {build} from 'esbuild';
import {orderTemplates} from '../public/js/order-templates.js';
import {intakeFormat} from '../public/js/order-policy.js';
import {compileShells} from './compile-shells.mjs';
import {bundleChapters} from './bundle-chapters.mjs';
import {retiredStaticClient} from '../lib/noor/showcase-dynamic-only.mjs';
const output=path.resolve('dist-showcase');
if(fs.existsSync(output))throw Error('dist-showcase already exists; do not overwrite an existing build');
const {sourceRelease,html:{dynamic:dynamicHtml}}=compileShells({dynamicOnly:true});
const showcaseHtml=html=>html.replace('<html ','<html data-showcase="true" ');
fs.cpSync('public',output,{recursive:true,errorOnExist:true,force:false,filter:source=>{
 const relative=path.relative('public',source).split(path.sep).join('/');
 // Local snapshots depend on build order. Publish the requested modules and pinned archives only.
 if(relative.startsWith('noor-visual/'))return relative.split('/')[1]===sourceRelease;
 return relative!=='public-submit.html'&&!retiredStaticClient(relative);
}});

fs.mkdirSync(path.join(output,'scripts'),{recursive:true});
fs.copyFileSync('scripts/ppt-materials.py',path.join(output,'scripts/ppt-materials.py'),fs.constants.COPYFILE_EXCL);
fs.copyFileSync('scripts/noor-upload.py',path.join(output,'scripts/noor-upload.py'));

const standards=orderTemplates.map(template=>({...template,
 direct:intakeFormat(template),qwj:intakeFormat(template,'qwj')}));
fs.writeFileSync(path.join(output,'scripts/noor-templates.json'),JSON.stringify({schema:1,templates:standards}),{flag:'wx'});

// Pre-bundling archives are relative to noor-visual. New releases also include lazy Connect chunks.
const archives=JSON.parse(fs.readFileSync('scripts/compat/releases.json','utf8'));
for(const [scope,root] of [['visual',path.join(output,'noor-visual')],['pages',output]]){
 for(const [release,digest] of Object.entries(archives[scope])){
  if(!/^(?:pages-)?[a-f0-9]{24}$/.test(release))throw Error('Invalid release name');
  const archive=path.resolve('scripts/compat',release+'.tar.gz');
  if(createHash('sha256').update(fs.readFileSync(archive)).digest('hex')!==digest)throw Error('Release archive differs: '+release);
  if(release!==sourceRelease)execFileSync('tar',['-xzf',archive,'-C',root]);
 }
}
// Keep the standalone letter's entry graph in one request; its Mac adapter loads on demand.
const letterOutput=path.join(output,'connect','bundles');
const letter=await build({
 entryPoints:['public/connect/connect.js'],outdir:letterOutput,entryNames:'[name]-[hash]',chunkNames:'chunk-[hash]',
 bundle:true,splitting:true,minify:true,metafile:true,format:'esm',platform:'browser',target:'es2022'
});
const [entry,entryInfo]=Object.entries(letter.metafile.outputs).find(([,item])=>item.entryPoint==='public/connect/connect.js');
const letterModules=entryInfo.imports.filter(item=>item.kind==='import-statement')
 .map(item=>'/connect/bundles/'+path.basename(item.path));
const letterEntry='/connect/bundles/'+path.basename(entry);
const letterPreloads=letterModules.map(url=>'<link rel="modulepreload" href="'+url+'">').join('\n  ');
const cover=await build({entryPoints:{cover:'public/connect/letter-cover.js'},outdir:letterOutput,entryNames:'[name]-[hash]',
 bundle:true,minify:true,metafile:true,format:'esm',platform:'browser',target:'es2022'});
const coverFile=Object.keys(cover.metafile.outputs)[0],coverEntry='/connect/bundles/'+path.basename(coverFile);
fs.copyFileSync(coverFile,path.join(output,'connect','letter-cover.js'));
fs.appendFileSync(path.join(output,'connect','connect.css'),'\n'+fs.readFileSync('public/css/letter-navigation.css','utf8'));
const letterIndex=path.join(output,'connect','index.html');
fs.writeFileSync(letterIndex,fs.readFileSync(letterIndex,'utf8').replace('  <link rel="stylesheet" href="/css/letter-navigation.css">\n','')
 .replace('<script type="module"',letterPreloads+'\n  <script type="module" data-cover-entry="'+coverEntry+'"').replace('/connect/connect.js',letterEntry));
const {html,scriptHashes:shellScriptHashes,release}=await bundleChapters(output,showcaseHtml(dynamicHtml));
const workspace='/noor-visual/'+release+'/workspace';
fs.writeFileSync(letterIndex,fs.readFileSync(letterIndex,'utf8').replace('</head>',
 '<meta name="noor-workspace-entry" content="'+workspace+'.js '+workspace+'.css">\n</head>'));
const cliDigest=createHash('sha256').update(fs.readFileSync('scripts/noor-upload.py')).digest('hex');
const letterHints='<meta name="noor-upload-sha256" content="'+cliDigest+'"><meta name="noor-letter-modules" content="'+[coverEntry,letterEntry,...letterModules].join(' ')+'">';
fs.writeFileSync(path.join(output,'index.html'),html.replace('</head>',letterHints+'</head>'),{flag:'wx'});
await build({stdin:{contents:"export {default} from './worker/showcase.mjs'",resolveDir:process.cwd(),sourcefile:'pages-entry.mjs'},outfile:path.join(output,'_worker.js'),bundle:true,format:'esm',platform:'browser',target:'es2022',conditions:['worker','browser'],logLevel:'warning'});
fs.writeFileSync(path.join(output,'public-submit.html'),'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=/"><title>NOOR</title><body><a href="/">返回工作台</a></body></html>',{flag:'wx'});
// Pages uses _worker.js as the advanced-mode script. Workers assets must not publish it.
fs.writeFileSync(path.join(output,'.assetsignore'),'_worker.js\n',{flag:'wx'});
const policy=`default-src 'self'; script-src 'self' ${shellScriptHashes.join(' ')}; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; frame-src 'self' blob: https://view.officeapps.live.com; object-src 'none'; base-uri 'self'; form-action 'self'`;
fs.writeFileSync(path.join(output,'_headers'),`/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: same-origin\n  Content-Security-Policy: ${policy}\n/\n  Cache-Control: no-store\n/index.html\n  Cache-Control: no-store\n/noor-visual-sw.js\n  Cache-Control: private, no-store\n/noor-visual/*\n  Cache-Control: public, max-age=31536000, immutable\n/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n/connect/*\n  Referrer-Policy: no-referrer\n/connect/bundles/*\n  Cache-Control: public, max-age=31536000, immutable\n/connect/letter/envelope-v1.webp\n  Cache-Control: public, max-age=31536000, immutable\n`,{flag:'wx'});
console.log('Built the NOOR workspace and its Cloudflare worker.');
