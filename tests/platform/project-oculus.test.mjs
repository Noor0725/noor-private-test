import test from 'node:test';
import assert from 'node:assert/strict';
import {renderNightBusiness} from '../../public/js/night-business.js';
import {demoHeading} from '../../public/js/demo-story.js';
import {openingKineticValues} from '../../public/js/opening-kinetic.js';
const projects=Array.from({length:5},(_,i)=>({id:'p'+i,name:'Project '+i,description:'Description '+i,lifecycle:'active'}));
const d={projects,approvals:[],files:[]};
const render=q=>renderNightBusiness({page:'projects',d,q:new URLSearchParams(q),list:projects,parts:{filters:''}});
test('one-screen project pages retain every item, filter context and complete detail links',()=>{
 const ids=new Set();for(let page=1;page<=3;page++){const html=render('page='+page+'&q=hello');assert.equal((html.match(/class="night-project-row"/g)||[]).length,page===3?1:2);for(const m of html.matchAll(/href="#\/projects\/(p\d+)\?/g))ids.add(m[1]);assert.match(html,/q=hello/);assert.match(html,/共 5 个项目/);}
 assert.equal(ids.size,5);assert.match(render('page=999'),/第 3 \/ 3 页/);assert.match(render('page=-2'),/第 1 \/ 3 页/);
});
test('project title has no orbit labels or stepped metrics; signature ink exits while backdrop typography remains visible',()=>{
 const html=demoHeading('projects',1);assert.doesNotMatch(html,/textPath|project-contour-meta|STORIES IN PROGRESS|AWAITING REVIEW/);assert.match(html,/02 \/ 09/);
 const middle=openingKineticValues(.5),end=openingKineticValues(1);assert.ok(Number(middle['--opening-gesture-opacity'])>0);assert.equal(Number(end['--opening-gesture-opacity']),0);assert.ok(Number(end['--opening-type-opacity'])>.9);
});
