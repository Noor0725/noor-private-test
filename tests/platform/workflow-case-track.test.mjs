import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {workflowSceneMix,filterWorkflowLight} from '../../public/js/workflow-glass.js';
import {trackProgress,workflowTrackTravel} from '../../public/js/workflow-canvas.js';

test('an empty or single-card workflow has zero pinned travel in either direction',()=>{
 for(const viewport of [390,568,844,900,1000]){
  for(const count of [0,1]){
   const travel=workflowTrackTravel(count,viewport);
   assert.equal(travel,0);
   for(const position of [-viewport,0,viewport,2000])assert.equal(trackProgress(position,0,travel,count),0);
  }
 }
});
test('project stops use the reference cadence independently of panel size and project count',()=>{
 assert.ok(Math.abs(workflowTrackTravel(6,720)-2736)<1e-9);
 for(const height of [390,568,720,844,1000]){
  for(const count of [2,3,7]){
   const step=.76*height,span=workflowTrackTravel(count,height),origin=1037;
   assert.ok(Math.abs(span-(count-1)*step)<1e-9);
   const stops=Array.from({length:(count-1)*4+1},(_,i)=>i/4);
   for(const index of [...stops,...stops.reverse()]){
    assert.ok(Math.abs(trackProgress(origin+index*step,origin,span,count)-index)<1e-9);
   }
   assert.equal(trackProgress(origin-200,origin,span,count),0);
   assert.equal(trackProgress(origin+span+200,origin,span,count),count-1);
  }
 }
});
test('only the multi-card stage sticks; the empty and reduced-motion layouts follow their content',()=>{
 const css=readFileSync(new URL('../../public/css/workflow-canvas.css',import.meta.url),'utf8');
 assert.match(css,/#chapter-workflows\[data-workflow-multiple\] \.workflow-cases-stage\{position:sticky;/);
 assert.match(css,/#chapter-workflows \.workflow-cases-stage\{position:relative;/);
 assert.match(css,/#chapter-workflows\[data-workflow-motion=static\] \.workflow-cases-space\{height:auto;/);
 assert.match(css,/#chapter-workflows\[data-workflow-motion=static\] \.workflow-cases-stage\{height:auto;position:relative;/);
});

test('rounded CSS-pixel stops and a light trackpad touch keep the same project',()=>{
 const count=5,span=workflowTrackTravel(count,887.75),top=3775.71875;
 for(let index=0;index<count;index++){
  const stop=top+span*index/(count-1);
  for(const wobble of [-7,0,7])assert.equal(trackProgress(Math.round(stop)+wobble,top,span,count),index);
 }
 assert.ok(trackProgress(top+25,top,span,count)>0);
});

test('photograph and glass sample adjacent scenes from the same fold position',()=>{
 assert.deepEqual(workflowSceneMix(-.3,3),{lo:0,hi:1,amount:0});
 assert.deepEqual(workflowSceneMix(.5,3),{lo:0,hi:1,amount:.5});
 assert.deepEqual(workflowSceneMix(1,3),{lo:1,hi:2,amount:0});
 assert.deepEqual(workflowSceneMix(5,3),{lo:2,hi:2,amount:0});
 assert.deepEqual(workflowSceneMix(.5,1),{lo:0,hi:0,amount:0});
});


test('glass light preserves flat fields and applies a symmetric Gaussian before saturation',()=>{
 const make=(width,height,rgb)=>({width,height,data:new Uint8ClampedArray(Array.from({length:width*height},()=>[...rgb,255]).flat())});
 const flat=make(13,13,[100,100,100]);
 filterWorkflowLight(flat,2,2,1.35);
 assert.ok(flat.data.every((value,i)=>value===(i%4===3?255:100)));
 const patch=make(13,13,[0,0,0]);
 const pixel=(x,y)=>4*(y*13+x);
 patch.data.fill(255,pixel(6,6),pixel(6,6)+3);
 filterWorkflowLight(patch,2,2,1.35);
 const at=(x,y)=>patch.data[pixel(x,y)];
 assert.equal(at(6,6),10);
 assert.equal(at(4,6),6);
 assert.equal(at(4,6),at(6,4));
 assert.equal(at(4,6),at(8,6));
 assert.equal(at(0,0),0);
 const tint=make(4,4,[110,80,50]);
 filterWorkflowLight(tint,2,2,1.35);
 assert.deepEqual([...tint.data.slice(0,4)],[119,79,38,255]);
});
