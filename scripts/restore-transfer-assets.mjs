// Rebuild binary display assets from the verified, lossless source transfer.
// Existing files are never replaced; differing existing content stops the build.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const manifest=JSON.parse(fs.readFileSync(path.join(root,'scripts/transfer-assets-manifest.json'),'utf8'));
const digest=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
function safePath(base,relative){
  if(path.isAbsolute(relative)||relative.split('/').some(x=>x==='..'||x===''))throw Error('Invalid asset path');
  const target=path.resolve(base,relative);
  if(!target.startsWith(base+path.sep))throw Error('Asset path escapes directory');
  return target;
}
function checkParents(relative){
  let current=root;
  for(const part of relative.split('/').slice(0,-1)){
    current=path.join(current,part);
    if(fs.existsSync(current)&&fs.lstatSync(current).isSymbolicLink())throw Error('Asset parent is a symbolic link: '+relative);
  }
}
const missing=[];
for(const asset of manifest.assets){
  checkParents(asset.path);
  const dest=safePath(root,asset.path);
  if(!fs.existsSync(dest))missing.push(asset);
  else if(!fs.lstatSync(dest).isFile()||digest(dest)!==asset.sha256)throw Error('Existing asset differs: '+asset.path);
}
if(!missing.length){console.log('All transfer assets already match.');process.exit(0)}
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'noor-v37-restore-'));
try{
  const archive=path.join(tmp,'source.tar.gz'),fd=fs.openSync(archive,'wx'),hash=crypto.createHash('sha256');
  try{
    for(let i=0;i<manifest.parts;i++){
      const name='noor-v37.tar.gz.part-a'+String.fromCharCode(97+i);
      const bytes=fs.readFileSync(path.join(root,name));hash.update(bytes);fs.writeFileSync(fd,bytes);
    }
  }finally{fs.closeSync(fd)}
  if(hash.digest('hex')!==manifest.archiveSha256)throw Error('Source transfer checksum mismatch');
  const extracted=path.join(tmp,'extracted');fs.mkdirSync(extracted);
  const run=spawnSync('tar',['-xzf',archive,'-C',extracted],{stdio:'inherit'});
  if(run.status!==0)throw Error('Verified source transfer could not be extracted');
  for(const asset of missing){const src=safePath(extracted,asset.path);if(!fs.lstatSync(src).isFile()||digest(src)!==asset.sha256)throw Error('Extracted asset checksum mismatch: '+asset.path)}
  for(const asset of missing){const dest=safePath(root,asset.path);checkParents(asset.path);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(safePath(extracted,asset.path),dest,fs.constants.COPYFILE_EXCL)}
  console.log(`Restored ${missing.length} verified display assets.`);
}finally{fs.rmSync(tmp,{recursive:true,force:true})}
