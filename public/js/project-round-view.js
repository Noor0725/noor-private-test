import {escapeHtml as e} from './markup.js';
import {renderNightMarkdown} from './night-markdown.js';
import {agentName} from './upload-contract.js';
import {paperFinalChoices,projectRounds,roundInputsChanged,projectPhase,phaseLabel,previewResult,roundResults,roundName,resultFormat} from './project-rounds.js';
import {projectState} from './workflow-model.js';
import {isPaperProject,paperFinalReduction} from './paper-reduction.js';
import {projectHref,projectUrl,workflowProjectHref} from './project-route.js';
import {projectBackground} from './project-background-transform.js';
import {auditContext,auditEvents,auditRecord} from './audit-record.js';
import {workflowBackground,focalStyle} from './workflow-backgrounds.js';
import {formatFileSize,roundDownloadName} from './local-files.js';
import {agentSpec} from './agent-spec.js';
import {agentSpecMarkup} from './agent-roles.js';
import {letterUrl} from './project-handoff.js';
import {fileDetailHref} from './file-detail-origin.js';
import {jobs} from './agent-work.js';
import {compactProjectQuery,orderStrip} from './order-views.js';
import {modes,orderDeadline,pendingLabel,roleName,stages} from './order-policy.js';
import {outdatedInputs,reviewContextCurrent} from './input-context.js';
import {projectCategory} from './business-categories.js';

const chevron='<svg class="round-chevron" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="m6 3.5 4.5 4.5L6 12.5"/></svg>';
const clock=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});

function pipelineNode(name,spec,status,at,summary){
 const time=Number.isFinite(Date.parse(at))?`<time datetime="${e(at)}">${clock.format(new Date(at))}</time>`:'';
 return `<li><div class="round-node"><div class="round-node-agent"><strong>${e(name)}</strong>${agentSpecMarkup(spec)}</div>
  <div class="round-node-state"><small>${status}</small>${time}</div></div>${summary?`<p>${e(summary)}</p>`:''}</li>`;
}

function dispatchSummary(round,project,results){
 const brief=round.brief.replace(/\s+/g,' ').trim(),original=project.description.replace(/\s+/g,' ').trim();
 const summary=results.length?'分派给 '+results.map(({agent})=>agentName(agent)).join('、'):round.plan?modes[round.plan.mode]:'本轮需求已登记，等待分派';
 if(brief===original)return summary;
 return summary+' · '+(brief.length>112?brief.slice(0,112)+'…':brief);
}

function deliverySummary(row){
 if(!row.version)return row.instruction;
 const attachment=row.sourceVersion?.attachment||row.version.attachment;
 const content=row.sourceVersion?.content||(!attachment?row.version.content:'');
 const size=content?Array.from(content.replace(/\s/g,'')).length+' 字':attachment?formatFileSize(attachment.size):'';
 return ['已上传 '+(attachment?.name||row.file?.name),size].filter(Boolean).join(' · ');
}
function projectActivity(data,id,compact){
 const context=auditContext(data);
 const events=auditEvents(data,context).filter(event=>event.projectId===id);
 const items=events.map(event=>{
  const row=auditRecord(data,event,context);
  const href='#/activity?'+new URLSearchParams({project:id,selected:event.id});
  return `<li><time datetime="${e(event.at)}">${e(row.stamp.slice(0,16))}</time><a href="${e(href)}">${e(row.title)}</a><span>${e(row.status)}</span></li>`;
 }).join('');
 if(compact)return items?`<details class="round-disclosure round-activity"><summary>${chevron}活动记录</summary><div class="round-disclosure-body"><ol>${items}</ol></div></details>`:'';
 return `<section class="round-panel round-activity"><h4>关键时间线与活动记录</h4>${items?`<ol>${items}</ol>`:'<p>暂无活动记录</p>'}</section>`;
}

