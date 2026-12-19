import {orderProblem} from './order-policy.js';
import {validateProjectRounds} from './project-rounds.js';
import {validateAgentWork} from './agent-work.js';
import {requirePersonal} from './personal-workspace.js';
import {validateWorkflow,WorkflowError} from './workflow-model.js';
import {validateLocalCapacity,decodeBytes,attachmentFromBytes} from './local-files.js';
import {validAgentSpec} from './agent-spec.js';
const ensure=(v,m)=>{if(!v)throw Error(m);};
const plain=o=>o&&typeof o==='object'&&!Array.isArray(o)&&[Object.prototype,null].includes(Object.getPrototypeOf(o));
function keys(o,allowed,label){ensure(plain(o)&&Object.keys(o).every(k=>allowed.includes(k)),`${label} 含未知或无效字段`);const limits={id:128,projectId:128,fileId:128,versionId:128,currentVersionId:128,materialId:128,currentSourceVersion:128,name:160,title:200,owner:80,actor:80,applicant:80,recipient:80,stage:160,next:500,description:2000,acceptance:2000,deadline:10,source:200,summary:1000,content:30000,question:2000,comment:2000,detail:20000,note:2000,label:40};for(const [k,n] of Object.entries(limits))if(o[k]!==undefined)ensure(typeof o[k]==='string'&&o[k].length<=n,`${label} ${k} 长度或类型无效`);}
function walk(v,depth=0,field=''){ensure(depth<20,'备份结构过深');if(typeof v==='string')ensure(v.length<=(field==='base64'?7_000_000:400000),'备份字段过长');else if(Array.isArray(v)){ensure(v.length<=5000,'备份列表过长');for(const x of v)walk(x,depth+1);}else if(v&&typeof v==='object'){for(const [k,x] of Object.entries(v)){ensure(!['__proto__','constructor','prototype'].includes(k),'备份含危险字段');walk(x,depth+1,k);}}else ensure(v===null||typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v),'备份含无效值');}
export function strictPersonal(d){
 walk(d);keys(d,['isDemo','workspaceKind','schema','projects','tasks','files','approvals','activities','preferences','workspace','agentWork','projectRounds'],'工作区');
 ensure(d.isDemo===false&&d.workspaceKind==='personal','只接受个人工作区备份；不支持演示数据或任意合并');
 validateWorkflow(d);
 for(const p of d.projects){if(p.deadline)ensure(new Date(p.deadline).toISOString().slice(0,10)===p.deadline,'项目日期无效');const problem=orderProblem(p.order,p.category,p.deadline);ensure(!problem,problem);keys(p,['order','id','name','category','owner','stage','next','deadline','description','acceptance','lifecycle'],'项目');}
 for(const t of d.tasks)keys(t,['id','projectId','title','owner','status'],'任务');
 for(const f of d.files){keys(f,['id','projectId','name','type','currentVersionId','versions','paperReduction'],'产物');ensure(f.type==='text','当前个人备份仅支持文字产物；非文字输入文件请放在资料库');for(const v of f.versions)keys(v,['id','label','content','summary','at'],'产物版本');}
 for(const a of d.approvals){keys(a,['id','projectId','fileId','versionId','kind','required','applicant','question','status','createdAt','decidedAt','comment','inputSignature','supersededReason'],'审批');if(a.inputSignature!==undefined){ensure(typeof a.inputSignature==='string'&&a.inputSignature.length<100000,'审批输入签名无效');const sig=JSON.parse(a.inputSignature);keys(sig,['template','inputs'],'审批输入签名');ensure(['lesson','presentation','document','personal'].includes(sig.template)&&Array.isArray(sig.inputs),'审批输入签名无效');const seen=new Set();for(const r of sig.inputs){keys(r,['projectId','materialId','versionId','currentSourceVersion'],'审批来源快照');ensure(r.projectId===a.projectId&&!seen.has(r.materialId),'审批来源快照项目/重复关系无效');seen.add(r.materialId);const m=d.workspace.materials.find(m=>m.id===r.materialId);ensure(m&&m.versions.some(v=>v.id===r.versionId)&&m.versions.some(v=>v.id===r.currentSourceVersion),'审批来源快照版本不存在');}}}
 for(const a of d.activities){keys(a,['id','projectId','title','type','result','detail','fileId','actor','at','source','versionId','approvalId','taskId','model','reasoningEffort'],'活动');ensure(validAgentSpec(a),'活动模型规格无效');}
 keys(d.preferences,['density','reducedMotion'],'偏好');keys(d.workspace,['schema','materials','references','plans','handoffs'],'资料库');
 for(const m of d.workspace.materials){keys(m,['id','name','source','type','currentVersionId','versions','archiveShelf','archiveCategory'],'资料');for(const v of m.versions){keys(v,['id','label','summary','content','attachment'],'来源版本');if(v.attachment){const a=v.attachment;if(a.mime==='text/plain'&&!a.fileId)ensure(attachmentFromBytes(a.name,a.mime,decodeBytes(a.base64)).content===v.content,'文字文件内容与附件不一致');}else ensure(m.type==='text','非文字资料缺少内嵌文件；不接受外部路径');}}
 for(const r of d.workspace.references)keys(r,['projectId','materialId','versionId'],'引用');for(const p of d.workspace.plans)keys(p,['projectId','templateId'],'流程');
 for(const h of d.workspace.handoffs){keys(h,['id','projectId','recipient','note','at','source','signature','outputs','inputs'],'交接');for(const o of h.outputs)keys(o,['fileId','versionId'],'交接产物');for(const i of h.inputs)keys(i,['materialId','versionId'],'交接输入');const sig=JSON.parse(h.signature);keys(sig,['template','outputs','inputs'],'交接签名');ensure(JSON.stringify(sig.outputs)===JSON.stringify(h.outputs)&&JSON.stringify(sig.inputs)===JSON.stringify(h.inputs),'交接签名与快照不一致');}
 validateAgentWork(d);validateProjectRounds(d);validateLocalCapacity(d);return d;
}

export {keys,walk};

// Disk imports retain the historical personal-scope errors before schema validation.
export function validatePersonalWorkspace(data) {
 requirePersonal(data);
 if (!data.workspace) throw new WorkflowError('个人工作区资料结构缺失');
 return strictPersonal(data);
}
