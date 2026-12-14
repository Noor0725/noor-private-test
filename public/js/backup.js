import {strictPersonal,keys,walk} from './personal-schema.js';
export {strictPersonal} from './personal-schema.js';
import {WorkflowError} from './workflow-model.js';
export const PERSONAL_STORAGE_KEY='noor.personal.workspace.v2';
import {byteLength,MAX_WORKSPACE_BYTES,validateLocalCapacity,decodeBytes,attachmentFromBytes} from './local-files.js';
const ensure=(v,m)=>{if(!v)throw Error(m);};
export function backupSummary(d){return {agentReports:(d.agentWork?.jobs||[]).reduce((n,j)=>n+(j.reports?.length||0),0),agentJobs:d.agentWork?.jobs.length||0,projects:d.projects.length,tasks:d.tasks.length,outputs:d.files.length,outputVersions:d.files.reduce((n,f)=>n+f.versions.length,0),materials:d.workspace.materials.length,sourceVersions:d.workspace.materials.reduce((n,m)=>n+m.versions.length,0),embeddedFiles:d.workspace.materials.flatMap(m=>m.versions).filter(v=>v.attachment).length,references:d.workspace.references.length,approvals:d.approvals.length,activities:d.activities.length,handoffs:d.workspace.handoffs.length};}
export function makeBackup(d,at=new Date().toISOString()){strictPersonal(d);const text=JSON.stringify({format:'noor-personal-backup',version:2,createdAt:at,data:d});ensure(byteLength(text)<=MAX_WORKSPACE_BYTES,'备份超过 2 MiB 上限');return text;}
export function parseBackup(text){
 ensure(typeof text==='string'&&byteLength(text)<=MAX_WORKSPACE_BYTES,'备份超过 2 MiB 上限');let parsed;try{parsed=JSON.parse(text);}catch{throw Error('备份不是有效 JSON');}walk(parsed);
 let d,legacy=false;
 if(parsed.format!==undefined){keys(parsed,['format','version','createdAt','data'],'备份封装');ensure(parsed.format==='noor-personal-backup'&&parsed.version===2&&Number.isFinite(Date.parse(parsed.createdAt)),'备份格式或版本不兼容');d=parsed.data;ensure(d?.workspace?.schema===2,'新版备份资料结构不兼容');}
 else {d=parsed;legacy=true;ensure(d?.workspace?.schema===1,'仅兼容 v0.4.7 导出的个人 JSON，其他旧格式不支持');}
 strictPersonal(d);d=structuredClone(d);
 if(legacy){d.workspace.schema=2;for(const a of d.approvals)if(a.status==='pending'){a.status='superseded';a.supersededReason='旧备份没有输入版本签名，恢复后须重新送审';}}
 strictPersonal(d);makeBackup(d);return {data:d,legacy,summary:backupSummary(d)};
}
export function replaceFromPreview(storage,preview,{downloaded,confirmed},expectedRaw){
 ensure(downloaded&&confirmed,'请先下载当前备份，并勾选明确确认替换');ensure(storage.getItem(PERSONAL_STORAGE_KEY)===expectedRaw,'工作区已在其他标签页变化，请重新预览并重新备份');
 const restored=strictPersonal(structuredClone(preview));
 if(storage.getItem(PERSONAL_STORAGE_KEY)!==expectedRaw)throw new WorkflowError('其他标签页已更新个人工作区，请重新加载后重试');
 const serialized=JSON.stringify(restored);
 storage.setItem(PERSONAL_STORAGE_KEY,serialized);
 return serialized;
}