function fileCard(row,{showVersionNote=false,showAuthor=false,showSpec=false,legacy=false}={}){
 const {file,version,source,sourceVersion,agent}=row;
 const attachment=sourceVersion?.attachment||version.attachment;
 const target=sourceVersion?{id:source.id,version:sourceVersion.id,scope:'library'}:{id:file.id,version:version.id,scope:'output'};
 const attrs='data-version="'+e(target.version)+'" data-scope="'+target.scope+'"';
 const name=attachment?.name||file.name;
 const by=agent?[agentName(agent),row.displayRole].filter(Boolean).join(' · ')+(row.displayRole?'':' 提交'):'';
 const spec=showSpec?agentSpecMarkup(row,row.displayRole?'':agentName(agent)):'';
 const summary=showVersionNote?[...new Set([by,version.summary].filter(Boolean))].join(' · '):showAuthor&&!spec?by:'';
 const inline=legacy&&(attachment?attachment.mime==='text/plain':file.type==='text');
 const preview=inline?`data-action="artifact-preview" data-file="${e(target.id)}" ${attrs}`:
  `data-noor-route="${e(fileDetailHref(target.id,target.version,target.scope))}"`;
 const originalName=!attachment&&file.type==='text'&&/\.(?:txt|md|json|csv)$/i.test(name);
 const controls=(roundDownloadName(name)?'':`<button type="button" ${preview}>预览</button>`)+`<button type="button" data-download="${e(target.id)}" ${attrs}${originalName?' data-artifact-original-name':''}>下载</button>`;
 return `<article class="round-file"><b>${e(resultFormat(row)||'文件')}</b><div class="round-file-copy"><strong title="${e(name)}">${e(name)}</strong>${row.displayRole?`<small>${e(by)}</small>${spec}`:spec||(summary?`<small>${e(summary)}</small>`:'')}</div><span class="round-file-actions">${controls}</span></article>`;
}

