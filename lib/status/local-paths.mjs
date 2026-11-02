import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
export const projectRoot=fileURLToPath(new URL('../../',import.meta.url));
export function localDirectory(input){
 const dir=path.resolve(input),allowed=[path.join(projectRoot,'qa'),path.join(projectRoot,'.noor-status-local')];
 if(!allowed.some(base=>dir===base||dir.startsWith(base+path.sep)))throw Error('local_path_refused');
 let current=projectRoot;
 for(const part of path.relative(projectRoot,dir).split(path.sep)){
  current=path.join(current,part);if(fs.existsSync(current)){const s=fs.lstatSync(current);if(!s.isDirectory()||s.isSymbolicLink())throw Error('local_path_refused');}
  else fs.mkdirSync(current,{mode:0o700});
 }
 return dir;
}
export function plainFile(file,{maxBytes=8*1024*1024}={}){const s=fs.lstatSync(file);if(!s.isFile()||s.isSymbolicLink()||s.size>maxBytes)throw Error('local_file_refused');return fs.readFileSync(file);}
export async function pipeJson(fd,maxBytes=8192){
 const s=fs.fstatSync(fd);if(!s.isFIFO()&&!s.isSocket())throw Error('private_pipe_required');
 const stream=fs.createReadStream(null,{fd,autoClose:true}),parts=[];let bytes=0,timer;
 try{return await Promise.race([(async()=>{for await(const p of stream){bytes+=p.length;if(bytes>maxBytes)throw Error('pipe_too_large');parts.push(p);}const b=Buffer.concat(parts);try{return JSON.parse(b.toString('utf8'));}finally{b.fill(0);parts.forEach(p=>p.fill(0));}})(),new Promise((_,reject)=>{timer=setTimeout(()=>{stream.destroy();reject(Error('pipe_timeout'));},3000);})]);}finally{clearTimeout(timer);stream.destroy();}
}
