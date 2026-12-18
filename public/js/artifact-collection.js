import {escapeHtml as escape} from './markup.js';
import {jobs} from './agent-work.js';
import {reviewContextCurrent} from './input-context.js';
import {ROUND_AGENTS,paperFinalChoices, projectPhase, projectRounds, roundName, previewResult, roundResults} from './project-rounds.js';
import {isPaperProject,paperDraft,paperFinalReduction} from './paper-reduction.js';
import {letterUrl} from './project-handoff.js';
import {fileVersion,projectState} from './workflow-model.js';
import {attachmentKind} from './attachment-preview.js';
import {fileDetailHref} from './file-detail-origin.js';
import {businessCategories, projectCategory} from './business-categories.js';

import {roleName} from './order-policy.js';
import {agentName} from './upload-contract.js';
const agents=Object.keys(ROUND_AGENTS).map(slug=>[slug,agentName(slug)]);
const engineeringName = /\.(?:diff|patch|log|trace|map)$|\bgit\s*(?:commit|hash|diff|status|log)\b|\b(?:commit|sha)\s+[a-f\d]{7,40}\b|\bdiff --git\b|\b[a-f\d]{40}\b|代码差异|代码补丁|终端(?:执行|输出|日志)|视口(?:像素|计算)|(?:桌面|移动端|浏览器|路由|导航|布局|渲染|滚动|工作流|部署|权限|卡片).{0,18}(?:验收|实测|复测|验证|测试|日志|检查)|逐项实测|工程日志/iu;
const textFormat = /\.(?:txt|md|json|csv)$/i;
const stamp = new Intl.DateTimeFormat('zh-CN', {timeZone:'Asia/Shanghai', dateStyle:'short', timeStyle:'short'});

function clientAsset({file, version, source, sourceVersion, agent, displayRole}) {
  if (!file || !version) return null;
  const attachment = sourceVersion?.attachment ?? version.attachment;
  const name = attachment?.name || file.name;
  const type = attachment?.mime;
  if (!name || engineeringName.test(name) || engineeringName.test(file.name)) return null;
  const content = sourceVersion?.content ?? version.content;
  const storedText = file.type === 'text' && typeof content === 'string' && content.trim();
  if (!attachment && !version.url && !storedText) return null;
  if (!attachment && storedText && engineeringName.test(content.split('\n', 3).join(' '))) return null;
  const format = /\.([a-z\d]{1,9})$/i.exec(name)?.[1]?.toUpperCase() || (storedText ? 'TXT' : file.type.toUpperCase());
  const canPreview = attachment ? attachmentKind({name,mime:type})!=='other'
    : file.type === 'image' || Boolean(storedText || version.previewImage);
  return {
    agent, name, format, canPreview, at:version.at,...(displayRole?{displayRole}:{}),
    scope:sourceVersion && attachment ? 'library' : 'output',
    id:sourceVersion && attachment ? source.id : file.id,
    versionId:sourceVersion && attachment ? sourceVersion.id : version.id,
    originalTextName:!attachment && textFormat.test(name),
  };
}

