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
