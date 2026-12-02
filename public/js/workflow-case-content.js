import {internalActionMarkup} from './internal-actions.js';
import {workflowRoundMarkup} from './workflow-round-view.js';
const e=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function renderWorkflowCase(data,pid,round){
 const project=data.projects.find(project=>project.id===pid);
 if(!project)return '';
 return `<template data-workflow-case><article class="workflow-case-project" data-project="${e(pid)}" data-step="rounds"><div class="workflow-case-body">${internalActionMarkup(workflowRoundMarkup(data,project,{selected:round}))}</div></article></template>`;
}