function projectDeliveries(data, project) {
  const record = projectRounds(data, project.id);
  const projectJobs = jobs(data).filter(job => job.projectId === project.id);
  const synthetic = new Set(projectJobs.filter(job => job.provenance === 'synthetic').flatMap(job => job.deliveries.map(row => row.fileId)));
  const tracked = new Set();
  const rounds = (record?.rounds ?? []).map((round, index) => {
    const results = roundResults(data, round);
    results.forEach(result => { if (result.file) tracked.add(result.file.id); });
    const assets = results.map(row=>clientAsset({...row,displayRole:round.plan?roleName(round.plan,row.agent):''})).filter(Boolean);
    const ready = assets.length > 0 && assets.length === results.length && results.every(result =>
      !result.missing.length && result.review && (round.decision?.status === 'returned' ||
        (!round.decision && result.review.status === 'pending' && result.file.currentVersionId === result.version.id
          && reviewContextCurrent(data, result.review))));
    for(const row of results){
      const preview=previewResult(row);
      const asset=preview&&clientAsset(preview);
      if(asset)assets.push(asset);
    }
    return {number:index + 1, assets, ready, decision:round.decision?.status, sample:round.plan?.stage==='sample'};
  });
  const older = new Map();
  for (const job of projectJobs) {
    if (job.provenance === 'synthetic') continue;
    for (const delivery of job.deliveries) {
      if (tracked.has(delivery.fileId)) continue;
      const file = data.files.find(item => item.id === delivery.fileId);
      const source = data.workspace.materials.find(item => item.id === delivery.materialId);
      const sourceVersion = source?.versions.find(item => item.id === delivery.materialVersionId);
      const asset = clientAsset({file, version:fileVersion(data, file?.id, delivery.versionId), source, sourceVersion, agent:job.agent?.toLowerCase()});
      if (asset) older.set(delivery.fileId, asset);
    }
  }
  // Records made before round assignment remain visible without invented rounds
  // or agent attribution. Operational events never enter this collection.
  for (const file of data.files) {
    if (file.projectId !== project.id || tracked.has(file.id) || older.has(file.id) || synthetic.has(file.id)) continue;
    const asset = clientAsset({file, version:fileVersion(data, file.id)});
    if (asset) older.set(file.id, asset);
  }
  const current = record?.finalRound || rounds.length;
  const phase = projectPhase(data, project);
  const reduction=paperFinalReduction(data,record);
  const draft=reduction?.status==='delivered'?paperDraft(data,reduction):null;
  const finalAsset=draft&&{id:draft.source.id,versionId:draft.sourceVersion.id,scope:'library',
    format:/\.([a-z\d]{1,9})$/i.exec(draft.name)?.[1]?.toUpperCase()||'TXT',name:draft.name,canPreview:true,
    at:data.activities.find(event=>event.fileId===record.finalFileId&&event.title==='确认降重稿并交付')?.at};
  const paperChoices=paperFinalChoices(data,project,record,current).filter(choice=>choice.fileId!==record?.finalFileId);
  return {project, rounds, current, category:projectCategory(project.category), phase, status:projectState(data,project),
    finalized:Boolean(record?.finalRound)&&phase==='delivered', reduction, finalAsset, paperChoices, legacy:[...older.values()]};
}

function collectionHref(category, project, collapsed) {
  const q = new URLSearchParams();
  if (category) q.set('category', category);
  if (project) q.set('project', project);
  if (collapsed) q.set('collapsed', '1');
  return '#/artifacts' + (q.size ? '?' + q : '');
}

function assetMarkup(asset) {
  const attrs = `data-version="${escape(asset.versionId)}" data-scope="${asset.scope}"`;
  const date = asset.at && Number.isFinite(Date.parse(asset.at)) ?
    `<time datetime="${escape(asset.at)}">${escape(stamp.format(new Date(asset.at)))}</time>` : '<span>时间未记录</span>';
  return `<div class="delivery-file">
    <div class="delivery-file-meta"><span>.${escape(asset.format.toLowerCase())} · ${escape(asset.displayRole||"交付产物")}</span>${date}</div>
    <strong>${escape(asset.name)}</strong>
    <div class="delivery-file-actions">
      <button type="button" data-noor-route="${escape(fileDetailHref(asset.id,asset.versionId,asset.scope))}"${asset.canPreview ? '' : ' disabled title="此格式仅提供原文件下载"'}>直接预览</button>
      <button type="button" data-download="${escape(asset.id)}" ${attrs}${asset.originalTextName ? ' data-artifact-original-name' : ''}>一键下载</button>
    </div>
  </div>`;
}

function lanesMarkup(assets) {
  const other = assets.filter(asset => !agents.some(([key]) => key === asset.agent));
  return `<div class="delivery-lanes">${agents.map(([key, label]) => {
    const files = assets.filter(asset => asset.agent === key);
    return `<section class="delivery-lane" aria-label="${label} 交付"><h5>${label} 交付</h5>${files.map(assetMarkup).join('') || '<p class="delivery-empty">暂无可展示的交付文件</p>'}</section>`;
  }).join('')}${other.length ? `<section class="delivery-lane delivery-lane-other"><h5>其他已登记交付</h5>${other.map(assetMarkup).join('')}</section>` : ''}</div>`;
}

