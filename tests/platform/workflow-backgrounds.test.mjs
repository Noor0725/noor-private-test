import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {WORKFLOW_IMAGES,WORKFLOW_BG_POOL,WORKFLOW_GALLERY_POOL,WORKFLOW_HEADER_BG,workflowBackground,focalStyle} from '../../public/js/workflow-backgrounds.js';
test('ten catalog photos retain eight full-screen sources >=1600px and gallery-only greenhouse images',()=>{
 assert.equal(WORKFLOW_IMAGES.length,10);
 assert.equal(WORKFLOW_BG_POOL.length,8);
 assert.ok(WORKFLOW_BG_POOL.every(b=>b.width>=1600));
 assert.deepEqual(WORKFLOW_IMAGES.filter(b=>b.width<1600).map(b=>b.id),['bg-08','bg-09']);
 assert.ok(WORKFLOW_GALLERY_POOL.some(b=>b.id==='bg-08'));
 assert.ok(WORKFLOW_GALLERY_POOL.some(b=>b.id==='bg-09'));
 assert.equal(WORKFLOW_HEADER_BG.src,'/assets/workflow/ref-09-desert-back.jpg');
 assert.deepEqual([WORKFLOW_HEADER_BG.width,WORKFLOW_HEADER_BG.height],[1800,828]);
 assert.equal(new Set(WORKFLOW_BG_POOL.map(b=>b.src)).size,8);
 const assigned=Array.from({length:23},(_,i)=>workflowBackground({},i));
 assert.deepEqual(assigned.slice(0,8),WORKFLOW_BG_POOL);
 assert.equal(assigned[8],assigned[0]);assert.equal(assigned[18],assigned[2]);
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
