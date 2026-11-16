import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {WORKFLOW_BG_POOL,WORKFLOW_HEADER_BG,workflowBackground,focalStyle} from '../../public/js/workflow-backgrounds.js';
test('ten original-photo slots repeat in project list order and keep the entrance separate',()=>{
 assert.equal(WORKFLOW_BG_POOL.length,10);
 assert.equal(new Set(WORKFLOW_BG_POOL.map(b=>b.src)).size,10);
 const assigned=Array.from({length:23},(_,i)=>workflowBackground({},i));
 assert.deepEqual(assigned.slice(0,10),WORKFLOW_BG_POOL);
 assert.equal(assigned[10],assigned[0]);assert.equal(assigned[22],assigned[2]);
 assert.notEqual(WORKFLOW_HEADER_BG.src,assigned[0].src);
 for(const b of WORKFLOW_BG_POOL)assert.ok(fs.existsSync(new URL('../../public'+b.src,import.meta.url)));
});
test('project custom backgrounds take priority and reject executable URLs',()=>{
 assert.equal(workflowBackground({customBg:'https://images.example.test/photo.jpg'},12).src,'https://images.example.test/photo.jpg');
 const custom=workflowBackground({customBg:{src:'/assets/custom.webp',focalPoint:{x:31,y:45,mobile:{x:64,y:30}}}},4);
 assert.match(focalStyle(custom.focalPoint),/31% 45%.*64% 30%/);
 for(const src of ['javascript:alert(1)','data:text/html,x','https://user:pass@example.com/x'])assert.equal(workflowBackground({customBg:src},4),WORKFLOW_BG_POOL[4]);
 assert.match(focalStyle({x:-10,y:200}),/0% 100%/);
});
