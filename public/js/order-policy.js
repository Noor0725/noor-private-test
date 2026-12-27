import { deckModes, deckScope, isDeck, peerMode, primaryAgent } from './presentation-order.js';
import { orderTemplate } from './order-templates.js';
import { projectCategory } from './business-categories.js';

export const channels = Object.freeze({direct:'直接委托', qwj:'千万机共创', other:'其他派单群'});
export const stages = Object.freeze({sample:'样稿', full:'全稿'});
const standardModes = Object.freeze({team:'Antigravity 主件 + Codex 配套', auto:'单人 · 可用 CLI', codex:'Codex', antigravity:'Antigravity', both:'双稿对比'});
export const hostNames = Object.freeze({grok:'Grok Bot 电脑', mac:'本机 Mac'});
export const previewTypes = Object.freeze(['application/pdf','image/png','image/jpeg','image/webp','video/mp4']);
export const modes=Object.freeze({...standardModes,...deckModes});
export const modeOptions=project=>isDeck(project)?deckModes:standardModes;
const exact = (obj, fields) => obj && typeof obj==='object' && !Array.isArray(obj) &&
  Object.keys(obj).sort().join() === fields.split(' ').sort().join();
const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
function validDateTime(s) {
  if (!/^\d{4}-\d{2}-\d{2}T\d\d:\d\d$/.test(s) || !time.test(s.slice(11))) return false;
  const date = new Date(s+'Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0,16) === s;
}
export function reviewProblem(appointment,deadline,dueTime){
  if(appointment!==undefined&&typeof appointment!=='string')return '看稿时间无效';
  if(appointment&&!validDateTime(appointment))return '看稿时间无效';
  if(deadline&&appointment>deadline+'T'+(dueTime||'23:59'))return '看稿时间晚于截止时间';
  return '';
}
export function orderProblem(order,category,deadline) {
  if (order===undefined) return '';
  if ((!exact(order,'channel templateId firstReview dueTime')&&!exact(order,'channel templateId firstReview dueTime externalId')) || !Object.hasOwn(channels, order.channel) ||
      !Object.values(order).every(v => typeof v==='string')) return '接单信息无效';
  if(order.externalId&&(order.externalId.length>60||/[\n\r]/.test(order.externalId)))return '请核对平台单号';
  if (order.templateId && orderTemplate(order.templateId)?.label !== projectCategory(category)) return '请选择与业务类型对应的模板';
  if (order.dueTime && (!deadline || !time.test(order.dueTime))) return '请补全截止日期和时间';
  return reviewProblem(order.firstReview,deadline,order.dueTime);
}
export const appointment=(project,round,number)=>number>1?(round?.reviewAt||''):(project.order?.firstReview||'');
export const orderDeadline = project => [project.deadline, project.order?.dueTime].filter(Boolean).join(' ');
export function defaultPlan(project) {
  if(isDeck(project))return {stage:'sample',mode:'auto',preview:true,host:'grok'};
  const qwj = project.order?.channel === 'qwj';
  return {stage:qwj?'sample':'full', mode:projectCategory(project.category)==='论文'?'auto':'team', preview:qwj || ['PPT','CAD'].includes(projectCategory(project.category)), host:'grok'};
}
export function validPlan(plan, project) {
  return exact(plan,'stage mode preview host') && ['stage','mode','host'].every(k=>typeof plan[k]==='string') && Object.hasOwn(stages,plan.stage) &&
    (Object.hasOwn(standardModes,plan.mode)||peerMode(plan.mode)&&isDeck(project)) && Object.hasOwn(hostNames,plan.host) && typeof plan.preview==='boolean' &&
    (project.order?.channel!=='qwj'||plan.preview);
}
export function validTeam(plan, assignments) {
  if(!plan) return true;
  if(plan.mode==='both'||plan.mode==='team') return assignments.length===2;
  return assignments.length===1 && (plan.mode==='auto'||primaryAgent(plan.mode)===assignments[0].agent);
}
export const supporting = (plan,agent) => plan?.mode==='team' && agent==='codex';
export const roleName = (plan,agent) => supporting(plan,agent)?'配套':plan?.mode==='both'?'对比稿':'主件';
export function missingRoles(plan, assigned, submitted) {
  const needed = submitted ? [] : ['main'];
  if(plan?.preview && !supporting(plan,assigned.agent) && !assigned.preview) needed.push('preview');
  return needed;
}
export function pendingLabel(plan,agent,missing){
  return missing.map(role=>role==='preview'?'预览件':roleName(plan,agent)).join('、');
}
export function roundScope(project,plan,agent) {
  if(plan&&isDeck(project)&&Object.hasOwn(deckModes,plan.mode))return deckScope(plan);
  const sample=plan?.stage==='sample', qwj=project.order?.channel==='qwj';
  const scope=sample ? (projectCategory(project.category)==='PPT'
    ? '样稿制作约三页有效正文，封面、目录和过渡页另计。'
    : '先做能体现内容和风格的代表性样稿，约占全稿 30%，范围以约定为准。') : '制作完整稿，逐项核对约定的交付清单。';
  if(supporting(plan,agent))return (sample?'只覆盖样稿部分。':'覆盖全稿。')+'按分工上传 main，和主件核对尺寸、数据及版本。';
  const preview=plan?.preview ? (qwj
    ? '另交带水印的只读 PDF 或图片预览，动态效果用带水印录屏。源文件仅供内部验收。'
    : '另交 PDF、图片或录屏预览，和主文件保持一致。') : '';
  return [scope,preview].filter(Boolean).join('');
}

const supportingOutputs={
  PPT:'逐页讲稿或数据核对表，按约定页码对应主件',
  CAD:'配套尺寸图、关键尺寸与装配关系核对表',
  精品课:'课堂活动单或讲师口播稿',
  论文:'逐条修改清单与原文定位',
  演讲稿:'分段计时表、称谓与事实核对清单',
  课程作业:'评分项对照表、必要的计算或实验附件',
  视频制作:'带时间码的字幕或素材清单',
};
export function suggestedTasks(project,plan){
  const agents=['team','both','auto'].includes(plan.mode)?['antigravity','codex']:[primaryAgent(plan.mode)];
  return agents.map(agent=>{
    const instruction=supporting(plan,agent)?
      '按约定提交'+(supportingOutputs[projectCategory(project.category)]||'配套成果清单')+'。':
      plan.mode==='both'?'独立完成一份可对比的完整方案。':'负责本轮主文件。';
    const guidance=isDeck(project)?'按 productionGuidance 指定的技能及用途执行。缺关键能力时报告给 business。':'';
    return {agent,instruction:instruction+roundScope(project,plan,agent)+guidance};
  });
}

export function intakeFormat(template,channel='direct'){
  const order={channel,externalId:'',templateId:template.id,firstReview:'',dueTime:''};
  const project={category:template.label,order};
  const plan=defaultPlan(project);
  const tasks=suggestedTasks(project,plan);
  return {operationId:'',name:'',category:project.category,deadline:'',brief:'',acceptance:template.acceptance,
    order,plan,assignments:plan.mode==='auto'?tasks.slice(0,1):tasks};
}
