import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {workflowIntroMarkup} from '../../public/js/demo-story.js';
import {renderPage} from '../../public/js/workflow-views.js';
import {migrateWorkspace} from '../../public/js/workspace-model.js';
import {validateWorkflow} from '../../public/js/workflow-model.js';
import {projectBackground} from '../../public/js/project-background-transform.js';
import {workflowBackground} from '../../public/js/workflow-backgrounds.js';
import {startProjectRounds,workflowPhase} from '../../public/js/project-rounds.js';
import {sceneTone} from '../../public/js/round-scene.js';

const seed=name=>JSON.parse(fs.readFileSync(new URL(`../../public/data/${name}.json`,import.meta.url),'utf8'));
const fixture=()=>validateWorkflow(migrateWorkspace(seed('workflow-v3'),seed('workspace-v1')));
const render=(d,query)=>renderPage(d,['workflows'],new URLSearchParams(query));

test('workflow cards keep one round entry per project and mark the current progress step',()=>{
 const data=fixture();
 startProjectRounds(data,'ppt','准备本轮交付','2026-11-29T01:00:00.000Z');
 const before=JSON.stringify(data),html=render(data,'project=ppt&step=draft-review');
 const started=data.projects.filter(project=>workflowPhase(data,project)!=='unstarted');
 assert.match(html,/暂无轮次/);
 assert.match(html,/查看进度/);
 assert.match(html,/查看项目/);
 assert.equal((html.match(/class="workflow-card-phase"/g)||[]).length,data.projects.length);
 assert.equal((html.match(/class="workflow-step-track"/g)||[]).length,3*data.projects.length);
 assert.equal((html.match(/data-workflow-step="rounds"/g)||[]).length,data.projects.length);
 assert.match(html,/智能体协作中/);
 assert.match(html,/待我审批/);
 assert.match(html,/已交付/);
 assert.equal((html.match(/aria-current="step"/g)||[]).length,started.length);
 assert.doesNotMatch(html,/查看轮次|workflow-order-status|六阶段时间线|night-workflow-settings/);
 assert.match(html,/<template data-workflow-case><article[^>]+data-project="ppt"/);
 assert.equal(JSON.stringify(data),before);
});

test('project detail uses its list background and keeps legacy inputs and outputs accessible',()=>{
 const data=fixture(),project=data.projects.find(p=>p.id==='ppt');
 const html=renderPage(data,['projects',project.id],new URLSearchParams());
 assert.ok(html.includes(projectBackground(project,data).src));
 assert.match(html,/data-detail-return aria-label="返回项目列表"/);
 assert.match(html,/data-version="brief-v1"/);
 assert.match(html,/selected=course-input&version=course-input-v1/);
 assert.match(html,/往轮版本与文字交接/);
});

test('workflow details use the selected card artwork and contain that project’s related tasks',()=>{
 const data=fixture();
 data.isDemo=false;
 const index=data.projects.findIndex(p=>p.id==='ppt');
 const background=workflowBackground(data.projects[index],index).src;
 data.agentWork={jobs:[
  {id:'related',projectId:'ppt',agent:'CODEX',title:'本项目验收',status:'working',deliveries:[],reports:[]},
  {id:'unrelated',projectId:'another-project',agent:'CODEX',title:'另一项目验收',status:'working',deliveries:[],reports:[]},
 ]};
 const html=render(data,'project=ppt');
 assert.ok(html.includes(`data-workflow-bg-src="${background}"`));
 const detail=html.split('<template data-workflow-case>')[1];
 assert.ok(detail.includes(`class="round-scene" aria-hidden="true"><img src="${background}"`));
 assert.match(detail,/class="round-panel round-related".*本项目验收/);
 assert.doesNotMatch(html,/另一项目验收/);
});

test('scene tones distinguish warm and cool photos without using black margins or white glare',()=>{
 const extremes=[0,0,0,255,255,255,255,255,70,70,70,0];
 assert.equal(sceneTone(new Uint8ClampedArray([...extremes,192,102,59,255])),'192 102 59');
 assert.equal(sceneTone(new Uint8ClampedArray([...extremes,61,102,167,255])),'61 102 167');
 assert.equal(sceneTone(new Uint8ClampedArray(extremes)),'');
});

test('a missing project renders its recovery state without opening another project',()=>{
 const html=render(fixture(),'project=missing&step=inputs');
 assert.match(html,/未找到指定项目/);
 assert.doesNotMatch(html,/<template data-workflow-case>/);
});

test('workflow opening retains the shared hero and photo background',()=>{
 const html=workflowIntroMarkup(fixture().projects);
 assert.match(html,/WORKFLOW PIPELINE/);
 assert.match(html,/workflow-intro-background/);
 assert.equal((html.match(/<h2/g)||[]).length,1);
});
