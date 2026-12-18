import {availableReviewKinds} from './input-context.js';
import {escapeHtml as e,formActions} from './markup.js';
import {fileVersion} from './workflow-model.js';
import {projectOrderFields} from './order-views.js';
import {projectCategoryOptions} from './business-categories.js';
const field=(label,name,value='',max=160,required=false)=>`<label>${label}<input name="${name}" value="${e(value)}" maxlength="${max}" ${required?'required':''}></label>`;
const area=(label,name,value='',max=2000,required=false,rows=3)=>`<label>${label}<textarea name="${name}" maxlength="${max}" rows="${rows}" ${required?'required':''}>${e(value)}</textarea></label>`;
export function personalProjectForm(project,{template,locked=false,record}={}){
 const category=project?.category||template?.label;
 return `<form id="personal-project-form"${project?` data-project="${e(project.id)}"`:''}${template?` data-template="${template.id}"`:''}>
  <div class="project-form-fields">
   ${field('项目名称','name',project?.name,160,true)}
   <div class="project-form-meta">
    <label>业务类型<select name="category"${locked?' disabled':''}>${projectCategoryOptions(category).map(([value,label])=>`<option value="${e(value)}"${category===value?' selected':''}>${e(label)}</option>`).join('')}</select></label>
    ${projectOrderFields(project,template,locked,record)}
   </div>
   <label>项目需求<textarea name="description" maxlength="2000" rows="2" placeholder="${e(template?.intake)}"${locked?' readonly':''}>${e(project?.description)}</textarea></label>
   <label>验收标准<textarea name="acceptance" maxlength="2000" rows="2"${locked?' readonly':''}>${e(project?.acceptance||template?.acceptance)}</textarea></label>
   <details class="night-disclosure"><summary>负责人、阶段与下一步</summary><div class="project-form-meta">
    ${field('负责人','owner',project?.owner||'本人',80)}
    ${field('当前阶段','stage',project?.stage||'需求整理')}
   </div>
    ${area('下一步','next',project?.next||'',500,false,2)}
   </details>
  </div>
  <div class="project-form-actions">${formActions(project?'保存修改':'创建项目')}</div>
 </form>`;
}
export function taskForm(pid,t){return `<form id="personal-task-form" data-project="${e(pid)}" ${t?`data-task="${e(t.id)}"`:''}>${field('任务名称','title',t?.title,200,true)}${field('任务负责人','owner',t?.owner||'本人',80)}<label>任务状态<select name="status"><option value="todo" ${t?.status!=='done'?'selected':''}>待处理</option><option value="done" ${t?.status==='done'?'selected':''}>已完成</option></select></label><p class="notice">任务由你手动记录和完成，不会触发自动执行。</p>${formActions(t?'保存任务修改':'新增任务')}</form>`;}
export function artifactForm(d,pid){return `<form id="personal-artifact-form"><label>所属项目<select name="projectId" required>${d.projects.filter(p=>p.lifecycle==='active').map(p=>`<option value="${e(p.id)}" ${p.id===pid?'selected':''}>${e(p.name)}</option>`).join('')}</select></label>${field('产物名称','name','',160,true)}${area('文字正文','content','',30000,true,8)}${area('版本说明','summary','首次登记',1000,true,2)}<p class="notice">保存为 v1.0，状态为“未送审”。登记不会自动进入审批队列，也不会发送给 AI。</p>${formActions('登记文字产物')}</form>`;}
export function submitForm(d,fileId,versionId){const f=d.files.find(f=>f.id===fileId),v=fileVersion(d,fileId,versionId);if(!f||!v)return '';
 const kinds=availableReviewKinds(d,fileId,versionId);
 return `<form id="personal-review-form" data-file="${e(fileId)}" data-version="${e(versionId)}"><p><strong>${e(f.name)} · ${e(v.label)}</strong></p><p class="notice">绑定当前输入：${e(d.workspace.references.filter(r=>r.projectId===f.projectId).map(r=>{const m=d.workspace.materials.find(m=>m.id===r.materialId);return m.name+' '+m.versions.find(v=>v.id===r.versionId).label;}).join('；')||'无输入引用')}。来源或流程模板变化后须重新送审。</p><p class="notice">本次只提交这个版本。通过审批不会执行 Agent、发送文件或发布网站。</p><label>审批类型<select name="kind" required>${kinds.map(k=>`<option>${k}</option>`).join('')}</select></label>${area('本次审批要求','question','请核对本版本是否符合项目目标与验收标准。',2000,true)}${formActions('提交此版本审批')}</form>`;}
