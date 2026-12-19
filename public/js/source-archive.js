import {roundName, roundResults} from './project-rounds.js';
import {businessCategories, projectCategory} from './business-categories.js';
import {paperDraft,paperFinalReduction} from './paper-reduction.js';

export const shelves = [
  {id:'incoming', name:'来件原档', label:'01 / INCOMING BRIEFS', unit:'份', description:'客户需求、课程要求与原始文件'},
  {id:'templates', name:'标准母版', label:'02 / BASE TEMPLATES', unit:'套', description:'接单模板、制作要求与验收清单'},
  {id:'final', name:'定稿归档', label:'03 / FINAL ARCHIVE', unit:'项', description:'确认交付的终版与固定交付规程'}
];
export const archiveCategories = [['', '全部'], ...businessCategories];
export const libraryCategory = value => value === 'business' ? 'cad' :
  (businessCategories.some(([id]) => id === value) ? value : '');
const materialCategories = [
  ['course', /精品课|说课/u],
  ['speech', /演讲稿|演说稿|发言稿/u],
  ['coursework', /课程作业|课程报告|课程设计|\bguidelines?\b/iu],
  ['paper', /论文|\blatex\b|\.tex\b/iu],
  ['cad', /\bcad\b|图框|工程图|装配图|\.(?:dxf|dwg|dwt|step|stp)\b/iu],
  ['video', /剪辑|视频|成片|\.(?:mp4|mov|webm)\b/iu],
  ['slides', /\bpptx?\b|演示文稿|演示母版|路演/iu],
];

export function archiveEntries(d) {
  const projects = new Map(d.projects.map(p=>[p.id,p]));
  const entries = new Map(d.workspace.materials.map(m=>[m.id,{
    material:m, version:m.versions.find(v=>v.id===m.currentVersionId), projects:new Set(), claimed:false,
    shelf:m.archiveShelf || (/母版|模板|图框/.test(m.name)?'templates':/交付规程/.test(m.name)?'final':'incoming')
  }]));
  function bind(id,projectId,claimed=false) {
    const entry=entries.get(id);
    if(entry && projects.has(projectId))entry.projects.add(projectId);
    if(entry && claimed)entry.claimed=true;
  }
  for(const ref of d.workspace.references)bind(ref.materialId,ref.projectId);
  const submitted=new Map();
  for(const job of d.agentWork?.jobs||[]){
    for(const input of job.inputs)bind(input.materialId,job.projectId,true);
    for(const row of job.deliveries){
      submitted.set(row.fileId+'/'+row.versionId,row);
      bind(row.materialId,job.projectId);
      const entry=entries.get(row.materialId);
      if(entry && !entry.material.archiveShelf)entry.shelf='';
    }
  }
  const finals=new Map(), finalizedMaterials=new Set();
  function addFinal(projectId,fileId,versionId,round){
    const file=d.files.find(f=>f.id===fileId);
    const output=file?.versions.find(v=>v.id===versionId);
    if(!output)return;
    const row=submitted.get(fileId+'/'+versionId);
    const source=entries.get(row?.materialId);
    const version=source?.material.versions.find(v=>v.id===row.materialVersionId)||output;
    const material=source?.material || file;
    const key=material.id+'/'+version.id;
    if(source?.version===version)finalizedMaterials.add(material.id);
    finals.set(key,{material,version,projects:new Set([projectId]),shelf:'final',round,
      destination:source?'library':'artifacts',claimed:true});
  }
  for(const h of d.workspace.handoffs||[])for(const row of h.outputs)addFinal(h.projectId,row.fileId,row.versionId);
  for(const record of d.projectRounds||[]){
    for(const round of record.rounds)for(const task of round.assignments){
      const preview=entries.get(task.preview?.materialId);
      if(preview&&!preview.material.archiveShelf)preview.shelf='';
    }
    if(!record.finalRound)continue;
    if(record.finalFileId){
      const reduction=paperFinalReduction(d,record),draft=paperDraft(d,reduction);
      if(draft){
        const {source,sourceVersion}=draft;
        bind(source.id,record.projectId);
        if(reduction.status==='delivered'){
          finalizedMaterials.add(source.id);
          finals.set(source.id+'/'+sourceVersion.id,{material:source,version:sourceVersion,projects:new Set([record.projectId]),
            shelf:'final',round:record.finalRound,destination:'library',claimed:true});
        }else entries.get(source.id).shelf='';
      }
      continue;
    }
    for(const row of roundResults(d,record.rounds[record.finalRound-1])){
      if(row.delivery)addFinal(record.projectId,row.delivery.fileId,row.delivery.versionId,record.finalRound);
    }
  }
  return [...finals.values(),...[...entries.values()].filter(entry=>!finalizedMaterials.has(entry.material.id))].map(entry=>{
    const {material,version}=entry;
    const title=version?.attachment?.name||material.name;
    const labels=new Set([...entry.projects].map(id=>projectCategory(projects.get(id)?.category)));
    const categories=businessCategories.filter(([,label])=>labels.has(label)).map(([id])=>id);
    if(material.archiveCategory){
      if(!categories.includes(material.archiveCategory))categories.push(material.archiveCategory);
    }else if(!entry.projects.size){
      const match=materialCategories.find(([,pattern])=>pattern.test(title+' '+material.name));
      if(match)categories.push(match[0]);
    }
    const ext=title.match(/\.([a-z\d]{1,8})$/i)?.[1];
    const format=/规程/.test(title)?'规程':ext?.toLowerCase()==='tex'?'LaTeX':ext?.toUpperCase()||({text:'TXT',pdf:'PDF',image:'IMG',restricted:'FILE'}[material.type]);
    const meta=entry.round?roundName(entry.round)+' 定稿':entry.shelf==='final'&&entry.destination?'交付定稿':
      [material.source,version?.label].filter(Boolean).join(' · ');
    return {...entry,categories,format,meta,title};
  });
}
