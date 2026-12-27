import {resourceEntries,resourceShelves,libraryResource} from './library-resources.js';
import {businessCategories} from './business-categories.js';
import {matchesTopic,searchPhrase,templateAliases,vocabulary} from './library-terms.js';
import { standardEntries } from './order-templates.js';
import { archiveEntries, libraryCategory } from './source-archive.js';
// Build once per immutable workspace value. Does not alter persisted business records.
const cache = new WeakMap();
const PAGE_SIZE = 50;
const normalized = text => String(text).normalize('NFKC').toLowerCase().replace(/\s+/gu,' ');
// Headings pair Chinese with names such as PPT or WPS. Only join words in a
// catalogue heading or a declared search phrase, never across archived text.
function topicMatch({title,tags},phrase,words){
  if(title===phrase)return 4;
  if(title.includes(phrase)||tags.includes(phrase))return 3;
  if(words.every(word=>title.includes(word)))return 2;
  return Number(words.every(word=>title.includes(word)||tags.includes(word)));
}
export const shelfValue = q => q.get('shelf')==='all'?'':q.get('shelf')||'';
export function libraryIndex(d) {
  if (cache.has(d)) return cache.get(d);
  const materials = new Map(),
    versions = new Map(),
    references = new Map(),
    projectNames = new Map(),
    search = new Map(), topics = new Map();
  for (const p of d.projects) projectNames.set(p.id, p.name);
  for (const m of d.workspace.materials) {
    materials.set(m.id, m);
    topics.set(m.id,{title:normalized(m.name),tags:[],aliases:vocabulary('',m.name,[])});
    versions.set(m.id, new Map(m.versions.map((v) => [v.id, v])));
    search.set(m.id, normalized([m.name,m.source,...m.versions.map(v=>v.summary),
      m.type==='text'?versions.get(m.id).get(m.currentVersionId)?.content:''].join(' ')));
  }
  for (const r of d.workspace.references) {
    if (!references.has(r.materialId)) references.set(r.materialId, []);
    references.get(r.materialId).push(r);
  }
  const standards = standardEntries(d);
  const resources=resourceEntries(materials);
  for(const {material,version,format,categories} of [...standards,...resources]){
    const {id,resource}=material;
    const labels=categories.length===businessCategories.length?[]:
      businessCategories.filter(([key])=>categories.includes(key)).map(([,label])=>label);
    const title=normalized(material.name).replaceAll(' ','');
    const tags=normalized(resource?.keywords||'模板 母版').split(' ');
    if(!resource)tags.push(...labels.flatMap(label=>['模板','母版'].map(kind=>normalized(label+kind))));
    if(resource?.shelf==='prompt')tags.push(...labels.map(label=>normalized(label+'提示词')));
    const aliases=vocabulary(id,material.name,tags);
    topics.set(id,{title,tags,aliases});
    search.set(id,normalized([title,...tags,format,...labels,version.content].join(' ')));
    versions.set(id,new Map([[version.id,version]]));
  }
  const entries = archiveEntries(d);
  const finalText = new Map(entries.filter(row=>row.destination).map(({material,version})=>[
    version, normalized([material.name,material.source,version.label,version.summary,material.type==='text'?version.content:''].join(' '))
  ]));
  const result = { entries, standards, resources, materials, versions, references, projectNames, search, topics, finalText };
  cache.set(d, result);
  return result;
}
export function libraryPage(d, q) {
  const index = libraryIndex(d),
    type = q.get('type') || '',
    project = q.get('project') || '',
    keywords = normalized(q.get('q')||'').trim().split(' ').filter(Boolean);
  const search=searchPhrase(q.get('q')||'');
  const shelf = shelfValue(q), category = libraryCategory(q.get('category'));
  const includeAll=!type&&(q.get('view')==='files'||q.get('shelf')==='all'||keywords.length);
  const pool = [];
  if(includeAll||shelf==='templates'||q.get('selected')?.startsWith('standard-'))pool.push(...index.standards);
  if(includeAll||resourceShelves.some(item=>item.id===shelf)||libraryResource(q.get('selected'))){
    // Let a selected discipline lead with its own guides. Keep the cached
    // catalogue, project files and archived versions in their original order.
    const priority=entry=>Number(entry.categories.length<businessCategories.length);
    const resources=category?[...index.resources].sort((a,b)=>priority(b)-priority(a)):index.resources;
    pool.push(...resources);
  }
  if(keywords.length){
    const phrase=keywords.join('');
    const scores=new Map(pool.map(row=>{
      const id=row.material.id,topic=index.topics.get(id);
      const exact=templateAliases(id).includes(search.focus);
      return [row,exact?6:topicMatch(topic,phrase,keywords)];
    }));
    pool.sort((a,b)=>scores.get(b)-scores.get(a));
  }
  const entries = [...index.entries,...pool].filter((entry) => {
    const { material: m } = entry;
    const declared=index.topics.get(m.id)?.aliases;
    const topic=declared&&(!entry.destination||entry.version.id===m.currentVersionId)&&matchesTopic(search,declared);
    return (
      (!shelf || entry.shelf === shelf) &&
      (!category || entry.categories.includes(category)) &&
      (!type || (type === 'documents' ? ['pdf', 'restricted'].includes(m.type) : m.type === type)) &&
      (!project || entry.projects.has(project)) &&
      (!keywords.length || topic || keywords.every(word=>
        (entry.destination?index.finalText.get(entry.version):index.search.get(m.id))?.includes(word)||normalized([entry.title,m.name,entry.meta,entry.format].join(' ')).includes(word)))
    );
  });
  const filtered = entries.map((entry) => entry.material);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE)),
    raw = q.get('page'),
    explicit = /^[1-9][0-9]{0,6}$/.test(raw || '');
  let page = explicit ? Math.min(pages, Number(raw)) : 1;
  const requested = q.get('selected');
  const version = q.get('version');
  let selectedIndex = requested && version ? entries.findIndex(row=>row.material.id===requested&&row.version.id===version) : -1;
  if (requested && selectedIndex<0) selectedIndex=filtered.findIndex(m=>m.id===requested);
  if (selectedIndex >= 0) page = Math.floor(selectedIndex / PAGE_SIZE) + 1;
  const pageEntries = entries.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const items = pageEntries.map(row=>row.material);
  const matched = entries[selectedIndex]?.material;
  // A handoff may point at an older version of the same file.
  const selectedEntry = entries[selectedIndex] || pageEntries[0];
  const selected=selectedEntry?.material;
  return { index, entries, pageEntries, items, selectedEntry, selected, matched, total: filtered.length, page, pages, filtered };
}
