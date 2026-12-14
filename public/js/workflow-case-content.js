import { escapeHtml as e } from './markup.js';
import { internalActionMarkup } from './internal-actions.js';
import { projectRoundMarkup } from './project-round-view.js';
export function renderWorkflowCase(data, pid, round) {
  const project = data.projects.find((project) => project.id === pid);
  if (!project) return '';
  return `<template data-workflow-case><article class="workflow-case-project" data-project="${e(String(pid))}" data-step="rounds"><div class="workflow-case-body">${internalActionMarkup(projectRoundMarkup(data, project, { selected: round, workflow: true }))}</div></article></template>`;
}
