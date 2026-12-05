import {hasInputBinding,reviewContextCurrent} from './input-context.js';
import {validateWorkspace} from './workspace-model.js';
import {isSupportedProjectCategory} from './business-categories.js';
import {paperFinalReduction,paperReductionLabels} from './paper-reduction.js';
export {CATEGORIES} from './business-categories.js';
// Pure local-demo model. All counts and decisions refer to immutable file versions.
export const STORAGE_KEY = 'noor.demo.workflow.v3';
export const AGENTS = ['HERMES','CODEX'];
export class WorkflowError extends Error {}
const ok = (test, field) => { if (!test) throw new WorkflowError(`${field} 缺失或无效`); };
const text = v => typeof v === 'string' && v.trim().length > 0;
const date = v => text(v) && Number.isFinite(Date.parse(v));
const id = v => text(v) && /^[a-zA-Z0-9_-]+$/.test(v);
const array = (data,key,fields) => {
  ok(Array.isArray(data[key]),key); const seen=new Set();
  data[key].forEach((item,i) => {ok(item && typeof item==='object',`${key}[${i}]`);ok(id(item.id)&&!seen.has(item.id),`${key}[${i}].id`);seen.add(item.id); fields.forEach(f=>ok(text(item[f]),`${key}[${i}].${f}`));});
};
export function validateWorkflow(d) {
  ok(d && (d.isDemo===true||d.isDemo===false&&d.workspaceKind==='personal') && d.schema===3,'schema/isDemo');
  array(d,'projects',['name','category','owner','stage','next','description','acceptance','lifecycle']);
  array(d,'tasks',['projectId','title','owner','status']);
  array(d,'files',['projectId','name','type','currentVersionId']);
  array(d,'approvals',['projectId','fileId','versionId','kind','applicant','question','status','createdAt']);
  array(d,'activities',['projectId','title','actor','type','result','detail','at','source']);
  ok(d.preferences && ['standard','compact'].includes(d.preferences.density) && typeof d.preferences.reducedMotion==='boolean','preferences');
  const projects=new Set(d.projects.map(p=>p.id)); const versions=new Set();
  d.projects.forEach(p=>{ok(['active','done','archived'].includes(p.lifecycle),'project.lifecycle');ok(typeof p.deadline==='string' && (!p.deadline || /^\d{4}-\d{2}-\d{2}$/.test(p.deadline) && date(p.deadline)),'project.deadline');});
  d.tasks.forEach(t=>{ok(projects.has(t.projectId),'task.projectId');ok(['todo','done'].includes(t.status),'task.status');});
  d.files.forEach(f=>{
    ok(projects.has(f.projectId),'file.projectId');ok(['text','image','pdf','docx'].includes(f.type),'file.type');ok(Array.isArray(f.versions)&&f.versions.length>0,'file.versions');
    f.versions.forEach(v=>{
      ok(v && id(v.id)&&!versions.has(v.id),'version.id');versions.add(v.id);
      ['label','summary','at'].forEach(k=>ok(text(v[k]),`version.${k}`));ok(date(v.at),'version.at');
      if(f.type==='text') ok(typeof v.content==='string' && v.content.length>0,'version.content');
      else ok(typeof v.url==='string' && /^\.\/assets\/samples\/[a-zA-Z0-9_.-]+$/.test(v.url),'version.url');
      if(v.previewImage) ok(/^\.\/assets\/samples\/[a-zA-Z0-9_.-]+\.png$/.test(v.previewImage),'version.previewImage');
      if(v.previewUrl) ok(/^\.\/assets\/samples\/[a-zA-Z0-9_.-]+\.pdf$/.test(v.previewUrl),'version.previewUrl');
    });
    ok(f.versions.some(v=>v.id===f.currentVersionId),'file.currentVersionId');
  });
  const uniqueReviews=new Set();
  d.approvals.forEach(a=>{
    const f=d.files.find(f=>f.id===a.fileId);
    ok(f && f.projectId===a.projectId && f.versions.some(v=>v.id===a.versionId),'approval.version relation');
    ok(['内容审核','初稿定版'].includes(a.kind),'approval.kind');
    ok(['pending','confirmed','returned','superseded'].includes(a.status),'approval.status');
    ok(typeof a.required==='boolean','approval.required');ok(date(a.createdAt),'approval.createdAt');if(a.decidedAt)ok(date(a.decidedAt),'approval.decidedAt');
    if(a.status==='returned') ok(text(a.comment),'approval.return comment');
    const key=`${a.fileId}/${a.versionId}/${a.kind}/${a.inputSignature||''}`;ok(!uniqueReviews.has(key),'approval duplicate');uniqueReviews.add(key);
  });
  d.activities.forEach(a=>{ok(projects.has(a.projectId),'activity.projectId');ok((d.isDemo?['sample','demo']:['personal']).includes(a.source),'activity.source');ok(date(a.at),'activity.at');if(a.versionId)ok(d.files.some(f=>f.id===a.fileId&&f.versions.some(v=>v.id===a.versionId)),'activity.versionId');if(a.approvalId)ok(d.approvals.some(r=>r.id===a.approvalId),'activity.approvalId');if(a.taskId)ok(d.tasks.some(t=>t.id===a.taskId&&t.projectId===a.projectId),'activity.taskId');});
  validateWorkspace(d);
  return d;
}
export const fileVersion = (d,fileId,versionId) => {const f=d.files.find(f=>f.id===fileId);return f?.versions.find(v=>v.id===(versionId||f.currentVersionId));};
export const currentReviews = (d,projectId) => d.approvals.filter(a=>(!projectId||a.projectId===projectId)&&d.files.some(f=>f.id===a.fileId&&f.currentVersionId===a.versionId)&&reviewContextCurrent(d,a));
export const phaseLabel = Object.freeze({working:'协作中',review:'待我审批',delivered:'已交付'});
export function projectPhase(d,project){
 const record=d.projectRounds?.find(item=>item.projectId===project.id);
 const reduction=paperFinalReduction(d,record);
 if(reduction?.status==='reducing')return 'working';
 if(['reduction_review','reduction_failed'].includes(reduction?.status))return 'review';
 if(record?.finalRound||['done','archived'].includes(project.lifecycle)||
    (!record&&d.workspace?.handoffs?.some(item=>item.projectId===project.id)))return 'delivered';
 const pending=new Set(currentReviews(d,project.id).filter(review=>review.status==='pending').map(review=>review.id));
 const latest=record?.rounds.at(-1);
 if(!latest)return pending.size?'review':'working';
 const ready=latest.assignments.length>0&&latest.assignments.every(({jobId})=>{
  const delivery=d.agentWork?.jobs.find(job=>job.id===jobId)?.deliveries.at(-1);
  return pending.has(delivery?.approvalId);
 });
 return ready?'review':'working';
}
export function projectPhaseCounts(d){
 const result={working:0,review:0,delivered:0};
 for(const project of d.projects)result[projectPhase(d,project)]++;
 return result;
}
export const projectState = (d,p) => paperReductionLabels[paperFinalReduction(d,d.projectRounds?.find(record=>record.projectId===p.id))?.status]||phaseLabel[projectPhase(d,p)];
export const isBlocked = (d,p) => projectPhase(d,p)==='review';
export const counts = d => {
 const {review}=projectPhaseCounts(d);
 return {projects:d.projects.length,running:0,pending:review,blocked:review,files:d.files.length};
};
export function fileState(d,f,versionId=f.currentVersionId) {
  if(d.projects.find(p=>p.id===f.projectId)?.lifecycle==='archived') return '已归档';
  const a=d.approvals.filter(a=>a.fileId===f.id&&a.versionId===versionId&&(versionId!==f.currentVersionId||reviewContextCurrent(d,a)));
  return a.some(a=>a.status==='returned')?'已退回':a.some(a=>a.status==='pending')?'待审核':a.length&&a.every(a=>a.status==='confirmed')?'已确认':a.some(a=>a.status==='superseded')?'已更新版本':'未送审';
}
export const approvalLabel = a => ({pending:'待处理',confirmed:'已确认',returned:'已退回',superseded:'已更新版本'})[a.status];
export function addEvent(d,{projectId,title,type,result,detail,fileId='',actor='本人',versionId='',approvalId='',taskId='',model,reasoningEffort},now,uid) {
  d.activities.unshift({id:uid,projectId,title,actor,type,result,detail,fileId,at:now,source:d.isDemo?'demo':'personal',...(versionId?{versionId}:{}),...(approvalId?{approvalId}:{}),...(taskId?{taskId}:{}),...(model?{model}:{}),...(reasoningEffort?{reasoningEffort}:{})});
}
export function decide(d,approvalId,decision,comment,now,uid) {
  const a=d.approvals.find(a=>a.id===approvalId);ok(a,'审批记录');
  ok(reviewContextCurrent(d,a),'输入版本或模板已变化，请重新送审');
  ok(a.status==='pending','此审批已处理，请勿重复提交');
  ok(d.files.find(f=>f.id===a.fileId)?.currentVersionId===a.versionId,'旧版本不能继续审批');
  ok(['confirmed','returned'].includes(decision),'审批结果');
  if(decision==='returned') ok(text(comment),'退回意见');
  a.status=decision;a.comment=comment.trim();a.decidedAt=now;
  addEvent(d,{projectId:a.projectId,fileId:a.fileId,versionId:a.versionId,approvalId:a.id,title:`${d.isDemo?'模拟':''}${decision==='confirmed'?'确认':'退回'} · ${a.kind}`,type:'审批',result:approvalLabel(a),detail:`仅针对 ${fileVersion(d,a.fileId,a.versionId).label}。${a.comment||'无补充意见。'} 不代表发布或对外交付。`},now,uid);
  return a;
}
export function createProject(d,input,now,uid) {
  ok(text(input.name),'项目名称');ok(isSupportedProjectCategory(input.category),'项目分类');
  ok(!d.projects.some(p=>p.id===uid),'项目标识');
  const p={id:uid,name:input.name.trim(),category:input.category,owner:input.owner.trim()||'本人',stage:input.stage?.trim()||'需求整理',next:input.next?.trim()||'填写验收标准并准备材料',deadline:input.deadline||'',description:input.description.trim()||(d.isDemo?'本地演示项目，尚未启动任何执行。':'待补充项目目标'),acceptance:input.acceptance?.trim()||'待补充验收标准',lifecycle:'active'};
  d.projects.push(p);addEvent(d,{projectId:p.id,title:d.isDemo?'创建演示项目':'创建个人项目',type:'项目',result:'已保存',detail:'记录仅保存在此浏览器，没有启动 Agent。'},now,`${uid}-event`);return p;
}
export function publishTextVersion(d,fileId,content,summary,now,uid,{submit=d.isDemo}={}) {
  const f=d.files.find(f=>f.id===fileId);ok(f&&f.type==='text','仅支持文字演示材料创建新版');
  ok(text(content)&&text(summary),'新版内容和修改说明');ok(!f.versions.some(v=>v.content===content),'内容必须与历史版本不同');
  ok(d.projects.find(p=>p.id===f.projectId)?.lifecycle!=='archived','归档项目不可更新');
  const prior=d.approvals.filter(a=>a.fileId===f.id&&a.versionId===f.currentVersionId);
  prior.filter(a=>a.status==='pending').forEach(a=>a.status='superseded');
  const current=f.versions.find(v=>v.id===f.currentVersionId);const parts=/^v(\d+)\.(\d+)$/.exec(current.label);
  const version={id:uid,label:parts?`v${parts[1]}.${Number(parts[2])+1}`:`v${f.versions.length+1}.0`,content,summary,at:now};f.versions.push(version);f.currentVersionId=uid;
  const kinds=prior.length?prior.map(a=>({kind:a.kind,required:a.required})):[{kind:'内容审核',required:true}];
  if(submit)for(const [i,k] of kinds.entries()) d.approvals.push({id:`${uid}-review-${i}`,projectId:f.projectId,fileId:f.id,versionId:uid,kind:k.kind,required:k.required,applicant:d.isDemo?'本人 · 演示':'本人',question:'确认新版本内容与本次修改是否符合项目验收标准。',status:'pending',createdAt:now});
  addEvent(d,{projectId:f.projectId,fileId:f.id,versionId:uid,title:d.isDemo?'创建演示新版本':'保存文字新版本',type:'文件',result:submit?'等待重新审批':'未送审',detail:`${f.name} ${version.label} 已保存。旧批准不适用于新版本。${submit?'':'需主动选择本版本送审。'}`},now,`${uid}-event`);return version;
}
