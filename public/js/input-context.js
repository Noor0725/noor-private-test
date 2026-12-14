// A review is bound to output version AND the selected template/source-version context.
export const TEMPLATES = Object.freeze([
  {
    id: 'lesson',
    name: '精品课 · 双重审核',
    categories: ['精品课'],
    description: '整理输入材料，分别确认内容与课程初稿。',
  },
  {
    id: 'presentation',
    name: 'PPT · 内容到初稿',
    categories: ['PPT'],
    description: '先审核内容范围，再验收演示初稿。',
  },
  {
    id: 'document',
    name: '文档 · 整理与校对',
    categories: ['论文', '文案'],
    description: '整理引用和结构；内容与格式初稿都保留人工节点。',
  },
  {
    id: 'personal',
    name: '个人项目 · 人工确认',
    categories: ['个人项目', '软件开发'],
    description: '核对需求和当前版本，由本人决定下一步。',
  },
]);

export const defaultTemplate = (category) =>
  TEMPLATES.find((t) => t.categories.includes(category)) || TEMPLATES.find((t) => t.id === 'personal');
export const REVIEW_KINDS = Object.freeze(['内容审核', '初稿定版']);
export const hasInputBinding = (d) => !d.isDemo && d.workspace?.schema === 2;
export function inputSignature(d, pid) {
  const p = d.projects.find((p) => p.id === pid),
    fallback = defaultTemplate(p?.category).id;
  return JSON.stringify({
    template: d.workspace.plans.find((p) => p.projectId === pid)?.templateId || fallback,
    inputs: d.workspace.references
      .filter((r) => r.projectId === pid)
      .map((r) => ({
        ...r,
        currentSourceVersion: d.workspace.materials.find((m) => m.id === r.materialId)?.currentVersionId,
      }))
      .sort((a, b) => a.materialId.localeCompare(b.materialId)),
  });
}
export const outdatedInputs = (d, pid) =>
  hasInputBinding(d) &&
  d.workspace.references.some(
    (r) =>
      r.projectId === pid &&
      r.versionId !== d.workspace.materials.find((m) => m.id === r.materialId)?.currentVersionId
  );
export const reviewContextCurrent = (d, a) =>
  !hasInputBinding(d) || a.inputSignature === inputSignature(d, a.projectId);
export function currentReviews(d, projectId) {
  const versions = new Map(d.files.map((file) => [file.id, file.currentVersionId]));
  return d.approvals.filter(
    (a) =>
      (!projectId || a.projectId === projectId) &&
      versions.has(a.fileId) &&
      versions.get(a.fileId) === a.versionId &&
      reviewContextCurrent(d, a)
  );
}
export function availableReviewKinds(d, fileId, versionId) {
  return REVIEW_KINDS.filter(
    (kind) =>
      !d.approvals.some(
        (a) =>
          a.fileId === fileId && a.versionId === versionId && a.kind === kind && reviewContextCurrent(d, a)
      )
  );
}
export function invalidateInputReviews(d, pids) {
  if (!hasInputBinding(d)) return;
  for (const a of d.approvals)
    if (pids.includes(a.projectId) && a.status === 'pending' && !reviewContextCurrent(d, a)) {
      a.status = 'superseded';
      a.supersededReason = '输入版本或流程模板已变化，请重新送审';
    }
}
