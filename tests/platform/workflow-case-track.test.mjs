import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {trackProgress,workflowTrackTravel} from '../../public/js/workflow-canvas.js';
import {workflowCaseReady} from '../../public/js/workflow-case-stage.js';
import {SLIDER} from '../../public/js/workflow-case-engine.js';

test('an empty or single-card workflow has zero pinned travel in either direction',()=>{
 for(const viewport of [390,568,844,900,1000]){
  for(const count of [0,1]){
   const travel=workflowTrackTravel(count,430,viewport);
   assert.equal(travel,0);
   for(const position of [-viewport,0,viewport,2000])assert.equal(trackProgress(position,0,travel,count),0);
  }
 }
});
test('project stops use physical panel height and retain the same positions on the return trip',()=>{
 for(const [height,card] of [[390,292.5],[568,430],[844,548.59375],[1000,650]]){
  for(const count of [2,3,7]){
   const step=card+height*SLIDER.spacingRatio,span=workflowTrackTravel(count,card,height),origin=1037;
   assert.equal(span,(count-1)*step);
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

test('an explicit case tap opens at a fractional browser scroll stop once the slider is available',()=>{
 const span=675.19375;
 for(const [index,trackTop] of [[0,3775.71875],[1,3775.125]]){
  const scroll=Math.round(trackTop+index*span);
  const progress=trackProgress(scroll,trackTop,span,2);
  assert.notEqual(progress,index,'the browser landed between the ideal CSS-pixel stops');
  const settled={entry:1,locked:false,openPhase:'idle',targetProgress:progress,outputProgress:progress};
  assert.equal(workflowCaseReady(settled),true);
  for(const busy of [{entry:.9},{locked:true},{openPhase:'closing'}])assert.equal(workflowCaseReady({...settled,...busy}),false);
 }
 assert.equal(workflowCaseReady(null),false);
});

test('only the completed native click picks a workflow node, and a cancelled swipe cannot open a case',()=>{
 const source=readFileSync(new URL('../../public/js/workflow-canvas.js',import.meta.url),'utf8');
 assert.match(source,/canvas\.addEventListener\('click',pickCard\)/);
 assert.doesNotMatch(source,/canvas\.addEventListener\('pointerup'/);
 assert.match(source,/canvas\.addEventListener\('pointercancel',cancelPointer\)/);
});
