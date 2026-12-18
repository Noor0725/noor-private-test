import {element} from '../js/markup.js';
import {agentName} from '../js/upload-contract.js';
import {roundName} from '../js/project-rounds.js';

const dateFormat=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
export function roundOverview(job,status){
 const section=element('section','round-overview');
 section.append(element('h4','section-label','本轮审阅概览'));
 const list=element('dl');
 function row(label,value){
  const item=element('div'),dd=element('dd');
  dd.append(value);item.append(element('dt',null,label),dd);list.append(item);
 }
 const nav=element('nav','round-links');nav.setAttribute('aria-label','选择审阅轮次');
 row('轮次',nav);
 const submissions=job.submissions||[];
 row('当前状态',job.status==='registered'?(submissions.length?'等待交付':'待派单'):status);
 if(job.stage)row('制作阶段',job.stage==='sample'?'样稿':'全稿');
 row('负责人',job.owner||'未指定');
 for(const entry of submissions){
  const detail=element('span',null,entry.submittedAt?'已提交':entry.missing?'待交'+entry.missing:'待提交');
  if(entry.submittedAt){const time=element('time',null,dateFormat.format(new Date(entry.submittedAt)));time.dateTime=entry.submittedAt;detail.append(time);}
  row(agentName(entry.agent),detail);
 }
 const files=new Map();
 for(const doc of job.documents||[]){
  if(doc.attachment)files.set(doc.attachment.fileId||doc.materialVersionId||doc.versionId,doc.attachment);
 }
 const formats=new Map();
 for(const file of files.values()){
  const format=/\.([^.]+)$/.exec(file.name)?.[1].toUpperCase()||file.mime;
  formats.set(format,(formats.get(format)||0)+1);
 }
 row('上传附件',[files.size+' 个',...[...formats].map(([name,count])=>name+' × '+count)].join(' · '));
 if(job.round>1&&job.previousComment){
  const comment=job.previousComment.trim(),chars=[...comment];
  if(chars.length<=120)row('上一轮修改批注',comment);
  else{
   const details=element('details','previous-comment'),excerpt=chars.slice(0,120).join('');
   details.append(element('summary',null,excerpt+'…'),element('p',null,comment));
   row('上一轮修改批注',details);
  }
 }
 section.append(list);return section;
}

export function roundChoices(nav,job,jump){
 if(!nav||nav.childElementCount)return;
 const count=job.roundCount||job.round;
 if(count===1){nav.append(element('span',null,roundName(job.round)));return;}
 if(count>8){
  const select=element('select','round-picker');select.setAttribute('aria-label','选择审阅轮次');
  for(let n=1;n<=count;n++){const opt=element('option',null,roundName(n));opt.value=String(n);select.append(opt);}
  select.value=String(job.round);select.addEventListener('change',()=>jump(Number(select.value)));nav.append(select);return;
 }
 for(let n=1;n<=count;n++){
  const url=new URL(location.href);url.hash='';url.searchParams.delete('cover');url.searchParams.delete('approvalId');
  url.searchParams.set('projectId',job.projectId);url.searchParams.set('jobId','round:'+n);
  const anchor=element('a',null,roundName(n));anchor.href=url;
  if(n===job.round)anchor.setAttribute('aria-current','page');
  anchor.addEventListener('click',event=>{
   if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
   event.preventDefault();jump(n);
  });
  nav.append(anchor);
 }
}
