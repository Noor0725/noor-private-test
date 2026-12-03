import {archiveEntries,libraryCategory} from './source-archive.js';
// Build once per immutable workspace value. Does not alter persisted business records.
const cache=new WeakMap();
export function libraryIndex(d){
 if(cache.has(d))return cache.get(d);
 const materials=new Map(),versions=new Map(),references=new Map(),projectMaterials=new Map(),projectNames=new Map(),search=new Map();
 for(const p of d.projects)projectNames.set(p.id,p.name);
 for(const m of d.workspace.materials){materials.set(m.id,m);versions.set(m.id,new Map(m.versions.map(v=>[v.id,v])));search.set(m.id,`${m.name} ${m.source} ${m.versions.map(v=>v.summary).join(' ')}`.toLowerCase());}
 for(const r of d.workspace.references){if(!references.has(r.materialId))references.set(r.materialId,[]);references.get(r.materialId).push(r);if(!projectMaterials.has(r.projectId))projectMaterials.set(r.projectId,new Set());projectMaterials.get(r.projectId).add(r.materialId);}
 const result={entries:archiveEntries(d),materials,versions,references,projectMaterials,projectNames,search};cache.set(d,result);return result;
}
export function libraryPage(d,q){
 const index=libraryIndex(d),type=q.get('type')||'',project=q.get('project')||'',keyword=(q.get('q')||'').trim().toLowerCase();
 const shelf=q.get('shelf'),category=libraryCategory(q.get('category'));
 const entries=index.entries.filter(entry=>{
  const {material:m}=entry;
  return (!shelf||entry.shelf===shelf) && (!category||entry.categories.includes(category)) &&
   (!type||(type==='documents'?['pdf','restricted'].includes(m.type):m.type===type)) &&
   (!project||entry.projects.has(project)) &&
   (!keyword||[index.search.get(m.id),entry.title,m.name,entry.meta].join(' ').toLowerCase().includes(keyword));
 });
 const filtered=entries.map(entry=>entry.material);
 const pages=Math.max(1,Math.ceil(filtered.length/50)),raw=q.get('page'),explicit=/^[1-9][0-9]{0,6}$/.test(raw||'');
 let page=explicit?Math.min(pages,Number(raw)):1;
 const selectedIndex=filtered.findIndex(m=>m.id===q.get('selected'));
 if(!explicit&&selectedIndex>=0)page=Math.floor(selectedIndex/50)+1;
 const items=filtered.slice((page-1)*50,page*50),selected=items.find(m=>m.id===q.get('selected'))||items[0];
 return {index,entries,items,selected,total:filtered.length,page,pages,filtered};
}
