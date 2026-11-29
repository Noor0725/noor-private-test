import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {workflowIntroMarkup} from '../../public/js/demo-story.js';
import {renderPage} from '../../public/js/workflow-views.js';
import {migrateWorkspace} from '../../public/js/workspace-model.js';
import {validateWorkflow} from '../../public/js/workflow-model.js';
import {projectBackground} from '../../public/js/project-background-transform.js';

const seed=name=>JSON.parse(fs.readFileSync(new URL(`../../public/data/${name}.json`,import.meta.url),'utf8'));
const fixture=()=>validateWorkflow(migrateWorkspace(seed('workflow-v3'),seed('workspace-v1')));
const render=(d,query)=>renderPage(d,['workflows'],new URLSearchParams(query));

test('workflow cards keep one round entry per project and display three states',()=>{
 const data=fixture(),before=JSON.stringify(data),html=render(data,'project=ppt&step=draft-review');
 assert.equal((html.match(/data-workflow-step="rounds"/g)||[]).length,data.projects.length);
 assert.match(html,/智能体协作中/);
 assert.match(html,/待我审批/);
 assert.match(html,/已交付/);
 assert.doesNotMatch(html,/六阶段时间线|night-workflow-settings/);
 assert.match(html,/<template data-workflow-case><article[^>]+data-project="ppt"/);
 assert.equal(JSON.stringify(data),before);
});

test('project detail uses its list background and keeps legacy inputs and outputs accessible',()=>{
 const data=fixture(),project=data.projects.find(p=>p.id==='ppt');
 const html=renderPage(data,['projects',project.id],new URLSearchParams());
 assert.ok(html.includes(projectBackground(project,data).src));
 assert.match(html,/data-version="brief-v1"/);
 assert.match(html,/selected=course-input&version=course-input-v1/);
 assert.match(html,/往轮版本与文字交接/);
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