function legacyResult(data,file,version,projectJobs){
 for(const job of projectJobs){
  const delivery=job.deliveries.find(row=>row.fileId===file.id&&row.versionId===version.id);
  if(!delivery)continue;
  const source=data.workspace.materials.find(item=>item.id===delivery.materialId);
  const sourceVersion=source?.versions.find(item=>item.id===delivery.materialVersionId);
  return {file,version,agent:job.agent,source,sourceVersion,...agentSpec(delivery)};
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
 if((authorInRow||row.model||row.reasoningEffort)&&row.agent&&text?.trim()===agentName(row.agent)+' 提交')return '';
 return text?`<div class="round-preview">${renderNightMarkdown(text,{links:true})}</div>`:'';
}

export function projectRoundMarkup(data,project,{selected,workflow=false,compact=globalThis.matchMedia?.(compactProjectQuery).matches}={}){
 const from=workflow?'workflow':'project';
 const roundHref=workflow?workflowProjectHref:projectHref;
 const fromQuery=workflow&&selected?new URLSearchParams({project:project.id,round:selected}).toString():'';
 const letterHref=(id,number)=>letterUrl({from,projectId:id,jobId:'round:'+number,fromQuery});
 const record=projectRounds(data,project.id),rounds=record?.rounds||[];
 const number=rounds[Number(selected)-1]?Number(selected):record?.finalRound||rounds.length;
 const round=rounds[number-1];
 const phase=projectPhase(data,project);
 const results=round?roundResults(data,round):[];
 const linked=new Set(rounds.flatMap(entry=>roundResults(data,entry).map(row=>row.file?.id)));
 const oldFiles=data.files.filter(file=>file.projectId===project.id&&!linked.has(file.id));
 const submitted=results.filter(row=>row.version);
 const related=data.isDemo?[]:jobs(data).filter(job=>job.projectId===project.id);
 const legacyRow=(file,version)=>legacyResult(data,file,version,related);
 const legacy=oldFiles.flatMap(file=>{const version=file.versions.find(v=>v.id===file.currentVersionId);return version?[legacyRow(file,version)]:[];});
 if(round?.plan)for(const row of results)row.displayRole=roleName(round.plan,row.agent);
 const previews=results.map(previewResult).filter(Boolean);
 const lead=submitted.find(row=>row.displayRole==='主件')||submitted.find(row=>row.sourceVersion?.attachment)||submitted[0];
 const local=['localhost','127.0.0.1','[::1]'].includes(globalThis.location?.hostname);
 const active=!local&&project.lifecycle==='active'&&phase!=='delivered';
 const current=active&&number===rounds.length&&round&&!round.decision&&!record.finalRound;
 const needsUpdate=active&&(!round||round.plan)&&outdatedInputs(data,project.id);
 const outdated=active&&roundInputsChanged(data,project.id,round);
 const sample=round?.plan?.stage==='sample';
 const complete=results.length>0&&results.every(row=>row.version&&row.review&&!row.missing.length);
 const canReview=active&&!outdated&&!record?.finalRound&&complete&&(round.decision?.status==='returned'||
   current&&results.every(row=>row.review.status==='pending'&&row.file.currentVersionId===row.version.id&&reviewContextCurrent(data,row.review)));
 const canTransfer=!outdated&&round?.plan?.host==='grok'&&!complete;
 const order=!local&&!data.isDemo?orderStrip(project,round,number,{active,current:current&&!outdated,canTransfer,complete}):null;
 compact=Boolean(compact&&!workflow&&order);
 const paper=isPaperProject(project),reduction=paperFinalReduction(data,record);
 const canSelectPaper=!local&&paperFinalChoices(data,project,record,number,results).some(choice=>choice.fileId!==record.finalFileId);
 const canChoose=!sample&&(paper?canSelectPaper:canReview);
 const compareLink=reduction&&record.finalRound===number;
 const scene=workflow?workflowBackground(project,data.projects.findIndex(row=>row.id===project.id)):projectBackground(project,data);
 const refs=data.workspace.references.filter(row=>row.projectId===project.id);
 const receipts=data.workspace.handoffs.filter(row=>row.projectId===project.id);
 const canStart=active&&!record&&!needsUpdate;
 const assigned=round?.assignments.map(item=>agentName(item.agent))||[];
 const agents=assigned.length?[round?.plan?'business':'Grok Bot',...assigned]:round?.plan?['business']:!round?[...new Set(related.map(job=>agentName(job.agent)))]:[];
 const team=agents.map(name=>`<span>${e(name)}</span>`).join('');
 const finalLabel=record?.finalRound?roundName(record.finalRound)+' · 终版':'';
 const historic=round?legacy.map(row=>fileCard(row,{showVersionNote:true})).join(''):'';
 const otherResults=[...previews,...(round?results:legacy).filter(row=>row!==lead)];
 const category=projectCategory(project.category);
 const agentState=row=>!round.plan?(row.version?'已提交':'待提交'):row.missing.length?
  '待交'+pendingLabel(round.plan,row.agent,row.missing):'已交齐';
 const pipeline=round?`<ol class="round-agents">${pipelineNode(round.plan?'business':'Grok Bot',round,results.length?'已派单':'待派单',results[0]?.assignedAt||round.requestedAt,dispatchSummary(round,project,results))}
  ${results.map(row=>pipelineNode(agentName(row.agent),row,agentState(row),row.delivery?.at||row.assignedAt,deliverySummary(row))).join('')}</ol>`:'';
 const startAction=canStart?`<button type="button" data-action="round-start" data-project="${e(project.id)}">发起 Round 01</button>`:'';
 const pendingAction=dispatch=>needsUpdate&&(!round||current)?`<button type="button" data-project="${e(project.id)}" data-action="order-source">更新项目引用</button>`:
  current&&outdated&&!needsUpdate?`<button type="button" data-action="round-restart" data-project="${e(project.id)}" data-round="${number}">资料已变更 · 重开一轮</button>`:dispatch||'';
 const historyState=round?.decision?.status==='returned'?'已批注':round?.decision?.status==='advanced'?'样稿已通过':'已停止收件';
 const letter=round&&(!workflow||!round.decision||compareLink?`<a href="${e(letterHref(project.id,number))}">${compareLink?(reduction.draft?'审阅降重稿':'查看降重进度'):canReview&&!round.decision&&!round.plan?'提出修改意见':'查看文字交接'}</a>`:'');
 const files=`<section class="round-panel"><header><h4>${round?'本轮交付成果':'项目产物'}</h4>${finalLabel?`<small>${finalLabel}</small>`:''}${compact&&letter?`<small>${letter}</small>`:''}</header>
    ${lead?fileCard(lead,{showAuthor:!workflow,showSpec:true}):''}
    ${round?leadPreview(lead||previews[0],!workflow):(!legacy.length?'<p>暂无交付成果</p>':'')}
    ${otherResults.length?`<div class="round-results">${otherResults.map(row=>row.version?fileCard(row,{showAuthor:Boolean(round)&&!workflow,showSpec:Boolean(round),legacy:!round}):`<article class="round-file"><strong>${e(agentName(row.agent))}</strong><small>待提交</small></article>`).join('')}</div>`:''}
    ${round&&(compact?canChoose||canReview&&current&&round.plan:!workflow||canChoose||canReview||compareLink)?`<div class="round-actions">${compact?'':letter}${canReview&&current&&round.plan?`<button type="button" data-action="round-revise" data-project="${e(project.id)}" data-round="${number}">退改至 ${roundName(number+1)}</button>`:''}${canReview&&current&&sample?`<button type="button" data-action="round-advance" data-project="${e(project.id)}" data-round="${number}">样稿通过，开全稿</button>`:''}${canChoose?`<button type="button" data-action="round-final" data-project="${e(project.id)}" data-round="${number}">${paper?(reduction?'更换终版':'选定终版'):'确认终版'}</button>`:''}</div>`:''}
   </section>`;
 const history=`<details class="round-disclosure" data-order-history${selected&&!compact?' open':''}><summary>${chevron}往轮版本与文字交接 <span>${rounds.length}</span></summary><div class="round-disclosure-body">
   ${rounds.length?`<ol class="round-history">${rounds.map((entry,index)=>`<li><a href="${e(roundHref(project.id,index+1))}"${index+1===number?' aria-current="true"':''}>${roundName(index+1)}${entry.plan?' · '+stages[entry.plan.stage]:''}</a><span>${record.finalRound===index+1?'终版':entry.decision?.status==='superseded'?'已停止收件':entry.decision?.status==='advanced'?'样稿已通过':entry.decision?.status==='returned'?'已批注':index+1===rounds.length?phaseLabel[phase]:''}</span><a href="${e(letterHref(project.id,index+1))}">文字交接 ↗</a>${entry.decision?.comment?`<p>${e(entry.decision.comment)}</p>`:''}</li>`).join('')}</ol>`:'<p>暂无轮次记录</p>'}
    ${current&&round.plan&&!canReview&&!outdated&&number<500?`<div class="round-toolbar-actions"><button type="button" data-action="round-restart" data-project="${e(project.id)}" data-round="${number}">重开一轮</button></div>`:''}
   ${!workflow&&!record?`<a href="${e(letterUrl({from,projectId:project.id}))}">查看文字交接 ↗</a>`:''}
   ${historic?`<div class="round-results">${historic}</div>`:''}
   ${receipts.map(row=>`<section class="round-legacy-handoff"><h4>交接记录 · ${e(row.recipient)}</h4><p>${e(row.note)}</p><div class="round-results">${row.outputs.map(output=>{
    const file=data.files.find(item=>item.id===output.fileId),version=file?.versions.find(item=>item.id===output.versionId);
    return version?fileCard(legacyRow(file,version),{showVersionNote:true}):'';
   }).join('')}</div></section>`).join('')}</div></details>`;
 const inputs=`<details class="round-disclosure" data-order-sources${canStart&&!compact?' open':''}><summary>${chevron}原始需求与素材 <span>${refs.length}</span></summary><div class="round-disclosure-body">
   ${compact&&(!round||round.brief!==project.description)?`<strong>原始需求</strong><p>${e(project.description)}</p>`:''}
   ${round?`<strong>本轮需求</strong><p>${e(round.brief)}</p>`:''}
   ${project.acceptance&&project.acceptance!=='待补充验收标准'?`<strong>验收标准</strong><p>${e(project.acceptance)}</p>`:''}
   ${active&&!data.isDemo?`<div class="round-toolbar-actions">
     <button type="button" data-action="file-source" data-project="${e(project.id)}" data-shelf="incoming">上传来件</button>
     <button type="button" data-action="order-source" data-project="${e(project.id)}">从资料库选择</button></div>`:''}
   ${refs.map(row=>{const source=data.workspace.materials.find(item=>item.id===row.materialId);return `<a href="#/library?selected=${encodeURIComponent(row.materialId)}&version=${encodeURIComponent(row.versionId)}">${e(source?.name)}</a>`;}).join('')}</div></details>`;
 const header=`<section class="round-project${workflow?' round-project-workflow':' round-project-detail'}"${compact?' data-compact-order':''}>
  <div class="round-scene" aria-hidden="true"><img src="${e(scene.src)}"${scene.fallback&&scene.fallback!==scene.src?` data-scene-fallback="${e(scene.fallback)}"`:''} style="${focalStyle(scene.focalPoint)}" alt="" decoding="async"></div>
  <header class="round-toolbar">${workflow?'':'<a class="round-back" href="#/projects" data-detail-return aria-label="返回项目列表" title="返回项目列表"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H4m7-7-7 7"/></svg></a>'}<div class="round-heading"><small>${e(category)}${compact&&order.platform?' · '+order.platform:''}</small><h3${workflow?' id="workflow-case-title"':''}>${e(project.name)}</h3>${compact?'':`<span class="round-id">${e(project.id)}</span>`}</div><div class="round-toolbar-actions"><span class="round-phase" data-phase="${phase}">${compact&&canStart?'待发起':compact&&round?.decision&&round.decision.status!=='confirmed'?historyState:projectState(data,project)}${number?' · '+roundName(number):''}</span><button type="button" data-action="retry">${compact?'刷新':'刷新流水线'}</button>${workflow?`<a href="${e(letterUrl({from,projectId:project.id,jobId:selected&&number?'round:'+number:'',fromQuery}))}">查看交接信 ↗</a><a href="${e(projectUrl(project.id,selected&&number))}" data-noor-route="${e(projectHref(project.id,selected&&number))}">项目详情 ↗</a>`:''}</div></header>
`;
 if(compact){
  const brief=round?.brief||project.description;
  const next=startAction||pendingAction(order.handoff);
  const missing=results.filter(row=>row.missing.length);
  const state=round?.decision&&round.decision.status!=='confirmed'?historyState:complete?'已收齐':!results.length?'待派单':
    missing.length===1&&round.plan?'待交'+pendingLabel(round.plan,missing[0].agent,missing[0].missing):'待交 '+missing.length;
  const showFiles=!!(lead||previews.length||!round&&legacy.length||canChoose||canReview||compareLink);
  const at=order.scheduled?.replace('T',' ');
  return `${header}
   <section class="round-overview">
    ${order.stage?`<header><h4>${e(order.stage)}</h4><small>${e(order.host)}</small></header>`:''}
    ${brief?`<p class="round-current">${e(brief)}</p>`:''}
    <dl>
     <div><dt>${number>1?'本轮看稿':'首次看稿'}</dt><dd>${e(at||'未约定')}</dd></div>
     <div><dt>交付截止</dt><dd>${e(orderDeadline(project)||'未设置')}</dd></div>
    </dl>
    ${next?`<div class="round-toolbar-actions">${next}</div>`:''}
   </section>
   ${showFiles?`<div class="round-layout">${files}</div>`:''}
   <div class="round-disclosures">
    <details class="round-disclosure" data-order-info><summary>${chevron}订单信息</summary>
     <div class="round-disclosure-body">
      <small class="round-id">${e(project.id)}</small>
      <p>负责人 · ${e(project.owner)}</p>${order.template}
      ${order.tools}
     </div></details>
    ${pipeline?`<details class="round-disclosure" data-order-progress><summary>${chevron}分工与进度 <span>${e(state)}</span></summary>
     <div class="round-disclosure-body">${pipeline}${order.transfer?`<div class="round-toolbar-actions">${order.transfer}</div>`:''}</div></details>`:''}
    ${inputs}
    ${!rounds.length&&!receipts.length&&!historic&&!record?`<div class="round-entry-link"><a href="${e(letterUrl({from,projectId:project.id}))}">查看文字交接 ↗</a></div>`:history}
    ${projectActivity(data,project.id,true)}
   </div>
  </section>`;
 }
 return `${header}  <section class="round-overview"><dl>
    <div><dt>业务分类</dt><dd>${e(category)}</dd></div><div><dt>交付截止时间</dt><dd>${e(orderDeadline(project)||'未设置')}</dd></div>
    <div><dt>负责人</dt><dd>${e(project.owner)}</dd></div><div><dt>协同智能体</dt><dd class="round-team">${team||'—'}</dd></div>
   </dl><div class="round-brief"><strong>原始需求</strong><p>${e(project.description)}</p>
   ${order?.overview||''}</div></section>
  <div class="round-layout">
   <section class="round-panel"><header><h4>智能体协作流水线</h4>${number?`<small>${roundName(number)}</small>`:''}</header>
    ${pipeline||`<p>${phase==='delivered'?phaseLabel[phase]:'暂无轮次'}</p>${startAction}`}
    ${pendingAction(order?.dispatch)}
   </section>
   ${files}
  </div>
  <div class="round-disclosures">
   ${history}
   ${inputs}
  </div>
  ${workflow?'':projectActivity(data,project.id)}
 </section>`;
}