function roundMarkup(group, round) {
  const label = round.number ? roundName(round.number) : '历史交付 · 未分轮';
  const selected=round.number===group.current;
  const status = selected&&group.finalized ? '交付终版' : selected&&group.reduction?'选定终版':round.decision==='advanced'?'样稿已确认':round.decision === 'returned' ? '已批注' : '';
  const href = letterUrl({projectId:group.project.id, jobId:round.number ? 'round:'+round.number : ''});
  return `<details class="delivery-round"${round.number === group.current || !group.current ? ' open' : ''}>
    <summary><span>${label}</span><small>${status || round.assets.length+' 份文件'}</small></summary>
    ${lanesMarkup(round.assets)}
    ${selected&&group.finalAsset?`<section class="delivery-lane"><h5>降重终稿</h5>${assetMarkup(group.finalAsset)}</section>`:''}
    <div class="delivery-round-footer"><a href="${escape(href)}">${selected&&group.reduction?(group.reduction.draft?'审阅降重稿':'查看降重进度'):'拆信审阅并批注'} ↗</a></div>
  </details>`;
}

export function artifactCollectionMarkup(data, q) {
  const category = businessCategories.find(([key]) => key === q.get('category'));
  const filter = category?.[0] || '';
  const all = data.projects.map(project => projectDeliveries(data, project));
  const list = category ? all.filter(group => group.category === category[1]) : all;
  const selected = list.find(group => group.project.id === q.get('project')) ?? list[0];
  const round = selected?.rounds[selected.current - 1];
  const paper=isPaperProject(selected?.project);
  const canShowFinal = round && !round.sample && selected.phase !== 'delivered' && !data.isDemo&&(!selected.reduction||selected.paperChoices.length);
  const finalLabel=paper?(selected.reduction?'更换终版':'选定终版'):'确认终版';
  const filters = [['', '全部'], ...businessCategories].map(([key, label]) => {
    const count = key ? all.filter(group => group.category === label).length : all.length;
    return `<a href="${escape(collectionHref(key || 'all'))}"${filter === key ? ' aria-current="page"' : ''}><span>${label}</span><small>${count}</small></a>`;
  }).join('');
  return `<div class="artifact-collection">
    <aside class="delivery-hud" data-artifact-hud aria-label="交付中控">
      <header class="delivery-hud-head"><h3>交付中控</h3><span>${all.length} 个项目</span></header>
      <nav class="delivery-filters" aria-label="业务品类">${filters}</nav>
      ${selected ? `<div class="delivery-focus"><div><small>当前项目</small><span class="delivery-status" data-phase="${selected.phase}">${selected.status}</span></div><strong>${escape(selected.project.name)}</strong><small>${selected.current ? roundName(selected.current) : '暂无轮次'}</small>
        ${canShowFinal ? `<button type="button" data-action="round-final" data-artifact-final data-project="${escape(selected.project.id)}" data-round="${round.number}"${(paper?selected.paperChoices.length:round.ready) ? '' : ' disabled'}>${finalLabel}</button>` : ''}
      </div>` : ''}
    </aside>
    <div class="delivery-projects" aria-label="项目交付产物">
      ${list.map(group => {
        const {project} = group, open = group === selected && q.get('collapsed') !== '1';
        const projectKey = escape(encodeURIComponent(project.id));
        const rounds = open ? [
          ...group.rounds.map(item => roundMarkup(group, item)),
          group.legacy.length ? roundMarkup(group, {assets:group.legacy}) : '',
          !group.rounds.length && !group.legacy.length ? '<p class="delivery-empty">暂无客户交付文件。</p>' : '',
        ].join('') : '';
        return `<article class="delivery-project"${open ? ' data-delivery-selected' : ''}>
          <header class="delivery-project-head">
            <div class="delivery-project-copy">
              <div class="delivery-project-meta"><span class="delivery-category">${escape(group.category)}</span><span>${group.current ? roundName(group.current) : '暂无轮次'}</span><span>截止 ${escape(project.deadline || '未设置')}</span></div>
              <h3 id="delivery-title-${projectKey}">${escape(project.name)}</h3>
              <p class="delivery-request"><span>原始需求</span> ${escape(project.description || '未记录')}</p>
            </div>
            <span class="delivery-status" data-phase="${group.phase}">${group.status}</span>
            <button type="button" class="delivery-project-toggle" id="delivery-toggle-${projectKey}"
              aria-labelledby="delivery-title-${projectKey}" aria-expanded="${open}" aria-controls="delivery-rounds-${projectKey}"
              data-noor-route="${escape(collectionHref(filter, project.id, open))}"></button>
          </header>
          <div class="delivery-rounds" id="delivery-rounds-${projectKey}"${open ? '' : ' hidden'}>${rounds}</div>
        </article>`;
      }).join('') || '<p class="delivery-empty" role="status">当前品类暂无项目。</p>'}
    </div>
  </div>`;
}
