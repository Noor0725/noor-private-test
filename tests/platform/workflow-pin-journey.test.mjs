import test from 'node:test';
import assert from 'node:assert/strict';
import {workflowJourneyTravel as travel,workflowJourneyProgress as progress} from '../../public/js/workflow-canvas.js';
test('rail displacement is bounded and monotonic, with the final fifteen percent reserved for release',()=>{
 assert.equal(travel(0),0);assert.equal(travel(.85),1);assert.equal(travel(1),1);
 let previous=0;for(let i=0;i<=1000;i++){const x=travel(i/1000);assert.ok(x>=previous&&x<=1);previous=x;}
 for(const p of [.12,.73,.85]){const h=1e-6,left=(travel(p)-travel(p-h))/h,right=(travel(p+h)-travel(p))/h;assert.ok(Math.abs(left-right)<.00002,'continuous velocity at '+p);}
});
test('progress jumps invert actual eased rail travel rather than assuming linear positions',()=>{
 for(const x of [0,.01,.2,.4,.6,.8,.99,1])assert.ok(Math.abs(travel(progress(x))-x)<1e-9);
});
