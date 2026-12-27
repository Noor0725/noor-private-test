import {
  agentRegister,
  agentReport,
  agentLink,
  agentUpdate,
  agentRetry,
  agentAttach,
  agentDeliver,
} from '../../public/js/agent-work.js';
import {
  assignProjectRound,
  changePaperReduction,
  decideProjectRound,
  startProjectRounds,
  transferProjectRound,
  restartProjectRound,
} from '../../public/js/project-rounds.js';
import {
  createPersonalProject,
  editPersonalProject,
  saveTask,
  registerTextArtifact,
  savePersonalVersion,
  submitVersion,
} from '../../public/js/personal-workspace.js';
import {
  createSource,
  updateSource,
  linkMaterial,
  setTemplate,
  recordHandoff,
  saveFileSource,
} from '../../public/js/workspace-model.js';
import { decide, WorkflowError } from '../../public/js/workflow-model.js';

function reject(status, message) {
  throw Object.assign(new WorkflowError(message), { status });
}

const orderId = (time,id) => 'NOOR-' + time.slice(0, 4) + '-' + id;

function intake(data, args, time, uid, id) {
  const projectId = orderId(time,id);
  const { name, category, deadline, brief } = args;
  createPersonalProject(
    data,
    { name, category, deadline, description: brief, acceptance:args.acceptance, order:args.order, owner:args.plan||args.order?'business':'Grok Bot' },
    time,
    projectId
  );
  startProjectRounds(data, projectId, brief, time, args.plan);
  return assignProjectRound(data, { ...args, projectId, round: 1 }, time, id);
}

async function attachUpload(data, args, time, uid, id, readFile) {
  const { jobId, name, source, summary, fileId } = args;
  const material = saveFileSource(data, { name, source, summary, ...(await readFile(fileId)) }, uid);
  return agentAttach(
    data,
    { jobId, materialId: material.id, versionId: material.currentVersionId },
    time,
    uid + '-link'
  );
}

