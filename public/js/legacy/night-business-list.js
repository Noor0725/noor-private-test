import { fileVersion } from '../workflow-model.js';
import { escapeHtml as escape, routeHref as route } from '../markup.js';
import { link, paramsWithout, projectName, noResults, missingSelection, heading } from '../night-list.js';

// Remove accidental repeated Chinese separators only in rendered prose. The
// stored audit event and its raw JSON remain verbatim (including URLs/ellipsis).
export const activityDisplayText = (value) => String(value ?? '').replace(/([。；，：、])(?:\s*\1)+/g, '$1');

const sourceLabel = (source) =>
  source === 'personal' ? '个人记录' : source === 'sample' ? '固定示例' : '本地演示';
export function renderNightBusiness({ d, q, list, parts }) {
  const selected = list.find((x) => x.id === q.get('selected')),
    params = paramsWithout(q, ['selected', 'version', 'tab', 'page']),
    previewCount = 3;
  const expanded = Boolean(selected && list.indexOf(selected) >= previewCount);
  const renderRows = (items) =>
    items
      .map((item) => {
        const open = selected?.id === item.id;
        return `<li class="night-event ${open ? 'is-open' : ''}" data-event-id="${escape(item.id)}"><a class="night-event-trigger" href="${escape(route('activity', open ? params : { ...params, selected: item.id }))}" aria-expanded="${open}" aria-controls="night-event-${escape(item.id)}"><time datetime="${escape(item.at)}">${escape(parts.time(item.at))}</time><strong>${escape(activityDisplayText(item.title))}</strong><span class="night-event-summary">${escape(activityDisplayText(item.result || sourceLabel(item.source)))}</span><span class="night-event-toggle">${open ? '收起记录' : '展开记录'} <span aria-hidden="true">＋</span></span></a><div class="night-event-body" id="night-event-${escape(item.id)}" ${open ? '' : 'hidden'}>${parts.rows([['项目', projectName(d, item.projectId)], ['执行者', item.actor], ['结果', item.result], ...(item.versionId ? [['绑定版本', fileVersion(d, item.fileId, item.versionId)?.label || '—']] : [])])}<p class="night-event-description">${escape(activityDisplayText(item.detail))}</p><div class="button-row">${link('projects/' + item.projectId, '查看项目')}${item.fileId ? link('artifacts', '查看绑定版本', { selected: item.fileId, ...(item.versionId ? { version: item.versionId } : {}) }) : ''}</div><details class="raw-log"><summary>本条记录详情</summary><pre>${escape(JSON.stringify(item, null, 2))}</pre></details></div></li>`;
      })
      .join('');
  const first =
    renderRows(list.slice(0, previewCount)) || `<li>${noResults('暂无符合条件的活动记录。')}</li>`;
  const rest = list.slice(previewCount);
  const drawer = rest.length
    ? `<div id="night-activity-extra" class="night-activity-extra ${expanded ? 'is-expanded' : ''}" data-activity-selected-extra="${expanded}" aria-hidden="${!expanded}" ${expanded ? '' : 'inert'}><div class="night-activity-extra-inner"><ol class="night-event-timeline" start="${previewCount + 1}">${renderRows(rest)}</ol></div></div><div class="night-activity-expand-controls"><button type="button" class="text-link" data-activity-toggle data-total="${list.length}" data-extra="${rest.length}" aria-expanded="${expanded}" aria-controls="night-activity-extra">${expanded ? '收起其余记录 ↑' : `展开全部${list.length}条记录（还有${rest.length}条） ↓`}</button><span>共 ${list.length} 条</span></div>`
    : '';
  return `<div class="night-business night-activity">${heading('活动记录', list.length, parts.filters)}${missingSelection(q.get('selected'), selected)}<ol class="night-event-timeline">${first}</ol>${drawer}</div>`;
}
