import test from 'node:test';
import assert from 'node:assert/strict';
import {renderNightBusiness} from '../../public/js/night-business.js';
import {demoHeading} from '../../public/js/demo-story.js';
import {openingKineticValues} from '../../public/js/opening-kinetic.js';
const projects=Array.from({length:5},(_,i)=>({id:'p'+i,name:'Project '+i,description:'Description '+i,lifecycle:'active'}));
const d={projects,approvals:[],files:[]};
const render=q=>renderNightBusiness({page:'projects',d,q:new URLSearchParams(q),list:projects,parts:{filters:''}});
test('continuous projects retain all items and filter context even on historical page URLs',()=>{
 for(const page of ['1','2','3','999','-2']){
  const html=render('page='+page+'&q=hello');
  const links=[...html.matchAll(/data-noor-route="#\/projects\/(p\d+)\?([^"]+)"/g)];
  assert.deepEqual(links.map(m=>m[1]),projects.map(p=>p.id));
  for(const [,id,search] of links){
   assert.ok(html.includes('data-bg-project="'+id+'"'));
   assert.deepEqual(Object.fromEntries(new URLSearchParams(search.replaceAll('&amp;','&'))),{page,q:'hello'});
  }
 }
});
test('project title has no orbit labels or stepped metrics; signature ink exits while backdrop typography remains visible',()=>{
 const html=demoHeading('projects',1);assert.doesNotMatch(html,/textPath|project-contour-meta|STORIES IN PROGRESS|AWAITING REVIEW/);assert.match(html,/02 \/ 07/);
 const middle=openingKineticValues(.5),end=openingKineticValues(1);assert.ok(Number(middle['--opening-gesture-opacity'])>0);assert.equal(Number(end['--opening-gesture-opacity']),0);assert.ok(Number(end['--opening-type-opacity'])>.9);
});
