// Offline only. No Cloudflare login, upload or workspace mutation.
import {readFile,realpath,lstat,mkdir,writeFile} from 'node:fs/promises';
import {basename,dirname,resolve,relative,isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {assetKey,catalogRecord,requirePpt,slidesMime} from '../lib/noor/ppt-manifest.mjs';

const types={md:'text/markdown',pptx:slidesMime,png:'image/png',jpeg:'image/jpeg',jpg:'image/jpeg',webp:'image/webp'};
const hash=b=>createHash('sha256').update(b).digest('hex');
const quote=v=>v===null?'NULL':typeof v==='number'?String(v):"'"+v.replaceAll("'","''")+"'";
const officeCheck=String.raw`import sys,zipfile,re
from xml.etree import ElementTree as ET
with zipfile.ZipFile(sys.argv[1]) as z:
    names=z.namelist()
    if len(set(names))!=len(names) or 'ppt/presentation.xml' not in names or not any(re.fullmatch(r'ppt/slides/slide[0-9]+\.xml', n) for n in names):raise ValueError("empty or invalid deck")
    if any(re.search(r'(?:^|/)\.\.(?:/|$)|^/|vbaProject|activeX|oleObject|^ppt/comments/',n,re.I) for n in names):raise ValueError("active content or comments")
    for n in names:
        if n.endswith('.rels') and any(a.get('TargetMode')=='External' for a in ET.fromstring(z.read(n))):raise ValueError("external relationships must be reviewed offline")`;

function inspect(f,b,source){
  if(f.mime==='text/markdown'){
    const t=new TextDecoder('utf-8',{fatal:true}).decode(b);
    requirePpt(t.trim()&&!/\/Users\/|\/home\/|file:\/|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}|xsec_token|authorization:\s*bearer/i.test(t),400,'风格卡含私有定位或联系方式');
  }else if(f.mime===slidesMime){
    execFileSync('python3',['-c',officeCheck,source],{stdio:'pipe',timeout:40000});
  }else{
    const ok=f.mime==='image/png'?b.subarray(0,8).toString('hex')==='89504e470d0a1a0a':
      f.mime==='image/jpeg'?b[0]===255&&b[1]===216&&b[2]===255:
        f.mime==='image/webp'&&b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP';
    requirePpt(ok,400,'预览文件类型不符');
  }
}

export async function stageMaterial(inputPath,time=Date.now()){
  const input=await realpath(inputPath),root=dirname(input);
  const {files,clearance,...core}=JSON.parse(await readFile(input,'utf8'));
  requirePpt(clearance?.teamReuse===true&&clearance?.privacyCleared===true&&clearance?.editionReviewed===true&&
    ['original','team-license'].includes(core.rights),403,'未取得共享和隐私审核依据，只能留在本机');
  requirePpt(core.until===null||core.until>time,403,'该版本授权已到期');
  requirePpt(Array.isArray(files)&&files.length>0,400,'未选择文件');
  const rows=[];
  for(const {name,kind,slot} of files){
    requirePpt(typeof name==='string'&&basename(name)===name&&name!=='.'&&name!=='..'&&
      !name.includes('\\')&&(await lstat(resolve(root,name))).isFile(),400,'只读取同目录普通文件');
    const path=await realpath(resolve(root,name));
    requirePpt(dirname(path)===root,400,'文件越出选定目录');
    const b=await readFile(path),mime=types[name.toLowerCase().split('.').at(-1)];
    const f={kind,slot,mime,size:b.length,sha256:hash(b)};inspect(f,b,path);
    rows.push(f);
  }
  const manifest={...core,files:rows};
  const row=await catalogRecord(manifest);
  const columns=Object.keys(row),values=Object.values(row).map(quote);
  const sql='INSERT INTO noor_ppt_assets ('+columns.join(',')+',published_at) VALUES ('+values.join(',')+','+time+');';
  const objects=rows.map((f,i)=>({slot:f.slot,local:files[i].name,key:assetKey(manifest,f),size:f.size,sha256:f.sha256,mime:f.mime}));
  return {sql,objects,pick:{id:core.id,version:core.version,sha256:row.digest}};
}

async function main([input,out]){
  if(!input||!out)throw Error('Expected a manifest path and an empty output directory');
  const target=resolve(out),plan=await stageMaterial(input);
  await mkdir(target,{recursive:true,mode:0o700});
  const parent=await realpath(target),repo=resolve(dirname(fileURLToPath(import.meta.url)),'..');
  const rel=relative(repo,parent);
  if(!rel.startsWith('..')&&!isAbsolute(rel))throw Error('请将材料清单保存在仓库以外');
  await writeFile(resolve(parent,'objects.private.json'),JSON.stringify({pick:plan.pick,objects:plan.objects},null,2),
    {flag:'wx',mode:0o600});
  await writeFile(resolve(parent,'catalog.sql'),plan.sql+'\n',{flag:'wx',mode:0o600});
  console.log(JSON.stringify({id:plan.pick.id,version:plan.pick.version,planned:plan.objects.length,uploaded:0}));
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await main(process.argv.slice(2));
