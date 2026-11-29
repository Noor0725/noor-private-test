import {saveTask,registerTextArtifact,savePersonalVersion} from './personal-workspace.js';
export const localLetterResultId=taskId=>'letter-result-'+taskId;
export const textFileForTask=(data,id)=>data.files.find(file=>file.id==='text-'+id);
export function saveTextTask(data,input,now,uid){
 const task=input.id?data.tasks.find(t=>t.id===input.id):null;
 if(input.id&&!task)throw Error('未找到任务，请刷新记录。');
 if(!String(input.content||'').trim())throw Error('请填写任务正文。');
 const values={projectId:task?.projectId||input.projectId,title:input.title,owner:input.owner||'本人',status:input.status||'todo'};
 const changed=!task||['title','owner','status'].some(k=>task[k]!==values[k]);
 const saved=changed?saveTask(data,{...values,id:task?.id},now,uid):task;
 const file=textFileForTask(data,saved.id);
 if(!file)registerTextArtifact(data,{projectId:saved.projectId,name:saved.title+'.md',content:input.content,summary:'个人文字任务正文'},now,'text-'+saved.id);
 else if(file.versions.find(v=>v.id===file.currentVersionId)?.content!==input.content)savePersonalVersion(data,file.id,input.content,'更新个人文字任务正文',now,uid+'-version');
 return saved;
}
