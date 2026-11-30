import {projectRounds,projectPhase,phaseLabel,roundResults,roundName} from './project-rounds.js';
import {projectBackground} from './project-background-transform.js';
import {workflowBackground,focalStyle} from './workflow-backgrounds.js';
import {roundDownloadName} from './local-files.js';
import {letterUrl} from './project-handoff.js';
import {jobs,agentJobState} from './agent-work.js';

const e=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const agentNames={codex:'Codex',antigravity:'Antigravity'};
const projectHref=(id,number)=>'#/projects/'+encodeURIComponent(id)+(number?'?round='+number:'');
const letterHref=(id,number)=>letterUrl({projectId:id,jobId:'round:'+number});

function fileCard({file,version,source,sourceVersion}){
 const attachment=sourceVersion?.attachment;
 const target=sourceVersion?{id:source.id,version:sourceVersion.id,scope:'library'}:{id:file.id,version:version.id,scope:'output'};
 const attrs='data-version="'+e(target.version)+'" data-scope="'+target.scope+'"';
 const name=attachment?.name||file.name;
 const kind=attachment?name.split('.').at(-1).toUpperCase():'TXT';
 return `<article class="round-file"><b>${e(kind)}</b><div><strong>${e(name)}</strong><small>${e(version.summary)}</small></div>${!roundDownloadName(name)?`<button type="button" data-open="${e(target.id)}" ${attrs}>预览</button>`:''}<button type="button" data-download="${e(target.id)}" ${attrs}>下载</button></article>`;
}

