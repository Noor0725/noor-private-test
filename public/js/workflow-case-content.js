import {projectHandoffLink} from './project-handoff.js';
import {WORKFLOW_GALLERY_POOL} from './workflow-backgrounds.js';
import {runForProject,materialVersion} from './workspace-model.js';
const e=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function documentCard(file,version,scope){
 if(!file||!version)return '';
 const image=version.previewImage||(file.type==='image'?version.url:'');
 const preview=file.type==='text'?`<pre>${e(version.content||'')}</pre>`:image?`<img src="${e(image)}" alt="${e(file.name)} · ${e(version.label)}" loading="lazy">`:'';
 return `<article class="workflow-case-document"><header><div><h4>${e(file.name)}</h4><p>${e(version.label)}${version.summary?' · '+e(version.summary):''}</p></div><div class="workflow-case-file-actions"><button type="button" data-open="${e(file.id)}" data-version="${e(version.id)}" data-scope="${scope}">预览 ↗</button><button type="button" data-download="${e(file.id)}" data-version="${e(version.id)}" data-scope="${scope}">下载 ↓</button></div></header>${preview?`<details><summary>展开内容</summary>${preview}</details>`:''}</article>`;
}
function receiptCard(receipt){
 return `<article class="workflow-case-document" data-workflow-receipt="${e(receipt.id)}"><h4>${e(receipt.recipient)}</h4><time>${e(receipt.at)}</time><p>${e(receipt.note)}</p></article>`;
}
// All text and file/version identifiers come from the existing workspace model.
export function renderWorkflowCase(d,pid,stepId){
 const run=runForProject(d,pid);if(!run)return '';
 const node=run.steps.find(s=>s.id===stepId)||run.current,project=run.project;
 const index=d.projects.findIndex(p=>p.id===pid),next=d.projects[(index+1)%d.projects.length];
 const inputs=run.references.map(r=>documentCard(d.workspace.materials.find(m=>m.id===r.materialId),materialVersion(d,r.materialId,r.versionId),'library')).join('');
 const outputs=run.outputs.map(o=>{const f=d.files.find(f=>f.id===o.fileId);return documentCard(f,f?.versions.find(v=>v.id===o.versionId),'output');}).join('');
 const currentReceipt=node.id==='handoff'?run.currentHandoff:null;
 const history=run.handoffs.filter(h=>h.id!==currentReceipt?.id);
 const handoff=currentReceipt?receiptCard(currentReceipt):node.id==='handoff'?`<button type="button" class="outline-button workflow-case-handoff" data-action="handoff" data-project="${e(pid)}"${run.canHandoff?'':' disabled'}>记录人工交接</button>`:'';
 return `<template data-workflow-case><article class="workflow-case-project" data-project="${e(pid)}" data-step="${e(node.id)}" data-next-project="${e(next?.id||pid)}">
 <header class="workflow-case-header"><p class="workflow-case-kicker">${String(index+1).padStart(2,'0')} / ${String(d.projects.length).padStart(2,'0')}</p><h2 id="workflow-case-title" data-case-flip-title>${e(project.name)}</h2><p class="workflow-case-stage" data-case-flip-stage>${e(node.name)}</p><p class="workflow-case-state">${e(node.state)}</p>${projectHandoffLink(d,pid)}</header>
 <div class="workflow-case-body"><section class="workflow-case-node"><dl><div><dt>负责人</dt><dd>${e(project.owner||'未设置')}</dd></div><div><dt>执行方式</dt><dd>${e(node.actor)}</dd></div><div><dt>执行状态</dt><dd>${e(node.state)}</dd></div></dl><p>${e(node.description)}</p>${handoff}</section>
 <nav class="workflow-case-timeline" aria-label="六阶段时间线">${run.steps.map((s,i)=>`<button type="button" data-case-node="${e(s.id)}" ${s.id===node.id?'aria-current="step"':''}><span>${String(i+1).padStart(2,'0')}</span><strong>${e(s.name)}</strong><small>${e(s.state)}</small></button>`).join('')}</nav>
 <section class="workflow-case-files"><h3>文档与产出</h3>${outputs||'<p class="workflow-case-empty">当前项目尚无已保存产出。</p>'}</section>
 <section class="workflow-case-files"><h3>输入材料</h3>${inputs||'<p class="workflow-case-empty">当前项目尚未引用输入材料。</p>'}</section>
 ${history.length?`<section class="workflow-case-files"><h3>交接记录</h3>${history.map(receiptCard).join('')}</section>`:''}
 <section class="workflow-case-gallery" aria-label="参考画廊"><h3>参考画廊</h3><div>${[index%WORKFLOW_GALLERY_POOL.length,(index+1)%WORKFLOW_GALLERY_POOL.length].map(i=>`<figure><img src="${WORKFLOW_GALLERY_POOL[i].src}" alt="《自由的你》参考照片" loading="lazy"></figure>`).join('')}</div></section>
 <footer class="workflow-case-next"><button type="button" data-case-next><span>NXT PROJ</span><strong>${e(next?.name||project.name)}</strong><i aria-hidden="true">↗</i></button></footer></div></article></template>`;
}
