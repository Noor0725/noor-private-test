import {validateAttachment} from './local-files.js';
import {hasInputBinding,reviewContextCurrent,outdatedInputs,invalidateInputReviews} from './input-context.js';
// Inputs, template selection and manual handoff receipts extend the v3 demo data.
// Run status is derived from the existing output versions and approvals, never copied.
export const TEMPLATES = Object.freeze([
  {id:'lesson',name:'精品课 · 双重审核',categories:['精品课'],description:'整理输入材料，分别确认内容与课程初稿。'},
  {id:'presentation',name:'PPT · 内容到初稿',categories:['PPT'],description:'先审核内容范围，再验收演示初稿。'},
  {id:'document',name:'文档 · 整理与校对',categories:['论文','文案'],description:'整理引用和结构；内容与格式初稿都保留人工节点。'},
  {id:'personal',name:'个人项目 · 人工确认',categories:['个人项目','软件开发'],description:'核对需求和当前版本，由本人决定下一步。'}
]);
export const STEPS = Object.freeze([
  {id:'inputs',name:'输入材料',actor:'本人',description:'从资料库引用具体来源版本。输入材料可被多个项目引用。'},
  {id:'content',name:'内容整理',actor:'按项目分工',description:'准备可审核的内容版本。当前仅展示本地文件，无 Agent 执行。'},
  {id:'content-review',name:'内容审核',actor:'本人 · 人工',description:'确认内容范围、依据与验收要求。决定绑定具体文件版本。'},
  {id:'draft',name:'初稿整理',actor:'按项目分工',description:'查看已保存的制作输出。已有文件不表示真实制作已执行。'},
  {id:'draft-review',name:'初稿验收',actor:'本人 · 人工',description:'逐项核对初稿；与内容审核独立，不替代对外交付授权。'},
  {id:'handoff',name:'交接记录',actor:'本人',description:'人工确认两类审批后，可记录人工交接。不会发送文件或调用 Agent。'}
]);
const text=v=>typeof v==='string'&&v.trim().length>0;
const id=v=>text(v)&&/^[a-zA-Z0-9_-]+$/.test(v);
const check=(condition,message)=>{if(!condition)throw new Error(message);};
const arrayUnique=(items,label,key=x=>x.id)=>{
  check(Array.isArray(items),`${label} 缺失或无效`);const seen=new Set();
  for(const item of items){check(item&&typeof item==='object'&&!seen.has(key(item)),`${label} 存在无效或重复记录`);seen.add(key(item));}
};
export const emptyWorkspace=()=>({schema:1,materials:[],references:[],plans:[],handoffs:[]});
export function migrateWorkspace(data,seed=emptyWorkspace()) {
  const d=structuredClone(data);
  if(d.workspace===undefined){d.workspace=structuredClone(seed);d.workspace.references=d.workspace.references.filter(r=>d.projects.some(p=>p.id===r.projectId));d.workspace.plans=d.workspace.plans.filter(r=>d.projects.some(p=>p.id===r.projectId));}
  validateWorkspace(d);return d;
}
export function validateWorkspace(d){
  if(d.workspace===undefined)return d; // Existing v3 records remain readable.
  const w=d.workspace;check(w&&[1,2].includes(w.schema),'资料库版本无效');
  arrayUnique(w.materials,'输入材料');arrayUnique(w.references,'资料引用',r=>`${r.projectId}/${r.materialId}`);arrayUnique(w.plans,'项目流程',r=>r.projectId);arrayUnique(w.handoffs,'交接记录');
  const allVersions=new Set();
  for(const m of w.materials){
    check(m.archiveShelf===undefined||['incoming','templates','final'].includes(m.archiveShelf),'资料分库无效');
    check(id(m.id)&&text(m.name)&&text(m.source)&&['text','image','pdf','restricted'].includes(m.type),'输入材料字段缺失或无效');
    arrayUnique(m.versions,'来源版本');check(m.versions.length>0,'来源版本不能为空');
    for(const v of m.versions){
      check(id(v.id)&&!allVersions.has(v.id)&&text(v.label)&&text(v.summary),'来源版本字段缺失或重复');allVersions.add(v.id);
      if(v.attachment){check(!d.isDemo&&w.schema===2,'文件入库仅用于新版个人工作区');validateAttachment(v.attachment);check(m.type===(v.attachment.mime==='application/octet-stream'?'restricted':v.attachment.mime==='application/pdf'?'pdf':v.attachment.mime.startsWith('image/')?'image':'text'),'附件类型不符');}
      if(m.type==='text')check(text(v.content),'来源文字不能为空');
      else if(!v.attachment)check(/^\.\/assets\/samples\/[a-zA-Z0-9_.-]+$/.test(v.url||''),'来源文件路径无效');
      if(v.previewImage)check(/^\.\/assets\/samples\/[a-zA-Z0-9_.-]+\.png$/.test(v.previewImage),'来源预览路径无效');
    }
    check(m.versions.some(v=>v.id===m.currentVersionId),'来源当前版本不存在');
  }
  for(const r of w.references)check(d.projects.some(p=>p.id===r.projectId)&&materialVersion(d,r.materialId,r.versionId),'资料引用不存在的项目或版本');
  for(const p of w.plans)check(d.projects.some(x=>x.id===p.projectId)&&TEMPLATES.some(x=>x.id===p.templateId),'项目流程模板无效');
  for(const h of w.handoffs){
    check(id(h.id)&&d.projects.some(p=>p.id===h.projectId)&&text(h.note)&&text(h.recipient)&&Number.isFinite(Date.parse(h.at))&&h.source===(d.isDemo?'demo':'personal'),'交接记录字段无效');
    check(text(h.signature)&&Array.isArray(h.outputs)&&Array.isArray(h.inputs),'交接版本快照无效');
    for(const o of h.outputs)check(d.files.some(f=>f.id===o.fileId&&f.projectId===h.projectId&&f.versions.some(v=>v.id===o.versionId)),'交接输出版本不存在');
    for(const r of h.inputs)check(materialVersion(d,r.materialId,r.versionId),'交接来源版本不存在');
  }
  return d;
}
export const materialVersion=(d,mid,vid)=>{const m=d.workspace?.materials.find(m=>m.id===mid);return m?.versions.find(v=>v.id===(vid||m.currentVersionId));};
export const projectReferences=(d,pid)=>(d.workspace?.references||[]).filter(r=>r.projectId===pid);
export function runForProject(d,pid){
  const project=d.projects.find(p=>p.id===pid);if(!project)return null;
  const template=TEMPLATES.find(t=>t.id===d.workspace?.plans.find(p=>p.projectId===pid)?.templateId)||TEMPLATES.find(t=>t.categories.includes(project.category))||TEMPLATES[3];
  const files=d.files.filter(f=>f.projectId===pid),reviews=d.approvals.filter(a=>a.projectId===pid&&files.some(f=>f.id===a.fileId&&f.currentVersionId===a.versionId)&&reviewContextCurrent(d,a));
  const content=reviews.filter(a=>a.kind==='内容审核'),draft=reviews.filter(a=>a.kind==='初稿定版'),references=projectReferences(d,pid);
  const reviewState=list=>!list.length?'待准备':list.some(a=>a.status==='returned')?'待修改':list.some(a=>a.status!=='confirmed')?'待人工审核':'已确认';
  const outdated=outdatedInputs(d,pid);
  const allApproved=!outdated&&content.length>0&&draft.length>0&&files.every(f=>reviews.some(a=>a.fileId===f.id))&&reviews.filter(a=>a.required||a.kind==='内容审核'||a.kind==='初稿定版').every(a=>a.status==='confirmed');
  const outputs=files.map(f=>({fileId:f.id,versionId:f.currentVersionId})).sort((a,b)=>a.fileId.localeCompare(b.fileId));
  const inputs=references.map(({materialId,versionId})=>({materialId,versionId})).sort((a,b)=>a.materialId.localeCompare(b.materialId));
  const signature=JSON.stringify({template:template.id,outputs,inputs});
  const handoffs=(d.workspace?.handoffs||[]).filter(h=>h.projectId===pid);
  const currentHandoff=handoffs.find(h=>h.signature===signature&&allApproved);
  const canHandoff=project.lifecycle==='active'&&allApproved&&references.length>0&&!currentHandoff;
  const states=[references.length?'已引用':'待准备',content.length?'已有材料':'待准备',reviewState(content),draft.length?(d.isDemo?'已有示例产物':'已有产物'):'待准备',reviewState(draft),currentHandoff?(d.isDemo?'已记录（演示）':'已记录'):canHandoff?'可记录交接':'等待人工确认'];
  const steps=STEPS.map((s,i)=>({...s,state:states[i],reviews:i===2?content:i===4?draft:[],ready:[0,1,3].includes(i)?![ '待准备'].includes(states[i]):states[i]==='已确认'||!!(i===5&&currentHandoff)}));
  const current=steps.find(s=>!s.ready)||steps.at(-1);
  const reason=outdated?'来源有更新版本，请明确更新项目引用，再重新送审；旧批准与交接不适用于新输入。':project.lifecycle!=='active'?'此项目已完成或归档，交接记录保持只读。':!references.length?'请先在资料库引用输入材料。':!content.length||!draft.length?'需要内容审核和初稿验收两类材料与审批。':!allApproved?'仍有人工审批未确认；退回与新版材料需重新处理。':currentHandoff?'此组版本已记录交接，无需重复提交。':(d.isDemo?'两类人工审批已确认，可记录演示交接。':'两类人工审批已确认，可保存人工交接记录。');
  return {outdated,project,template,files,reviews,references,steps,current,outputs,inputs,signature,handoffs,currentHandoff,canHandoff,reason};
}
function event(d,pid,title,type,detail,now,uid){d.activities.unshift({id:uid,projectId:pid,title,type,detail,actor:'本人',result:d.isDemo?'已保存 · 演示':'已保存',fileId:'',at:now,source:d.isDemo?'demo':'personal'});}
export function linkMaterial(d,{materialId,versionId,projectId},now,uid){
  check(d.workspace,'资料库尚未就绪');const p=d.projects.find(p=>p.id===projectId),m=d.workspace.materials.find(m=>m.id===materialId),v=materialVersion(d,materialId,versionId);
  check(p&&p.lifecycle==='active','请选择未完成、未归档的项目');check(m&&v,'来源版本不存在');
  const old=d.workspace.references.find(r=>r.projectId===projectId&&r.materialId===materialId);
  check(old?.versionId!==versionId,'此项目已引用该版本，无需重复关联');
  if(old)old.versionId=versionId;else d.workspace.references.push({materialId,versionId,projectId});
  invalidateInputReviews(d,[projectId]);
  event(d,projectId,old?'更新资料引用版本':'关联输入材料','资料',`${m.name} ${v.label} 已绑定到项目。原文件未复制或覆盖；其他项目的引用版本保持不变。`,now,uid);
}
export function setTemplate(d,projectId,templateId,now,uid){
  check(d.workspace,'工作流尚未就绪');const run=runForProject(d,projectId);check(run&&run.project.lifecycle==='active','请选择未完成、未归档的项目');
  check(TEMPLATES.some(t=>t.id===templateId),'模板不存在');check(run.template.id!==templateId,'项目已使用此模板');
  const old=d.workspace.plans.find(p=>p.projectId===projectId);if(old)old.templateId=templateId;else d.workspace.plans.push({projectId,templateId});
  invalidateInputReviews(d,[projectId]);
  event(d,projectId,'选择流程模板','工作流','仅更改本地流程组织，不重置审批、不执行任务、不调用 Agent。',now,uid);
}
export function recordHandoff(d,projectId,recipient,note,now,uid){
  check(d.workspace,'工作流尚未就绪');const run=runForProject(d,projectId);check(run?.canHandoff,run?.reason||'未找到项目');
  check(['本人','HERMES','CODEX','GROK BOT','GEMINI'].includes(recipient),'请选择演示接收方');check(text(note),'请填写交接说明');check(!d.workspace.handoffs.some(h=>h.id===uid),'重复交接记录');
  d.workspace.handoffs.unshift({id:uid,projectId,recipient,note:note.trim(),at:now,source:d.isDemo?'demo':'personal',signature:run.signature,outputs:run.outputs,inputs:run.inputs});
  event(d,projectId,d.isDemo?'记录人工交接（演示）':'记录人工交接','交接',`${d.isDemo?'演示接收方':'记录接收方'}：${recipient}。${note.trim()} 仅保存版本快照，未发送、未执行，不代表对外交付。`,now,`${uid}-event`);
}
export function createSource(d,{name,source,content},uid){
  check(d.workspace,'资料库尚未就绪');check(text(name)&&name.trim().length<=160&&text(source)&&source.trim().length<=200&&text(content)&&content.length<=30000,'请填写资料名称、来源与正文，并遵守长度限制');
  check(id(uid)&&!d.workspace.materials.some(m=>m.id===uid),'资料标识重复或无效');
  const m={id:uid,name:name.trim(),source:source.trim(),type:'text',currentVersionId:uid+'-v1',versions:[{id:uid+'-v1',label:'v1.0',summary:'本地创建的文字输入材料',content}]};
  d.workspace.materials.push(m);return m;
}
export function updateSource(d,materialId,content,summary,uid){
  const m=d.workspace?.materials.find(m=>m.id===materialId);check(m&&m.type==='text','仅文字输入材料支持在本地创建新版');
  check(text(content)&&content.length<=30000&&text(summary)&&summary.length<=1000,'请填写新版内容与修改说明');check(!m.versions.some(v=>v.content===content),'内容必须与历史版本不同');
  check(id(uid)&&!d.workspace.materials.some(m=>m.versions.some(v=>v.id===uid)),'来源版本标识重复或无效');
  const current=materialVersion(d,m.id),parts=/^v(\d+)\.(\d+)$/.exec(current.label);
  const v={id:uid,label:parts?`v${parts[1]}.${Number(parts[2])+1}`:`v${m.versions.length+1}.0`,summary:summary.trim(),content};
  m.versions.push(v);m.currentVersionId=uid;invalidateInputReviews(d,d.workspace.references.filter(r=>r.materialId===m.id).map(r=>r.projectId));return v; // Project references remain pinned.
}

