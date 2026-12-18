import {orderProblem, reviewProblem} from './order-policy.js';
import {hasInputBinding,inputSignature,REVIEW_KINDS,availableReviewKinds,outdatedInputs} from './input-context.js';
import {emptyWorkspace} from './workspace-model.js';
import {WorkflowError,createProject,addEvent,publishTextVersion} from './workflow-model.js';
import {isSupportedProjectCategory} from './business-categories.js';
export const emptyPersonalWorkspace=()=>({isDemo:false,workspaceKind:'personal',schema:3,projects:[],tasks:[],files:[],approvals:[],activities:[],preferences:{density:'standard',reducedMotion:false},workspace:{...emptyWorkspace(),schema:2}});
const ensure=(test,message)=>{if(!test)throw new WorkflowError(message);};
const string=(value,label,max,required=true)=>{ensure(typeof value==='string'&&value.trim().length<=max&&(!required||value.trim().length>0),`请填写${label}（最多 ${max} 字）`);return value.trim();};
export const requirePersonal=d=>ensure(d?.isDemo===false&&d.workspaceKind==='personal','请切换到个人工作区');
const unique=(d,id)=>ensure(typeof id==='string'&&/^[a-zA-Z0-9_-]+$/.test(id)&&![...d.projects,...d.tasks,...d.files,...d.approvals,...d.activities,...d.files.flatMap(f=>f.versions)].some(x=>x.id===id),'记录标识重复或无效');
const editable=(d,pid)=>{requirePersonal(d);const p=d.projects.find(p=>p.id===pid);ensure(p&&p.lifecycle==='active','请选择进行中的项目');return p;};
function projectInput(input,existingCategory){
 const fields={name:string(input.name,'项目名称',160),category:input.category,owner:string(input.owner??'','负责人',80,false)||'本人',description:string(input.description??'','项目目标',2000,false),acceptance:string(input.acceptance??'','验收标准',2000,false),stage:string(input.stage??'','当前阶段',160,false),next:string(input.next??'','下一步',500,false),deadline:input.deadline??''};
 ensure(isSupportedProjectCategory(fields.category)||(existingCategory!=null&&fields.category===existingCategory),'请选择有效业务类型');
 ensure(typeof fields.deadline==='string'&&(!fields.deadline||/^\d{4}-\d\d-\d\d$/.test(fields.deadline)&&Number.isFinite(Date.parse(fields.deadline))&&new Date(fields.deadline).toISOString().slice(0,10)===fields.deadline),'截止日期无效');
 const problem=orderProblem(input.order,fields.category,fields.deadline);
 ensure(!problem,problem);
 if(input.order)fields.order={...input.order};
 return fields;
}
function ensureUniqueOrder(d,order,except){
 if(order?.channel==='qwj'&&order.externalId)ensure(!d.projects.some(p=>p.id!==except&&p.order?.channel==='qwj'&&p.order.externalId?.trim().toUpperCase()===order.externalId.trim().toUpperCase()),'平台单号已登记，请打开原项目');
}
export function createPersonalProject(d,input,now,id){
 requirePersonal(d);unique(d,id);
 const values=projectInput(input);
 ensureUniqueOrder(d,values.order);
 return createProject(d,values,now,id);
}
export function editPersonalProject(d,pid,input,now,id){
 const p=editable(d,pid),values=projectInput(input,p.category);unique(d,id);
 const next={...values,description:values.description||'待补充项目目标',acceptance:values.acceptance||'待补充验收标准',stage:values.stage||'需求整理',next:values.next||'填写验收标准并准备材料'};
 if(p.order&&!values.order)next.order=p.order;
 const issue=orderProblem(next.order,next.category,next.deadline);
 ensure(!issue,issue);
 ensureUniqueOrder(d,next.order,pid);
 const changed=Object.keys(next).filter(k=>JSON.stringify(p[k])!==JSON.stringify(next[k]));
 const record=d.projectRounds?.find(r=>r.projectId===pid);
 const latest=record?.rounds.at(-1);
 const reschedule=input.reviewAt!==undefined;
 if(reschedule)ensure(p.order&&latest&&!record.finalRound&&!latest.decision&&record.rounds.length>1&&
  String(input.reviewRound)===String(record.rounds.length),'请刷新后调整当前轮次的看稿时间');
 if(record){
  const problem=reviewProblem(reschedule?input.reviewAt:latest.reviewAt,next.deadline,next.order?.dueTime);
  ensure(!problem,problem);
  ensure(!changed.some(k=>['category','description','acceptance'].includes(k))&&p.order?.templateId===next.order?.templateId&&p.order?.channel===next.order?.channel,'已有轮次，请在下一轮填写变更要求');
 }
 let booking='';
 if(reschedule&&(latest.reviewAt||'')!==input.reviewAt){
  booking='第 '+record.rounds.length+' 轮看稿 '+(latest.reviewAt||'未约定')+' → '+(input.reviewAt||'未约定');
  if(input.reviewAt)latest.reviewAt=input.reviewAt;
  else delete latest.reviewAt;
 }
 ensure(changed.length||booking,'项目内容未改变');
 const names={name:'名称',category:'业务类型',owner:'负责人',deadline:'截止日期',description:'目标',acceptance:'验收标准',stage:'阶段',next:'下一步'};
 const detail=changed.map(k=>k==='order'?'更新接单信息':`${names[k]}：${p[k]||'未设置'} → ${next[k]||'未设置'}`).concat(booking).filter(Boolean).join('\n');Object.assign(p,next);
 addEvent(d,{projectId:pid,title:'编辑项目',type:'项目',result:'已保存',detail},now,id);return p;
}
export function saveTask(d,{projectId,id,title,owner,status='todo'},now,uid){
 editable(d,projectId);const values={title:string(title,'任务名称',200),owner:string(owner??'','负责人',80,false)||'本人',status};ensure(['todo','done'].includes(status),'任务状态无效');unique(d,uid);
 const existing=id?d.tasks.find(t=>t.id===id&&t.projectId===projectId):null;ensure(!id||existing,'任务不存在');
 if(existing){ensure(Object.keys(values).some(k=>existing[k]!==values[k]),'任务内容未改变');const old={...existing};Object.assign(existing,values);addEvent(d,{projectId,taskId:existing.id,title:old.status!==status?(status==='done'?'完成任务':'重新打开任务'):'编辑任务',type:'任务',result:status==='done'?'已完成':'待处理',detail:`${old.title} → ${values.title}；负责人 ${old.owner} → ${values.owner}；状态 ${old.status} → ${status}。人工记录，无自动执行。`},now,uid);return existing;}
 const task={id:uid,projectId,...values};d.tasks.push(task);addEvent(d,{projectId,taskId:uid,title:'新增任务',type:'任务',result:status==='done'?'已完成':'待处理',detail:`${values.title} · ${values.owner}。人工记录，无自动执行。`},now,uid+'-event');return task;
}
export function registerTextArtifact(d,{projectId,name,content,summary},now,id){
 editable(d,projectId);unique(d,id);const label=string(name,'产物名称',160);string(content,'文字正文',30000);const note=string(summary??'首次登记','版本说明',1000);
 const version={id:id+'-v1',label:'v1.0',content,summary:note,at:now};unique(d,version.id);
 const file={id,projectId,name:label,type:'text',currentVersionId:version.id,versions:[version]};d.files.push(file);
 addEvent(d,{projectId,fileId:id,versionId:version.id,title:'登记首次文字产物',type:'文件',result:'未送审',detail:`${label} v1.0 已保存；请核对后主动送审。`},now,id+'-event');return file;
}
export function savePersonalVersion(d,fileId,content,summary,now,id){
 requirePersonal(d);const f=d.files.find(f=>f.id===fileId);ensure(f,'产物不存在');editable(d,f.projectId);unique(d,id);string(content,'新版正文',30000);string(summary,'修改说明',1000);
 return publishTextVersion(d,fileId,content,summary.trim(),now,id,{submit:false});
}
export function submitVersion(d,{fileId,versionId,kind,question},now,id){
 requirePersonal(d);const f=d.files.find(f=>f.id===fileId);ensure(f,'产物不存在');editable(d,f.projectId);unique(d,id);
 ensure(f.currentVersionId===versionId,'只能送审当前版本；旧版本保留只读');ensure(REVIEW_KINDS.includes(kind),'请选择审批类型');
 const v=f.versions.find(v=>v.id===versionId);ensure(v,'版本不存在');ensure(availableReviewKinds(d,fileId,versionId).includes(kind),'此版本已提交过该类审批；退回后请保存修改版本再送审');
 ensure(!outdatedInputs(d,f.projectId),'来源已有新版，请先更新项目引用再送审');
 const review={...(hasInputBinding(d)?{inputSignature:inputSignature(d,f.projectId)}:{}),id,projectId:f.projectId,fileId,versionId,kind,required:true,applicant:'本人',question:string(question,'本次审批要求',2000),status:'pending',createdAt:now};d.approvals.push(review);
 addEvent(d,{projectId:f.projectId,fileId,versionId,approvalId:id,title:'主动送审 · '+kind,type:'审批',result:'待处理',detail:`${f.name} ${v.label}；${review.question}。仅本地人工审批，不发送给 AI 或外部服务。`},now,id+'-event');return review;
}
