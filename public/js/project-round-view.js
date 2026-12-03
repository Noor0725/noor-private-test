import {renderNightMarkdown} from './night-markdown.js';
import {projectRounds,projectPhase,workflowPhase,workflowPhaseLabel,roundResults,roundName,agentName,resultFormat} from './project-rounds.js';
import {projectHref,projectUrl,workflowProjectHref} from './project-route.js';
import {projectBackground} from './project-background-transform.js';
import {auditContext,auditRecord} from './audit-record.js';
import {workflowBackground,focalStyle} from './workflow-backgrounds.js';
import {roundDownloadName} from './local-files.js';
import {letterUrl} from './project-handoff.js';
import {jobs,agentJobState} from './agent-work.js';
import {fileDetailHref} from './file-detail-origin.js';

const e=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const chevron='<svg class="round-chevron" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="m6 3.5 4.5 4.5L6 12.5"/></svg>';
function projectActivity(data,id){
 const events=(data.activities||[]).filter(event=>event.projectId===id).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
 const context=auditContext(data);
 const items=events.map(event=>{
  const row=auditRecord(data,event,context);
  const href='#/activity?'+new URLSearchParams({project:id,selected:event.id});
  return `<li><time datetime="${e(event.at)}">${e(row.stamp.slice(0,16))}</time><a href="${e(href)}">${e(row.title)}</a><span>${e(row.status)}</span></li>`;
 }).join('');
 return `<section class="round-panel round-activity"><h4>关键时间线与活动记录</h4>${items?`<ol>${items}</ol>`:'<p>暂无活动记录</p>'}</section>`;
}

function fileCard(row,showVersionNote=false,showAuthor=false){
 const {file,version,source,sourceVersion,agent}=row;
 const attachment=sourceVersion?.attachment||version.attachment;
 const target=sourceVersion?{id:source.id,version:sourceVersion.id,scope:'library'}:{id:file.id,version:version.id,scope:'output'};
 const attrs='data-version="'+e(target.version)+'" data-scope="'+target.scope+'"';
 const name=attachment?.name||file.name;
 const by=agent?agentName(agent)+' 提交':'';
 const summary=showVersionNote?[...new Set([by,version.summary].filter(Boolean))].join(' · '):showAuthor?by:'';
 const preview=fileDetailHref(target.id,target.version,target.scope);
 const controls=(roundDownloadName(name)?'':`<button type="button" data-noor-route="${e(preview)}">预览</button>`)+`<button type="button" data-download="${e(target.id)}" ${attrs}>下载</button>`;
 return `<article class="round-file"><b>${e(resultFormat(row)||'文件')}</b><div class="round-file-copy"><strong title="${e(name)}">${e(name)}</strong>${summary?`<small>${e(summary)}</small>`:''}</div><span class="round-file-actions">${controls}</span></article>`;
}

function legacyResult(data,file,version,projectJobs){
 for(const job of projectJobs){
  const delivery=job.deliveries.find(row=>row.fileId===file.id&&row.versionId===version.id);
  if(!delivery)continue;
  const source=data.workspace.materials.find(item=>item.id===delivery.materialId);
  const sourceVersion=source?.versions.find(item=>item.id===delivery.materialVersionId);
  return {file,version,agent:job.agent,source,sourceVersion};
 }
 return {file,version};
}

function leadPreview(row,authorInRow){
 if(!row)return '<p>暂无交付成果</p>';
 const {file,version,sourceVersion}=row,attachment=sourceVersion?.attachment||version.attachment;
 const mime=attachment?.mime||'';
 if(attachment?.fileId&&mime.startsWith('image/')){
  return `<div class="round-preview"><img alt="${e(file.name)}" src="/api/noor/files/${e(attachment.fileId)}?preview=1"></div>`;
 }
 const text=attachment&&!mime.startsWith('text/')?version.summary:
  sourceVersion?.content||version.content||version.summary;
 if(authorInRow&&row.agent&&text?.trim()===agentName(row.agent)+' 提交')return '';
 return text?`<div class="round-preview">${renderNightMarkdown(text,{links:true})}</div>`:'';
}

