import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {renderWorkflowCase} from '../../public/js/workflow-case-content.js';
import {migrateWorkspace,runForProject,STEPS} from '../../public/js/workspace-model.js';
const seed=name=>JSON.parse(fs.readFileSync(new URL('../../public/data/'+name+'.json',import.meta.url),'utf8'));
const fixture=()=>migrateWorkspace(seed('workflow-v3'),seed('workspace-v1'));
test('expanded project uses actual owners, six node states, and exact output and input versions without mutation',()=>{
 const d=fixture(),before=JSON.stringify(d);
 for(const p of d.projects){const run=runForProject(d,p.id);for(const step of STEPS){
  const html=renderWorkflowCase(d,p.id,step.id);assert.ok(html.includes(p.owner));assert.ok(html.includes(step.description));
  for(const s of run.steps){assert.ok(html.includes(`data-case-node="${s.id}"`));assert.ok(html.includes(s.state));}
  for(const o of run.outputs){assert.ok(html.includes(`data-download="${o.fileId}" data-version="${o.versionId}" data-scope="output"`));}
  for(const r of run.references){assert.ok(html.includes(`data-download="${r.materialId}" data-version="${r.versionId}" data-scope="library"`));}
 }}assert.equal(JSON.stringify(d),before);
});
test('the selected stage and next project follow real order; missing project has no invented content',()=>{
 const d=fixture();assert.equal(renderWorkflowCase(d,'missing','inputs'),'');
 for(let i=0;i<d.projects.length;i++){
  const html=renderWorkflowCase(d,d.projects[i].id,'draft-review');assert.ok(html.includes('data-step="draft-review"'));
  assert.ok(html.includes(`data-next-project="${d.projects[(i+1)%d.projects.length].id}"`));
 }
});
test('the last dynamic stage offers a handoff only for the approved inputs and output versions',async()=>{
 const {emptyPersonalWorkspace,createPersonalProject,registerTextArtifact,submitVersion}=await import('../../public/js/personal-workspace.js');
 const {createSource,linkMaterial,recordHandoff}=await import('../../public/js/workspace-model.js');
 const {decide}=await import('../../public/js/workflow-model.js');
 const d=emptyPersonalWorkspace(),pid='case-project',now='2026-11-29T01:00:00.000Z';
 createPersonalProject(d,{name:'技术验收',category:'软件开发'},now,pid);
 const source=createSource(d,{name:'输入',content:'范围',source:'项目记录'},'case-input');
 linkMaterial(d,{projectId:pid,materialId:source.id,versionId:source.currentVersionId},now,'case-ref');
 const output=registerTextArtifact(d,{projectId:pid,name:'输出',content:'结果',summary:'初版'},now,'case-output');
 assert.doesNotMatch(renderWorkflowCase(d,pid,'inputs'),/data-action="handoff"/);
 assert.match(renderWorkflowCase(d,pid,'handoff'),/data-action="handoff" data-project="case-project" disabled/);
 for(const [i,kind] of ['内容审核','初稿定版'].entries()){
  const review=submitVersion(d,{fileId:output.id,versionId:output.currentVersionId,kind,question:'核对版本'},now,'r'+i);
  decide(d,review.id,'confirmed','符合要求',now,'decision'+i);
 }
 assert.match(renderWorkflowCase(d,pid,'handoff'),/data-action="handoff" data-project="case-project">/);
 recordHandoff(d,pid,'CODEX','技术归档',now,'case-receipt');
 const html=renderWorkflowCase(d,pid,'handoff');
 assert.doesNotMatch(html,/data-action="handoff"/);
 assert.match(html,/data-workflow-receipt="case-receipt"><h4>CODEX<\/h4>/);
});
