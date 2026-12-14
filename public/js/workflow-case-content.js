import {escapeHtml as e} from './markup.js';
import {internalActionMarkup} from './internal-actions.js';
import {workflowRoundMarkup} from './workflow-round-view.js';
export function renderWorkflowCase(data,pid,round){
 const project=data.projects.find(project=>project.id===pid);
 if(!project)return '';
 return `<template data-workflow-case><article class="workflow-case-project" data-project="${e(String(pid))}" data-step="rounds"><div class="workflow-case-body">${internalActionMarkup(workflowRoundMarkup(data,project,{selected:round}))}</div></article></template>`;
}
