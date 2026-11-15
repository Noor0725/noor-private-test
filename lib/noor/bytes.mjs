// Workers-safe SHA-256 and byte helpers. The showcase bundle is built for the
// Workers runtime and must not import node:crypto or Buffer.
import {Sha256} from '../../public/js/sha256-stream.js';

function toBytes(data){
 if(typeof data==='string')return new TextEncoder().encode(data);
 if(data instanceof Uint8Array)return data;
 throw Error('摘要输入无效');
}
export function createHash(algorithm){
 if(algorithm!=='sha256')throw Error('不支持的摘要算法');
 const hash=new Sha256();
 return {update(data){hash.update(toBytes(data));return this;},digest(encoding){if(encoding!=='hex')throw Error('不支持的摘要编码');return hash.hex();}};
}
export function decodeLatin1(bytes){
 const view=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes);
 let text='';
 for(let i=0;i<view.length;i++)text+=String.fromCharCode(view[i]);
 return text;
}
