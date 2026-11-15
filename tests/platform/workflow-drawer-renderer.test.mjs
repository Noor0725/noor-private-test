import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {workflowIntroMarkup} from '../../public/js/demo-story.js';
import {renderPage} from '../../public/js/workflow-views.js';
import {migrateWorkspace,recordHandoff,runForProject,STEPS,TEMPLATES} from '../../public/js/workspace-model.js';
import {decide,validateWorkflow} from '../../public/js/workflow-model.js';
import {detailPresentation} from '../../public/js/detail-navigation.js';

const readSeed=name=>JSON.parse(fs.readFileSync(new URL(`../../public/data/${name}.json`,import.meta.url),'utf8'));
const fixture=()=>validateWorkflow(migrateWorkspace(readSeed('workflow-v3'),readSeed('workspace-v1')));
const decode=value=>value.replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>');
const attrs=tag=>Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map(([,key,value])=>[key,decode(value)]));
const links=html=>[...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map(([,tag,body])=>({...attrs(tag),body}));
const route=link=>{
 const [path,query='']=link.href.slice(2).split('?');
 return {path,q:new URLSearchParams(query)};
};
const routesTo=(html,path)=>links(html).map(route).filter(link=>link.path===path);
function render(d,query='project=ppt'){
 const html=renderPage(d,['workflows'],new URLSearchParams(query));
 const templates=[...html.matchAll(/<template data-workflow-drawer>([\s\S]*?)<\/template>/g)];
 assert.equal(templates.length,1,'one inert payload is available for the node drawer');
 return {html,main:html.replace(templates[0][0],'').replace(/<template data-workflow-case>[\s\S]*?<\/template>/g,''),drawer:templates[0][1]};
}
const form=(html,attribute)=>{
 const match=html.match(new RegExp(`<form\\b[^>]*${attribute}[^>]*>([\\s\\S]*?)<\\/form>`));
 assert.ok(match,`missing form ${attribute}`);return match[1];
};
const hiddenFields=html=>Object.fromEntries([...html.matchAll(/<input\b[^>]*>/g)].map(([tag])=>attrs(tag)).filter(input=>input.type==='hidden').map(input=>[input.name,input.value]));

test('real workflow renders six canonical dialog links per project and no visible support forms',()=>{
 const d=fixture(),before=JSON.stringify(d),{main,drawer}=render(d,'project=ppt&step=draft-review');
 const allNodes=links(main).filter(link=>link['data-workflow-step']);
 assert.equal(allNodes.length,d.projects.length*6);
 const nodes=allNodes.filter(link=>link['data-workflow-project-id']==='ppt');
 assert.equal(nodes.length,6);
 assert.deepEqual(nodes.map(link=>link['data-workflow-step']),STEPS.map(step=>step.id));
 for(const link of nodes){
  const {path,q}=route(link);
  assert.equal(path,'workflows');assert.equal(q.get('project'),'ppt');assert.equal(q.get('step'),link['data-workflow-step']);
  assert.equal(link['aria-haspopup'],'dialog');assert.equal(link['aria-controls'],'workflow-case-dialog');
  assert.equal(link['aria-expanded'],String(link['data-workflow-step']==='draft-review'));
  assert.ok(link.id,'the opener remains addressable after a rerender');
 }
 assert.equal(nodes.filter(link=>link['aria-expanded']==='true').length,1);
 assert.match(drawer,new RegExp(`data-workflow-opener="${nodes.find(link=>link['data-workflow-step']==='draft-review').id}"`));
 assert.match(drawer,/data-workflow-title="节点详情 · 初稿验收"/);
 assert.doesNotMatch(main,/night-node-heading|night-workflow-settings|night-handoff-history|<form\b|data-action="handoff"/);
 for(const pattern of [/night-workflow-settings/,/id="template-form"/,/night-handoff-history/])assert.match(drawer,pattern);
 assert.equal(JSON.stringify(d),before,'rendering does not change saved state');
});

test('vertical cards preserve the real current node, all six links and progress',()=>{
 const d=fixture(),before=JSON.stringify(d),{main}=render(d,'project=noor');
 const cards=[...main.matchAll(/<article\b([^>]*data-workflow-card[^>]*)>([\s\S]*?)<\/article>/g)].map(([,tag,body])=>({...attrs(tag),body}));
 assert.equal(cards.length,d.projects.length);
 for(const card of cards){
  const run=runForProject(d,card['data-workflow-card']);
  const nodes=links(card.body).filter(l=>l['data-workflow-step']);assert.equal(nodes.length,6);
  assert.deepEqual(nodes.map(n=>n['data-workflow-step']),STEPS.map(s=>s.id));
  for(const step of run.steps){assert.ok(card.body.includes(step.name));assert.ok(card.body.includes(step.state));}
  assert.match(card.body,/class="workflow-card-number"/);
  assert.match(card.body,/class="workflow-progress-track"/);
  assert.doesNotMatch(card.body,/data-workflow-toggle=|workflow-fold/);
  assert.ok(card.body.includes(run.current.name));
  assert.doesNotMatch(card.body,/overflow-y|max-height/);
 }
 assert.doesNotMatch(main,/data-workflow-jump/);
 assert.equal(JSON.stringify(d),before);
});

test('template links and project selector retain the selected node throughout navigation',()=>{
 const d=fixture(),{drawer}=render(d,'project=ppt&step=draft-review&view=templates&template=document');
 const templateLinks=routesTo(drawer,'workflows').filter(link=>link.q.get('view')==='templates');
 assert.deepEqual(templateLinks.map(link=>link.q.get('template')),TEMPLATES.map(template=>template.id));
 for(const link of templateLinks){
  assert.equal(link.q.get('project'),'ppt');assert.equal(link.q.get('step'),'draft-review');
  const next=render(d,link.q).drawer;
  assert.match(next,/night-workflow-settings night-disclosure" open/);
  assert.match(next,/night-template-settings" open/);
  assert.equal(hiddenFields(form(next,'id="template-form"')).template,link.q.get('template'));
  assert.match(next,/data-workflow-title="节点详情 · 初稿验收"/);
 }
 const selector=form(drawer,'data-filter="workflows"'),fields=hiddenFields(selector);
 assert.deepEqual(fields,{view:'templates',step:'draft-review'});
 assert.match(selector,/<select name="project">/);
 for(const project of d.projects)assert.ok(selector.includes(`value="${project.id}"`));
 assert.match(selector,/<option value="ppt" selected/);
 const switched=render(d,new URLSearchParams({...fields,project:'noor'}));
 assert.match(switched.main,/<h3><a class="workflow-order-link"[^>]+>NOOR 控制中心<\/a><\/h3>/);
 assert.match(switched.drawer,/data-workflow-title="节点详情 · 初稿验收"/);
 assert.match(switched.drawer,/data-workflow-opener="workflow-node-noor-draft-review"/);
 assert.equal(routesTo(switched.drawer,'approvals')[0].q.get('selected'),'draft');
});

test('inputs and output nodes preserve the exact referenced versions instead of newer sources',()=>{
 const d=fixture(),{drawer}=render(d,'project=ppt&step=inputs');
 const refs=routesTo(drawer,'library').filter(link=>link.q.has('selected'));
 assert.deepEqual(refs.map(({q})=>({materialId:q.get('selected'),versionId:q.get('version')})),[
  {materialId:'course-input',versionId:'course-input-v1'},
  {materialId:'shared-guide',versionId:'shared-guide-v1'}
 ]);
 assert.equal(d.workspace.materials.find(material=>material.id==='course-input').currentVersionId,'course-input-v2');
 assert.match(drawer,/有更新版本/);
 for(const [step,fileId,versionId] of [['content','brief','brief-v1'],['draft','lesson','lesson-v1']]){
  const output=routesTo(render(d,`project=ppt&step=${step}`).drawer,'artifacts');
  assert.deepEqual(output.map(({q})=>[q.get('selected'),q.get('version')]),[[fileId,versionId]]);
 }
});

test('review nodes link to their actual approval IDs and reflect the saved decision status',()=>{
 const d=fixture();
 for(const [step,approvalId] of [['content-review','content'],['draft-review','structure']]){
  const approval=routesTo(render(d,`project=ppt&step=${step}`).drawer,'approvals');
  assert.equal(approval.length,1);assert.equal(approval[0].q.get('project'),'ppt');
  assert.equal(approval[0].q.get('selected'),approvalId);assert.equal(approval[0].q.get('status'),'pending');
 }
 decide(d,'content','confirmed','测试确认','2026-11-04T12:00:00Z','drawer-review-event');
 const done=routesTo(render(d,'project=ppt&step=content-review').drawer,'approvals');
 assert.equal(done[0].q.get('selected'),'content');assert.equal(done[0].q.get('status'),'done');
});

test('handoff action and recorded version snapshots remain reachable inside the drawer',()=>{
 const d=fixture();
 assert.match(render(d,'project=ppt&step=handoff').drawer,/data-action="handoff" data-project="ppt" disabled/);
 for(const approvalId of ['content','structure'])decide(d,approvalId,'confirmed','测试确认','2026-11-04T12:00:00Z',`drawer-${approvalId}-event`);
 assert.equal(runForProject(d,'ppt').canHandoff,true);
 const ready=render(d,'project=ppt&step=handoff').drawer;
 const button=ready.match(/<button\b[^>]*data-action="handoff"[^>]*>/)?.[0];
 assert.ok(button);assert.doesNotMatch(button,/\bdisabled\b/);
 recordHandoff(d,'ppt','本人','仅测试版本快照','2026-11-04T12:05:00Z','drawer-handoff');
 const {drawer,main}=render(d,'project=ppt&step=handoff');
 const receipt=d.workspace.handoffs.find(item=>item.id==='drawer-handoff');
 assert.match(drawer,/night-handoff-history" open/);
 assert.match(drawer,/本人 · 当前版本快照/);assert.match(drawer,/仅测试版本快照/);assert.match(drawer,/本人记录 · 未发送/);
 assert.match(drawer,/data-action="handoff" data-project="ppt" disabled/);
 assert.deepEqual(routesTo(drawer,'artifacts').map(({q})=>({fileId:q.get('selected'),versionId:q.get('version')})),receipt.outputs);
 assert.deepEqual(routesTo(drawer,'library').map(({q})=>({materialId:q.get('selected'),versionId:q.get('version')})),receipt.inputs);
 assert.equal(routesTo(drawer,'activity')[0].q.get('project'),'ppt');
 assert.doesNotMatch(main,/仅测试版本快照|id="template-form"|night-handoff-history/);
 assert.match(render(d,'project=ppt&step=inputs').drawer,/仅测试版本快照/,'history is available from other node drawers too');
});

test('invalid project or node gives a notice without silently displaying another selection',()=>{
 const d=fixture(),missingProject=render(d,'project=missing&step=inputs');
 assert.match(missingProject.drawer,/<p class="notice" role="status">未找到指定项目/);
 assert.doesNotMatch(missingProject.html,/data-workflow-step=|night-node-heading|id="template-form"|精品课 PPT/);
 assert.equal(routesTo(missingProject.drawer,'projects').length,1);
 const missingStep=render(d,'project=ppt&step=missing');
 assert.match(missingStep.drawer,/data-workflow-title="未找到节点"/);
 assert.match(missingStep.drawer,/<p class="notice" role="status">未找到指定节点/);
 assert.doesNotMatch(missingStep.drawer,/night-node-heading|input-reference-list|data-action="handoff"/);
 assert.equal(routesTo(missingStep.drawer,'approvals').length,0);
 assert.equal(links(missingStep.main).filter(link=>link['aria-expanded']==='true').length,0);
 assert.equal(links(missingStep.main).filter(link=>link['data-workflow-step']).length,d.projects.length*6,'all project rows remain available to recover');
});

test('parallel workflow rows grow with real project data without a fixed row limit',()=>{
 for(const count of [1,6,17]){const d=fixture();d.projects=Array.from({length:count},(_,i)=>({...d.projects[i%d.projects.length],id:'parallel-'+i,name:'并行项目 '+i}));const before=JSON.stringify(d),{main}=render(d,'project=parallel-0');
  const cells=links(main).filter(link=>link['data-workflow-step']);assert.equal(cells.length,count*STEPS.length);
  for(const project of d.projects){const row=cells.filter(link=>link['data-workflow-project-id']===project.id);assert.deepEqual(row.map(link=>link['data-workflow-step']),STEPS.map(s=>s.id));for(const link of row)assert.equal(route(link).q.get('project'),project.id);}
  assert.equal(new Set(cells.map(c=>c.id)).size,cells.length);assert.doesNotMatch(main,/从输入，到人工交接|night-current-state|data-workflow-browse|data-workflow-reading-position/);assert.equal(JSON.stringify(d),before);
 }
});

test('workflow opening uses the shared hero type and full-width photo background',()=>{
 const html=workflowIntroMarkup(fixture().projects);
 assert.doesNotMatch(html,/世界在此重启/);assert.match(html,/WORKFLOW PIPELINE/);assert.match(html,/workflow-intro-background/);assert.match(html,/<h2 id="stream-title-workflows"/);
 assert.equal((html.match(/<h2/g)||[]).length,1);
});
test('each project keeps its accessible current-node link and actual ordinal',()=>{
 const d=fixture(),{main}=render(d);
 assert.equal((main.match(/class="workflow-current-link"/g)||[]).length,d.projects.length);
 assert.equal((main.match(/class="workflow-card-number"/g)||[]).length,d.projects.length);
 assert.doesNotMatch(main,/data-workflow-toggle=|data-workflow-pin/);
});