export function saveFileSource(d,{materialId,name,source,attachment,content,summary,archiveShelf},uid){
 check(archiveShelf===undefined||['incoming','templates'].includes(archiveShelf),'请选择来件或母版分库');
 check(hasInputBinding(d),'文件入库仅用于新版个人工作区');validateAttachment(attachment);
 check(text(source)&&source.length<=200&&text(summary)&&summary.length<=1000,'请填写来源与版本说明');
 const type=attachment.mime==='application/octet-stream'?'restricted':attachment.mime==='application/pdf'?'pdf':attachment.mime.startsWith('image/')?'image':'text';
 check(id(uid)&&!d.workspace.materials.some(m=>m.id===uid||m.versions.some(v=>v.id===uid)),'文件版本标识重复');
 let m=materialId?d.workspace.materials.find(m=>m.id===materialId):null;
 check(!materialId||m&&m.type===type,'新版文件必须与原资料类型一致');
 if(type==='text')check(text(content),'文字内容不能为空');
 if(m)check(!m.versions.some(v=>attachment.fileId?v.attachment?.sha256===attachment.sha256:v.attachment?.base64===attachment.base64),'文件内容与历史版本相同');
 const v={id:uid+'-file',label:m?`v1.${m.versions.length}`:'v1.0',summary:summary.trim(),attachment,...(type==='text'?{content}:{})};
 if(m){m.versions.push(v);m.currentVersionId=v.id;}else{check(text(name)&&name.length<=160,'请填写资料名称');m={id:uid,name:name.trim(),source:source.trim(),type,...(archiveShelf?{archiveShelf}:{}),currentVersionId:v.id,versions:[v]};d.workspace.materials.push(m);}
 invalidateInputReviews(d,d.workspace.references.filter(r=>r.materialId===m.id).map(r=>r.projectId));return m;
}
