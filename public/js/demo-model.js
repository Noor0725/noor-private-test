// Shared validation and counting for the local demo. No network or DOM access.
export class DemoDataError extends Error {}

const textFields = {
  projects: ['id','name','status','tone','next','deadline','action','description'],
  approvals: ['id','projectId','number','title','status','description','view','confirm','kind'],
  agents: ['name','status','tone','description'],
  activity: ['time','text','actor','projectId'],
  artifacts: ['id','name','version','type','status','tone','projectId']
};
const record = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const nonempty = (value) => typeof value === 'string' && value.trim().length > 0;
function requireValue(condition, field, expectation) {
  if (!condition) throw new DemoDataError(`${field}：${expectation}`);
}

export function validateDemo(value) {
  requireValue(record(value), 'data', '需要数据对象');
  requireValue(value.isDemo === true, 'isDemo', '必须为 true');
  requireValue(nonempty(value.version), 'version', '需要版本文本');
  for (const [collection, fields] of Object.entries(textFields)) {
    requireValue(Array.isArray(value[collection]), collection, '需要数组');
    const ids = new Set();
    value[collection].forEach((item, index) => {
      const prefix = `${collection}[${index}]`;
      requireValue(record(item), prefix, '需要记录对象');
      for (const field of fields) requireValue(nonempty(item[field]), `${prefix}.${field}`, '缺失或不是非空文本');
      if (fields.includes('id')) {
        requireValue(/^[A-Za-z0-9_-]+$/.test(item.id), `${prefix}.id`, '需要安全的标识符');
        requireValue(!ids.has(item.id), `${prefix}.id`, '标识符不能重复');
        ids.add(item.id);
      }
      if (collection === 'projects') {
        requireValue(typeof item.blocked === 'boolean', `${prefix}.blocked`, '需要布尔值');
        requireValue(Array.isArray(item.files) && item.files.every(nonempty), `${prefix}.files`, '需要文件名文本数组');
      }
      if (collection === 'activity') requireValue(['','gold-dot','dim-dot'].includes(item.tone), `${prefix}.tone`, '缺失或不是有效活动样式');
      else if (fields.includes('tone')) requireValue(['gold','cyan'].includes(item.tone), `${prefix}.tone`, '需要 gold 或 cyan');
    });
  }
  const projectIds = new Set(value.projects.map((project) => project.id));
  for (const collection of ['approvals','activity','artifacts']) {
    value[collection].forEach((item, index) => requireValue(projectIds.has(item.projectId), `${collection}[${index}].projectId`, '关联项目不存在'));
  }
  return value;
}

export function projectCounts(data, decisions = {}) {
  const blocked = data.projects.filter((project) => {
    if (!project.blocked) return false;
    const reviews = data.approvals.filter((approval) => approval.projectId === project.id);
    const confirmed = reviews.length > 0 && reviews.every((approval) => Object.hasOwn(decisions, approval.id) && decisions[approval.id] === 'confirm');
    return !confirmed;
  }).length;
  return { total: data.projects.length, blocked };
}