export function projectRoundMarkup(data,project,{selected,workflow=false}={}){
 const record=projectRounds(data,project.id),rounds=record?.rounds||[];
 const number=rounds[Number(selected)-1]?Number(selected):record?.finalRound||rounds.length;
 const round=rounds[number-1];
 const phase=projectPhase(data,project);
 const results=round?roundResults(data,round):[];
 const linked=new Set(rounds.flatMap(entry=>roundResults(data,entry).map(row=>row.file?.id)));
 const oldFiles=data.files.filter(file=>file.projectId===project.id&&!linked.has(file.id));
 const submitted=results.filter(row=>row.version);
 const legacy=oldFiles.at(-1);
 const lead=submitted.find(row=>row.sourceVersion?.attachment)||submitted[0]||(!round&&legacy?{file:legacy,version:legacy.versions.find(v=>v.id===legacy.currentVersionId)}:null);
 const local=['localhost','127.0.0.1','[::1]'].includes(globalThis.location?.hostname);
 const active=!local&&project.lifecycle==='active'&&!record?.finalRound;
 const canReview=active&&submitted.length>0&&submitted.length===results.length&&(!round.decision||round.decision.status==='returned');
 const scene=workflow?workflowBackground(project,data.projects.findIndex(row=>row.id===project.id)):projectBackground(project,data);
 const refs=data.workspace.references.filter(row=>row.projectId===project.id);
 const receipts=data.workspace.handoffs.filter(row=>row.projectId===project.id);
 const canStart=active&&!record;
 const agents=round?.assignments.map(item=>agentNames[item.agent])||[];
 const finalLabel=record?.finalRound?roundName(record.finalRound)+' · 终版':'';
 const historic=oldFiles.map(file=>fileCard({file,version:file.versions.find(v=>v.id===file.currentVersionId)})).join('');
 const related=data.isDemo?[]:jobs(data).filter(job=>job.projectId===project.id);
 return `<section class="round-project${workflow?' round-project-workflow':''}">
  <div class="round-scene" aria-hidden="true"><img src="${e(scene.src)}"${scene.fallback&&scene.fallback!==scene.src?` data-scene-fallback="${e(scene.fallback)}"`:''} style="${focalStyle(scene.focalPoint)}" alt="" decoding="async"></div>
  <header class="round-toolbar">${workflow?'':'<a class="round-back" href="#/projects" data-detail-return aria-label="返回项目列表" title="返回项目列表"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M20 12H4m7-7-7 7 7 7"/></svg></a>'}<div class="round-heading"><small>${e(project.category)}</small><h3${workflow?' id="workflow-case-title" data-case-flip-title':''}>${e(project.name)}</h3><span class="round-id">${e(project.id)}</span></div><div class="round-toolbar-actions"><span class="round-phase"${workflow?' data-case-flip-stage':''} data-phase="${phase}">${phaseLabel[phase]}${number?' · '+roundName(number):''}</span><button type="button" data-action="retry">刷新流水线</button>${workflow?`<a href="${projectHref(project.id,number)}">项目详情 ↗</a>`:''}</div></header>
  <section class="round-overview"><dl>
    <div><dt>业务分类</dt><dd>${e(project.category)}</dd></div><div><dt>交付截止时间</dt><dd>${e(project.deadline||'未设置')}</dd></div>
    <div><dt>负责人</dt><dd>${e(project.owner)}</dd></div><div><dt>协同智能体</dt><dd>${agents.length?'Grok Bot · '+agents.join(' · '):'—'}</dd></div>
   </dl><div class="round-brief"><strong>原始需求</strong><p>${e(project.description)}</p></div></section>
  <div class="round-layout">
   <section class="round-panel"><header><h4>智能体协作流水线</h4>${number?`<small>${roundName(number)}</small>`:''}</header>
    ${round?`<ol class="round-agents"><li><strong>Grok Bot</strong><small>${results.length?'已派单':'待派单'}</small><p>${e(round.brief)}</p></li>${results.map(row=>`<li><strong>${agentNames[row.agent]}</strong><small>${row.version?'已提交':'待提交'}</small><p>${e(row.version?.summary||row.instruction)}</p></li>`).join('')}</ol>`:`<p>暂无轮次</p>${canStart?`<button type="button" data-action="round-start" data-project="${e(project.id)}">发起 Round 01</button>`:''}`}
   </section>
   <section class="round-panel"><header><h4>${round?'本轮交付成果':'项目产物'}</h4>${finalLabel?`<small>${finalLabel}</small>`:''}</header>
    ${lead?`<div class="round-preview">${lead.sourceVersion?.attachment?.mime?.startsWith('image/')?`<img alt="${e(lead.file.name)}" src="/api/noor/files/${e(lead.sourceVersion.attachment.fileId)}?preview=1">`:`<strong>${e(lead.file.name)}</strong><p>${e(lead.sourceVersion?.attachment?lead.version.summary:(lead.version.content||lead.version.summary||'').slice(0,1200))}</p>`}</div>`:'<p>暂无交付成果</p>'}
    ${results.length?`<div class="round-results">${results.map(row=>row.version?fileCard(row):`<article class="round-file"><strong>${agentNames[row.agent]}</strong><small>待提交</small></article>`).join('')}</div>`:''}
    ${round?`<div class="round-actions"><a href="${e(letterHref(project.id,number))}">${canReview&&!round.decision?'提出修改意见':'查看文字交接'}</a>${canReview?`<button type="button" data-action="round-final" data-project="${e(project.id)}" data-round="${number}">确认终版</button>`:''}</div>`:''}
   </section>
  </div>
  <details class="round-disclosure"${selected?' open':''}><summary>往轮版本与文字交接 <span>${rounds.length}</span></summary>
   ${rounds.length?`<ol class="round-history">${rounds.map((entry,index)=>`<li><a href="${e(projectHref(project.id,index+1))}"${index+1===number?' aria-current="true"':''}>${roundName(index+1)}</a><span>${record.finalRound===index+1?'终版':entry.decision?.status==='returned'?'已批注':index+1===rounds.length?phaseLabel[phase]:''}</span><a href="${e(letterHref(project.id,index+1))}">文字交接 ↗</a>${entry.decision?.comment?`<p>${e(entry.decision.comment)}</p>`:''}</li>`).join('')}</ol>`:'<p>暂无轮次记录</p>'}
   ${!record?`<a href="${e(letterUrl({projectId:project.id}))}">查看文字交接 ↗</a>`:''}
   ${historic?`<div class="round-results">${historic}</div>`:''}
   ${receipts.map(row=>`<section class="round-legacy-handoff"><h4>交接记录 · ${e(row.recipient)}</h4><p>${e(row.note)}</p><div class="round-results">${row.outputs.map(output=>{
    const file=data.files.find(item=>item.id===output.fileId),version=file?.versions.find(item=>item.id===output.versionId);
    return version?fileCard({file,version}):'';
   }).join('')}</div></section>`).join('')}</details>
  <details class="round-disclosure"><summary>原始需求与素材 <span>${refs.length}</span></summary><p>${e(project.description)}</p>
   ${refs.map(row=>{const source=data.workspace.materials.find(item=>item.id===row.materialId);return `<a href="#/library?selected=${encodeURIComponent(row.materialId)}&version=${encodeURIComponent(row.versionId)}">${e(source?.name)}</a>`;}).join('')}</details>
  ${related.length?`<section class="round-panel round-related"><h4>关联的智能体任务登记</h4><div class="button-row">${related.map(job=>`<a class="outline-button" href="#/agents?selected=${encodeURIComponent(job.id)}">${e(job.agent)} · ${e(job.title)} · ${e(agentJobState(data,job).label)}</a>`).join('')}</div><p class="subtle">来源见任务记录：人工登记、合成测试或未经核验的 Agent 自报；不代表后台已连接。</p></section>`:''}
 </section>`;
}