export function projectRoundMarkup(data,project,{selected,workflow=false}={}){
 const from=workflow?'workflow':'project';
 const roundHref=workflow?workflowProjectHref:projectHref;
 const fromQuery=workflow&&selected?new URLSearchParams({project:project.id,round:selected}).toString():'';
 const letterHref=(id,number)=>letterUrl({from,projectId:id,jobId:'round:'+number,fromQuery});
 const record=projectRounds(data,project.id),rounds=record?.rounds||[];
 const number=rounds[Number(selected)-1]?Number(selected):record?.finalRound||rounds.length;
 const round=rounds[number-1];
 const phase=workflow?workflowPhase(data,project):projectPhase(data,project);
 const results=round?roundResults(data,round):[];
 const linked=new Set(rounds.flatMap(entry=>roundResults(data,entry).map(row=>row.file?.id)));
 const oldFiles=data.files.filter(file=>file.projectId===project.id&&!linked.has(file.id));
 const submitted=results.filter(row=>row.version);
 const related=data.isDemo?[]:jobs(data).filter(job=>job.projectId===project.id);
 const legacyRow=(file,version)=>legacyResult(data,file,version,related);
 const legacy=oldFiles.flatMap(file=>{const version=file.versions.find(v=>v.id===file.currentVersionId);return version?[legacyRow(file,version)]:[];});
 const lead=submitted.find(row=>row.sourceVersion?.attachment)||submitted[0]||(!round&&legacy.at(-1));
 const local=['localhost','127.0.0.1','[::1]'].includes(globalThis.location?.hostname);
 const active=!local&&project.lifecycle==='active'&&!record?.finalRound;
 const canReview=active&&submitted.length>0&&submitted.length===results.length&&(!round.decision||round.decision.status==='returned');
 const scene=workflow?workflowBackground(project,data.projects.findIndex(row=>row.id===project.id)):projectBackground(project,data);
 const refs=data.workspace.references.filter(row=>row.projectId===project.id);
 const receipts=data.workspace.handoffs.filter(row=>row.projectId===project.id);
 const canStart=active&&!record;
 const assigned=round?.assignments.map(item=>agentName(item.agent))||[];
 const agents=assigned.length?['Grok Bot',...assigned]:!round?[...new Set(related.map(job=>agentName(job.agent)))]:[];
 const team=agents.map(name=>`<span>${e(name)}</span>`).join('');
 const finalLabel=record?.finalRound?roundName(record.finalRound)+' · 终版':'';
 const historic=round?legacy.map(row=>fileCard(row,true)).join(''):'';
 const otherResults=(round?results:legacy).filter(row=>row!==lead);
 return `<section class="round-project${workflow?' round-project-workflow':' round-project-detail'}">
  <div class="round-scene" aria-hidden="true"><img src="${e(scene.src)}"${scene.fallback&&scene.fallback!==scene.src?` data-scene-fallback="${e(scene.fallback)}"`:''} style="${focalStyle(scene.focalPoint)}" alt="" decoding="async"></div>
  <header class="round-toolbar">${workflow?'':'<a class="round-back" href="#/projects" data-detail-return aria-label="返回项目列表" title="返回项目列表"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H4m7-7-7 7"/></svg></a>'}<div class="round-heading"><small>${e(project.category)}</small><h3${workflow?' id="workflow-case-title"':''}>${e(project.name)}</h3><span class="round-id">${e(project.id)}</span></div><div class="round-toolbar-actions"><span class="round-phase" data-phase="${phase}">${workflowPhaseLabel[phase]}${number?' · '+roundName(number):''}</span><button type="button" data-action="retry">刷新流水线</button>${workflow?`<a href="${e(letterUrl({from,projectId:project.id,jobId:selected&&number?'round:'+number:'',fromQuery}))}">查看交接信 ↗</a><a href="${e(projectUrl(project.id,selected&&number))}" data-noor-route="${e(projectHref(project.id,selected&&number))}">项目详情 ↗</a>`:''}</div></header>
  <section class="round-overview"><dl>
    <div><dt>业务分类</dt><dd>${e(project.category)}</dd></div><div><dt>交付截止时间</dt><dd>${e(project.deadline||'未设置')}</dd></div>
    <div><dt>负责人</dt><dd>${e(project.owner)}</dd></div><div><dt>协同智能体</dt><dd class="round-team">${team||'—'}</dd></div>
   </dl><div class="round-brief"><strong>原始需求</strong><p>${e(project.description)}</p></div></section>
  <div class="round-layout">
   <section class="round-panel"><header><h4>智能体协作流水线</h4>${number?`<small>${roundName(number)}</small>`:''}</header>
    ${round?`<ol class="round-agents"><li><strong>Grok Bot</strong><small>${results.length?'已派单':'待派单'}</small><p>${e(round.brief)}</p></li>${results.map(row=>`<li><strong>${e(agentName(row.agent))}</strong><small>${row.version?'已提交':'待提交'}</small><p>${e(row.version?.summary||row.instruction)}</p></li>`).join('')}</ol>`:`<p>暂无轮次</p>${canStart?`<button type="button" data-action="round-start" data-project="${e(project.id)}">发起 Round 01</button>`:''}`}
   </section>
   <section class="round-panel"><header><h4>${round?'本轮交付成果':'项目产物'}</h4>${finalLabel?`<small>${finalLabel}</small>`:''}</header>
    ${lead?fileCard(lead,false,!workflow):''}
    ${leadPreview(lead,!workflow)}
    ${otherResults.length?`<div class="round-results">${otherResults.map(row=>row.version?fileCard(row,false,!workflow):`<article class="round-file"><strong>${e(agentName(row.agent))}</strong><small>待提交</small></article>`).join('')}</div>`:''}
    ${round&&(!workflow||canReview)?`<div class="round-actions">${!workflow||!round.decision?`<a href="${e(letterHref(project.id,number))}">${canReview&&!round.decision?'提出修改意见':'查看文字交接'}</a>`:''}${canReview?`<button type="button" data-action="round-final" data-project="${e(project.id)}" data-round="${number}">确认终版</button>`:''}</div>`:''}
   </section>
  </div>
  <div class="round-disclosures">
  <details class="round-disclosure"${selected?' open':''}><summary>${chevron}往轮版本与文字交接 <span>${rounds.length}</span></summary>
   ${rounds.length?`<ol class="round-history">${rounds.map((entry,index)=>`<li><a href="${e(roundHref(project.id,index+1))}"${index+1===number?' aria-current="true"':''}>${roundName(index+1)}</a><span>${record.finalRound===index+1?'终版':entry.decision?.status==='returned'?'已批注':index+1===rounds.length?workflowPhaseLabel[phase]:''}</span><a href="${e(letterHref(project.id,index+1))}">文字交接 ↗</a>${entry.decision?.comment?`<p>${e(entry.decision.comment)}</p>`:''}</li>`).join('')}</ol>`:'<p>暂无轮次记录</p>'}
   ${!workflow&&!record?`<a href="${e(letterUrl({from,projectId:project.id}))}">查看文字交接 ↗</a>`:''}
   ${historic?`<div class="round-results">${historic}</div>`:''}
   ${receipts.map(row=>`<section class="round-legacy-handoff"><h4>交接记录 · ${e(row.recipient)}</h4><p>${e(row.note)}</p><div class="round-results">${row.outputs.map(output=>{
    const file=data.files.find(item=>item.id===output.fileId),version=file?.versions.find(item=>item.id===output.versionId);
    return version?fileCard(legacyRow(file,version),true):'';
   }).join('')}</div></section>`).join('')}</details>
  <details class="round-disclosure"><summary>${chevron}原始需求与素材 <span>${refs.length}</span></summary><p>${e(project.description)}</p>
   ${refs.map(row=>{const source=data.workspace.materials.find(item=>item.id===row.materialId);return `<a href="#/library?selected=${encodeURIComponent(row.materialId)}&version=${encodeURIComponent(row.versionId)}">${e(source?.name)}</a>`;}).join('')}</details>
  </div>
  ${related.length?`<section class="round-panel round-related"><h4>关联的智能体任务登记</h4><div class="button-row">${related.map(job=>`<a class="outline-button" href="#/agents?selected=${encodeURIComponent(job.id)}">${e(job.agent)} · ${e(job.title)} · ${e(agentJobState(data,job).label)}</a>`).join('')}</div><p class="subtle">来源见任务记录：人工登记、合成测试或未经核验的 Agent 自报；不代表后台已连接。</p></section>`:''}
 ${workflow?'':projectActivity(data,project.id)}
 </section>`;
}
