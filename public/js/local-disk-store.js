import {validatePersonalWorkspace} from './personal-schema.js';
import {emptyPersonalWorkspace,createPersonalProject,editPersonalProject} from './personal-workspace.js';
export const DISK_NOTICE='项目与选中的附件保存到这台 Mac 的 NOOR 本地工作区。不会上传到公开网站。';
async function request(method='GET',body,signal){
 const response=await fetch('/local-api/workspace',{method,signal,credentials:'same-origin',cache:'no-store',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});
 let value;try{value=await response.json();}catch{throw Error('请通过“启动新版.command”打开本机工作区。');}
 if(!response.ok){const error=Error(value.error||'本机保存失败，输入已保留。');error.code=response.status===409?'conflict':'storage';throw error;}
 return {revision:value.revision,raw:String(value.revision),data:validatePersonalWorkspace(value.data)};
}
export function createDiskProjectStore(){
 const store={
  read:signal=>request('GET',undefined,signal),
  async backup(){const current=await store.read();return JSON.stringify({format:'noor.local-workspace/2',revision:current.revision,data:current.data},null,2);},
  async saveData({expectedRaw,data}){validatePersonalWorkspace(data);return request('PUT',{revision:Number(expectedRaw),data});},
  async saveProject({expectedRaw,projectId,input,now,id}){
   const current=await store.read();if(current.raw!==expectedRaw){const error=Error('记录已在另一页面更新。请刷新并核对，输入仍保留。');error.code='conflict';throw error;}
   const data=structuredClone(current.data),project=projectId?editPersonalProject(data,projectId,input,now,id):createPersonalProject(data,input,now,id);
   return {...await store.saveData({expectedRaw,data}),project};
  },
  async importProjects({expectedRaw,text}){
   const parsed=JSON.parse(text);if(!['noor.local-workspace/2','noor.business.local-projects/1'].includes(parsed.format))throw Error('不是 NOOR 项目备份。');
   const incoming=validatePersonalWorkspace(parsed.data),current=await store.read();
   if(current.raw!==expectedRaw){const error=Error('记录已有更新，请刷新后重新导入。');error.code='conflict';throw error;}
   const data=structuredClone(current.data);
   for(const key of ['projects','tasks','files','approvals','activities']){
    const ids=new Set(data[key].map(item=>item.id));
    if(incoming[key].some(item=>ids.has(item.id)))throw Error('备份包含已有记录，未导入；原数据保持不变。');
    data[key].push(...incoming[key]);
   }
   for(const key of ['materials','references','plans','handoffs']){
    const ids=new Set(data.workspace[key].map(item=>item.id));
    if(incoming.workspace[key].some(item=>ids.has(item.id)))throw Error('备份包含重复资料，未导入。');
    data.workspace[key].push(...incoming.workspace[key]);
   }
   if(incoming.agentWork)throw Error('暂不导入智能体执行记录。');
   return store.saveData({expectedRaw,data});
  }
 };return store;
}
