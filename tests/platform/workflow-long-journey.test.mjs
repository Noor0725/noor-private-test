import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {workflowReadingGeometry,workflowCameraMetrics,workflowScrollPath,workflowScrollForX,workflowScrollForReadingX} from '../../public/js/reference-workflow-motion.js';
import {renderPage} from '../../public/js/workflow-views.js';
import {demoHeading} from '../../public/js/demo-story.js';
import {migrateWorkspace} from '../../public/js/workspace-model.js';
const seed=name=>JSON.parse(fs.readFileSync(new URL(`../../public/data/${name}.json`,import.meta.url),'utf8'));
test('six real stages span the reference distance at every desktop width',()=>{
 for(const screen of [1000,1280,1440,1728,1920,2560]){
  const viewport=screen-320,{distance,stopWidth}=workflowReadingGeometry(screen,viewport,6);
  assert.ok(Math.abs(stopWidth*6-viewport-screen*3.11)<1e-8);
  assert.ok(stopWidth<viewport,'each actual stage remains independently readable');
  for(const h of [150,300,600,900]){
   const m=workflowCameraMetrics(h,distance);
   assert.ok(m.exitStart-m.entrySpan>screen*2.45,'there is a long true horizontal interval, beyond both turns');
   for(const x of [0,1,stopWidth,distance/2,distance-1,distance])assert.ok(Math.abs(workflowScrollPath(workflowScrollForX(x,h,distance),h,distance).x-x)<1e-7);
   assert.equal(workflowScrollPath(m.releaseAt+500,h,distance).x,distance);
  }
 }
});
test('workflow is fully text-only and retains 36 real status links and version evidence',()=>{
 const d=migrateWorkspace(seed('workflow-v3'),seed('workspace-v1')),before=JSON.stringify(d);
 const html=renderPage(d,['workflows'],new URLSearchParams('project=ppt'));
 const main=html.split('<template data-workflow-drawer>')[0];
 assert.equal((main.match(/data-workflow-step=/g)||[]).length,d.projects.length*6);
 assert.equal((main.match(/class="reference-workflow-evidence"/g)||[]).length,d.projects.length*6);
 assert.equal((main.match(/class="reference-workflow-stage-description"/g)||[]).length,6);
 assert.doesNotMatch(main,/<img\b|<video\b|data-workflow-media-slot|reference-workflow-intro-media/);
 assert.doesNotMatch(demoHeading('workflows',4),/<img\b|<video\b|workflow-gallery-canvas/);
 assert.match(main,/课程需求单_输入示例/);assert.match(main,/精品课_内容策划稿/);
 assert.equal(JSON.stringify(d),before);
 for(const chapter of ['approvals','artifacts','library','activity','settings'])assert.match(demoHeading(chapter,1),/<video\b/);
 assert.match(demoHeading('projects',1),/<img\b/);assert.match(demoHeading('agents',6),/<img\b/);
});

test('keyboard reading of the last stage keeps its focused row vertically visible',()=>{
 for(const screen of [1280,1440,1920])for(const height of [800,1080,1200])for(const inset of [92,156,220,412]){
  const d=workflowReadingGeometry(screen,screen-320,6).distance;
  const camera=Math.min(height,(height-80-496)*Math.PI/1.44);
  const at=workflowScrollForReadingX(d,camera,d,inset),p=workflowScrollPath(at,camera,d);
  assert.ok(inset+p.y>=8-1e-7);
  assert.ok(d-p.x<(screen-320)/3,'the final stage remains mostly visible');
 }
});

test('large project directories have a bounded reading list without hiding records',()=>{
 const css=fs.readFileSync(new URL('../../public/css/reference-workflow-motion.css',import.meta.url),'utf8');
 assert.match(css,/reference-workflow-intro \.reference-workflow-project-list\{max-height:420px;overflow-y:auto/);
});
