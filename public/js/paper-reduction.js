import {projectCategory} from './business-categories.js';

export const paperReductionLabels=Object.freeze({
 reducing:'降重中', reduction_review:'待确认降重稿', reduction_failed:'降重失败', delivered:'已交付'
});
export const paperRetryPrompt='重新降重将再次消耗写作狗费用，确认继续？';
export const isPaperProject=project=>projectCategory(project?.category)==='论文';
export const paperFilename=name=>typeof name==='string'&&/\.(?:txt|md|tex|docx|pdf)$/i.test(name);
export const paperFinalReduction=(data,record)=>data.files.find(file=>file.id===record?.finalFileId)?.paperReduction;

export function paperOriginal({file,version,sourceVersion}={}){
 if(!file||!version)return null;
 const attachment=sourceVersion?.attachment;
 if(attachment&&!paperFilename(attachment.name))return null;
 const content=sourceVersion?.content||(!attachment?version.content:'');
 if(!attachment&&!content?.trim())return null;
 return {fileId:file.id,versionId:version.id,name:attachment?.name||file.name,content,attachment};
}

export function paperDraft(data,reduction){
 const ref=reduction?.draft;
 const source=ref&&data.workspace.materials.find(item=>item.id===ref.materialId);
 const sourceVersion=source?.versions.find(item=>item.id===ref.versionId);
 if(!sourceVersion)return null;
 return {source,sourceVersion,name:sourceVersion.attachment?.name||source.name,
  content:sourceVersion.content||'',attachment:sourceVersion.attachment};
}

export function paperReductionSnapshot(data){
 // Restoring a backup must never roll back a paid request or reactivate its queue entry.
 const files=data.files.filter(file=>file.paperReduction).map(file=>[file.id,file.paperReduction]);
 const selections=(data.projectRounds||[]).filter(record=>record.finalFileId).map(record=>[record.projectId,record.finalFileId,record.finalRound]);
 return JSON.stringify([files.sort(),selections.sort()]);
}
