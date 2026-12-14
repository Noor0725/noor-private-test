import {currentReviews} from './input-context.js';
import { escapeHtml as e, routeHref as url } from './markup.js';
import { CATEGORIES, projectCategory } from './business-categories.js';
import {
  phaseLabel,
  projectPhaseCounts,
  fileVersion,
  approvalLabel,
} from './workflow-model.js';
// Static-only list presentation. Filtering and business models stay shared.

export function projects({ d, q, category, status, list, selected, params }, ui) {
  const { empty, select, search, head, projectDetail } = ui;
  return (
    head(
      '项目管理',
      'PROJECTS',
      `<button class="primary-button" data-action="new-project">＋ 新建项目</button>`
    ) +
    `<form class="filters" data-filter="projects">${select('category', '业务类型', [['', '全部类型'], ...CATEGORIES.map((x) => [x, x])], category)}${select('status', '项目状态', [['', '全部状态'], ...Object.entries(projectPhaseCounts(d)).map(([phase, count]) => [phaseLabel[phase], phaseLabel[phase] + ' · ' + count])], status)}${search(q.get('q'))}</form><div class="split-view project-master-detail"><aside class="project-list" aria-label="项目列表"><p class="result-meta">${list.length} 个项目 · ${d.isDemo ? '本地演示' : '个人工作区'}</p>${
      list
        .map((p) => {
          const pending = currentReviews(d, p.id).filter((a) => a.status === 'pending').length;
          return `<a class="project-list-item panel ${selected?.id === p.id ? 'selected' : ''}" href="${e(url('projects/' + p.id, params))}"><div class="project-list-top"><span class="project-glyph" aria-hidden="true">◇</span><div><h3>${e(p.name)}</h3><p>${e(p.description)}</p></div></div><div class="project-list-meta"><span>${e(projectCategory(p.category))} · ${e(p.stage)}</span><span>${e(p.owner)}</span><span>截止 ${e(p.deadline || '未设置')}</span><span>${d.files.filter((f) => f.projectId === p.id).length} 份文件 · ${pending} 项待审</span></div></a>`;
        })
        .join('') || empty()
    }</aside>${selected ? projectDetail(d, selected.id, q, true) : `<section class="panel page-panel">${empty('没有符合条件的项目')}</section>`}</div>`
  );
}

export function approvals({ d, q, status, pid, list, r, detail }, ui) {
  const { empty, select, search, head, title, time, projectOptions, pName } = ui;
  return (
    head('待我审批', 'APPROVALS') +
    `<form class="filters" data-filter="approvals">${select(
      'status',
      '处理状态',
      [
        ['pending', '待处理 · ' + d.approvals.filter((x) => x.status === 'pending').length],
        ['done', '已处理 · ' + d.approvals.filter((x) => x.status !== 'pending').length],
      ],
      status
    )}${select('project', '项目', projectOptions(d), pid)}${search(q.get('q'))}</form><div class="split-view approval-split"><aside class="panel queue-panel">${title('审批队列', list.length + ' 项')}${list.map((x) => `<a class="queue-item ${r?.id === x.id ? 'selected' : ''}" href="${e(url('approvals', { status, project: pid, q: q.get('q') || '', selected: x.id }))}"><strong>${e(pName(d, x.projectId))} · ${e(x.kind)}</strong><span>${e(fileVersion(d, x.fileId, x.versionId).label)} · ${e(x.applicant)}</span><small>${e(time(x.createdAt))} · ${e(approvalLabel(x))}</small></a>`).join('') || empty('暂无符合条件的审批')}</aside><section class="panel page-panel review-detail">${detail}</section></div>`
  );
}

export function artifacts({ d, q, pid, type, status, list, f, params, detail }, ui) {
  const { select, search, head, projectOptions, filesTable } = ui;
  return (
    head('项目产物', 'ARTIFACTS / RECENT FILES') +
    `<form class="filters" data-filter="artifacts">${search(q.get('q'))}${select('project', '项目', projectOptions(d), pid)}${select(
      'type',
      '文件类型',
      [
        ['', '全部类型'],
        ['text', '文字'],
        ['image', '图片'],
        ['pdf', 'PDF'],
        ['docx', 'Word'],
      ],
      type
    )}${select('status', '审核状态', [['', '全部状态'], ...['待审核', '已确认', '已退回', '未送审', '已归档'].map((x) => [x, x])], status)}</form><div class="split-view files-split"><section class="panel table-panel">${filesTable(d, list, { ...params, selected: f?.id })}</section><section class="panel page-panel file-detail">${detail}</section></div>`
  );
}

export function activity({ d, q, pid, type, actor, source, start, end, list, x, params }, ui) {
  const { a, empty, select, search, head, title, time, rows, projectOptions, pName } = ui;
  return (
    head(
      '活动记录',
      'ACTIVITY / TIMELINE',
      d.isDemo
        ? '<p class="subtle">示例与本地演示事件 · 无真实日志</p>'
        : '<p class="subtle">个人工作区操作记录 · 不代表 Agent 执行日志</p>'
    ) +
    `<form class="filters" data-filter="activity">${search(q.get('q'))}${select('project', '项目', projectOptions(d), pid)}${select('type', '类型', [['', '全部类型'], ...['项目', '任务', '审批', '文件', '项目产物', '资料', '工作流', '交接'].map((x) => [x, x])], type)}${select('actor', '执行者', [['', '全部执行者'], ...[...new Set(d.activities.map((x) => x.actor))].map((x) => [x, x])], actor)}${select(
      'source',
      '来源',
      d.isDemo
        ? [
            ['', '全部来源'],
            ['sample', '固定示例'],
            ['demo', '本地演示操作'],
          ]
        : [
            ['', '全部来源'],
            ['personal', '个人工作区操作'],
          ],
      source
    )}<label class="filter-field"><span>开始日期</span><input type="date" name="start" value="${e(start)}"></label><label class="filter-field"><span>结束日期</span><input type="date" name="end" value="${e(end)}"></label></form><div class="split-view activity-split"><section class="panel event-list">${list.map((item) => `<a class="event-row ${item.id === x?.id ? 'selected' : ''}" href="${e(url('activity', { ...params, selected: item.id }))}"><time>${e(time(item.at))}</time><div><strong>${e(item.title)}</strong><small>${e(pName(d, item.projectId))} · ${e(item.actor)}</small></div><span>${e(item.result)}<small>${item.source === 'personal' ? '个人记录' : item.source === 'sample' ? '固定示例' : '本地演示'}</small></span></a>`).join('') || empty()}</section><section class="panel page-panel">${x ? title('事件详情') + `<h3>${e(x.title)}</h3><p class="subtle">${e(time(x.at))} · ${x.source === 'personal' ? '个人工作区操作，不代表 Agent 执行' : x.source === 'sample' ? '固定示例，不是真实日志' : '本地演示操作，无真实执行'}</p>${rows([['项目', pName(d, x.projectId)], ['执行者', x.actor], ['结果', x.result], ...(x.versionId ? [['绑定版本', fileVersion(d, x.fileId, x.versionId)?.label || '—']] : [])])}<p class="event-description">${e(x.detail)}</p><div class="button-row">${a('projects/' + x.projectId, '查看项目')}${x.fileId ? a('artifacts', '查看绑定版本', { selected: x.fileId, ...(x.versionId ? { version: x.versionId } : {}) }) : ''}</div><details class="raw-log"><summary>本条记录详情</summary><pre>${e(JSON.stringify(x, null, 2))}</pre></details>` : empty('请选择事件')}</section></div>`
  );
}
