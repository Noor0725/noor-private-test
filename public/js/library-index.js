import { standardEntries } from './order-templates.js';
import { archiveEntries, libraryCategory } from './source-archive.js';
// Build once per immutable workspace value. Does not alter persisted business records.
const cache = new WeakMap();
const PAGE_SIZE = 50;
export function libraryIndex(d) {
  if (cache.has(d)) return cache.get(d);
  const materials = new Map(),
    versions = new Map(),
    references = new Map(),
    projectNames = new Map(),
    search = new Map();
  for (const p of d.projects) projectNames.set(p.id, p.name);
  for (const m of d.workspace.materials) {
    materials.set(m.id, m);
    versions.set(m.id, new Map(m.versions.map((v) => [v.id, v])));
    search.set(m.id, `${m.name} ${m.source} ${m.versions.map((v) => v.summary).join(' ')}`.toLowerCase());
  }
  for (const r of d.workspace.references) {
    if (!references.has(r.materialId)) references.set(r.materialId, []);
    references.get(r.materialId).push(r);
  }
  const standards = standardEntries(d);
  for(const row of standards) search.set(row.material.id,('模板 母版 '+row.format+' '+row.version.content).toLowerCase());
  const result = { entries: archiveEntries(d), standards, materials, versions, references, projectNames, search };
  cache.set(d, result);
  return result;
}
export function libraryPage(d, q) {
  const index = libraryIndex(d),
    type = q.get('type') || '',
    project = q.get('project') || '',
    keyword = (q.get('q') || '').trim().toLowerCase();
  const shelf = q.get('shelf'),
    category = libraryCategory(q.get('category'));
  const includeStandards = shelf==='templates'||!type&&(q.get('view')==='files'||keyword)||q.get('selected')?.startsWith('standard-');
  const pool = includeStandards ? [...index.entries,...index.standards] : index.entries;
  const entries = pool.filter((entry) => {
    const { material: m } = entry;
    return (
      (!shelf || entry.shelf === shelf) &&
      (!category || entry.categories.includes(category)) &&
      (!type || (type === 'documents' ? ['pdf', 'restricted'].includes(m.type) : m.type === type)) &&
      (!project || entry.projects.has(project)) &&
      (!keyword ||
        [index.search.get(m.id), entry.title, m.name, entry.meta].join(' ').toLowerCase().includes(keyword))
    );
  });
  const filtered = entries.map((entry) => entry.material);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE)),
    raw = q.get('page'),
    explicit = /^[1-9][0-9]{0,6}$/.test(raw || '');
  let page = explicit ? Math.min(pages, Number(raw)) : 1;
  const requested = q.get('selected');
  const selectedIndex = requested ? filtered.findIndex((m) => m.id === requested) : -1;
  if (!explicit && selectedIndex >= 0) page = Math.floor(selectedIndex / PAGE_SIZE) + 1;
  const items = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    matched = items.find((m) => m.id === requested),
    selected = matched || items[0];
  // The static split view selects the first row, the reader needs an exact match.
  return { index, entries, items, selected, matched, total: filtered.length, page, pages, filtered };
}