// Parameters follow the existing domain functions. Every round command has
// an explicit authority, including server-only reduction transitions.
const reductionFields = ['projectId', 'fileId', 'attemptId'];
const commands = {
  agentReport: {
    fields: [
      'agent',
      'projectId',
      'title',
      'externalTaskId',
      'taskUrl',
      'reportId',
      'status',
      'observedAt',
      'summary',
      'materialId',
      'versionId',
    ],
    run: agentReport,
  },
  agentRegister: {
    fields: ['agent', 'projectId', 'title', 'externalTaskId', 'provenance', 'note', 'taskUrl'],
    run: agentRegister,
  },
  agentLink: { fields: ['jobId', 'taskUrl'], run: agentLink },
  agentUpdate: { fields: ['jobId', 'status', 'reason', 'observedAt'], run: agentUpdate },
  agentRetry: { fields: ['jobId', 'note'], run: agentRetry },
  agentAttach: { fields: ['jobId', 'materialId', 'versionId'], run: agentAttach },
  agentUpload: { fields: ['jobId', 'fileId', 'name', 'source', 'summary'], run: attachUpload },
  agentDeliver: { fields: ['jobId', 'name', 'content', 'summary', 'kind', 'question'], run: agentDeliver },
  roundStart: {
    authority: 'owner',
    fields: ['projectId', 'brief', 'plan'],
    run: (data, args, time) => startProjectRounds(data, args.projectId, args.brief, time, args.plan),
  },
  roundAssign: {
    authority: 'agent',
    fields: ['projectId', 'round', 'assignments', 'model', 'reasoningEffort', 'host', 'pptAssets'],
    run: (data, args, time, uid, id) => assignProjectRound(data, args, time, id),
  },
  roundIntake: {
    authority: 'agent',
    fields: ['name', 'category', 'deadline', 'brief', 'assignments', 'model', 'reasoningEffort', 'plan', 'order', 'acceptance', 'host', 'pptAssets'],
    run: intake,
  },
  roundRestart: {
    authority: 'owner',
    fields: ['projectId', 'round', 'comment', 'mode', 'reviewAt', 'resample'],
    run: restartProjectRound,
  },
  roundTransfer: {
    authority: 'owner',
    fields: ['projectId', 'round', 'reason'],
    run: transferProjectRound,
  },
  roundDecide: {
    authority: 'owner',
    fields: ['projectId', 'round', 'decision', 'comment', 'fileId', 'receipt', 'reviewAt', 'resample'],
    run: decideProjectRound,
  },
  roundReductionClaim: { authority: 'reduction', fields: reductionFields },
  roundReductionTask: { authority: 'reduction', fields: [...reductionFields, 'xiezuogou_task_id'] },
  roundReductionComplete: {
    authority: 'reduction',
    fields: [...reductionFields, 'xiezuogou_task_id', 'name', 'content', 'attachment'],
  },
  roundReductionFail: { authority: 'reduction', fields: [...reductionFields, 'reason'] },
  roundReductionRetry: { authority: 'owner', fields: [...reductionFields, 'confirmCost'] },
  roundReductionDeliver: { authority: 'owner', fields: reductionFields },
  projectCreate: {
    fields: ['name', 'category', 'owner', 'stage', 'next', 'deadline', 'description', 'acceptance', 'order'],
    run: (data, args, time, uid, id) => createPersonalProject(data,args,time,args.order?orderId(time,id):uid),
  },
  projectEdit: {
    fields: ['projectId', 'values'],
    run: (data, args, time, uid) => editPersonalProject(data, args.projectId, args.values, time, uid),
  },
  taskSave: { fields: ['projectId', 'id', 'title', 'owner', 'status'], run: saveTask },
  artifactCreate: { fields: ['projectId', 'name', 'content', 'summary'], run: registerTextArtifact },
  versionCreate: {
    fields: ['fileId', 'content', 'summary'],
    run: (data, args, time, uid) =>
      savePersonalVersion(data, args.fileId, args.content, args.summary, time, uid),
  },
  reviewSubmit: { fields: ['fileId', 'versionId', 'kind', 'question'], run: submitVersion },
  reviewDecide: {
    fields: ['approvalId', 'decision', 'comment'],
    run(data, args, time, uid) {
      decide(data, args.approvalId, args.decision, args.comment, time, uid);
      return { id: args.approvalId };
    },
  },
  sourceCreate: {
    fields: ['name', 'source', 'content', 'archiveShelf', 'archiveCategory'],
    run: (data, args, time, uid) => createSource(data, args, uid),
  },
  sourceVersion: {
    fields: ['materialId', 'content', 'summary'],
    run: (data, args, time, uid) => updateSource(data, args.materialId, args.content, args.summary, uid),
  },
  sourceFile: {
    fields: ['materialId', 'name', 'source', 'summary', 'fileId', 'archiveShelf', 'archiveCategory', 'projectId'],
    run: async (data, args, time, uid, id, readFile) => {
      const material=saveFileSource(data, { ...args, ...(await readFile(args.fileId)) }, uid);
      if(args.projectId!==undefined)linkMaterial(data,{
        projectId:args.projectId,materialId:material.id,versionId:material.currentVersionId,
      },time,uid+'-link');
      return material;
    },
  },
  referenceSave: {
    fields: ['materialId', 'versionId', 'projectId'],
    run(data, args, time, uid) {
      linkMaterial(data, args, time, uid);
      return {};
    },
  },
  templateSave: {
    fields: ['projectId', 'templateId'],
    run(data, args, time, uid) {
      setTemplate(data, args.projectId, args.templateId, time, uid);
      return {};
    },
  },
  handoffSave: {
    fields: ['projectId', 'recipient', 'note'],
    run(data, args, time, uid) {
      recordHandoff(data, args.projectId, args.recipient, args.note, time, uid);
      return {};
    },
  },
  preferences: {
    fields: ['density', 'reducedMotion'],
    run(data, args) {
      data.preferences = { ...data.preferences, ...args };
      return {};
    },
  },
};

function checkRoundOwnership(data, action, args) {
  const version = action === 'versionCreate' || action === 'reviewSubmit';
  const review = action === 'reviewDecide';
  if (!data.projectRounds?.length || (!args.jobId && !version && !review)) return;
  const managed = new Set();
  for (const record of data.projectRounds) {
    for (const round of record.rounds) {
      for (const item of round.assignments) managed.add(item.jobId);
    }
  }
  if (args.jobId && managed.has(args.jobId)) reject(409, '轮次任务需要通过智能体交付接口推进');
  for (const job of data.agentWork?.jobs || []) {
    if (!managed.has(job.id)) continue;
    for (const delivery of job.deliveries) {
      if (version && delivery.fileId === args.fileId) reject(409, '请在下一轮提交新版本');
      if (review && delivery.approvalId === args.approvalId) reject(409, '请在轮次信纸中统一审核本轮成果');
    }
  }
}

// Check the caller before looking up any persisted receipt. Validate fields and
// apply the change only to a fresh, revision-checked working copy.
export function workspaceCommand({ action, args, operationId }, authority) {
  const spec = typeof action === 'string' && Object.hasOwn(commands, action) ? commands[action] : undefined;
  if (String(action).startsWith('round') && (!spec?.authority || spec.authority !== authority)) {
    reject(403, '请使用该轮次操作的授权入口');
  }
  return (data, time, readFile) => {
    if (
      !args ||
      typeof args !== 'object' ||
      Array.isArray(args) ||
      Object.keys(args).some((key) => !spec?.fields.includes(key))
    )
      reject(400, '包含未知字段');
    if (!spec) reject(400, '操作不存在');
    const uid = action + '-' + operationId;
    if (action.startsWith('roundReduction'))
      return changePaperReduction(data, action, args, time, uid, operationId);
    checkRoundOwnership(data, action, args);
    return spec.run(data, args, time, uid, operationId, readFile);
  };
}
