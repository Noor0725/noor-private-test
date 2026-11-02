import test from 'node:test';
import assert from 'node:assert/strict';
import {renderNightBusiness} from '../../public/js/night-business.js';
const list=Array.from({length:14},(_,i)=>({id:'event'+i,title:'Event '+i,detail:'Detail '+i,at:'2026-10-28',actor:'test',source:'personal',projectId:'p',result:'ok'}));
const d={projects:[{id:'p',name:'Project'}]};
const render=q=>renderNightBusiness({page:'activity',d,q:new URLSearchParams(q),list,parts:{time:x=>x,rows:()=>'',filters:''}});
test('activity uses three complete records per page and retains filters',()=>{
 const first=render('project=p');assert.match(first,/Event 0/);assert.match(first,/Event 2/);assert.doesNotMatch(first,/Event 3/);assert.match(first,/project=p&amp;page=2/);assert.match(first,/共 14 条/);
 for(let page=1;page<=5;page++){
  const html=render(`project=p&page=${page}`);
  for(let i=(page-1)*3;i<Math.min(page*3,14);i++){
   assert.ok(html.includes(`Event ${i}</strong>`));assert.ok(html.includes(`Detail ${i}`));
  }
 }
 const last=render('project=p&page=5');assert.match(last,/Event 13/);assert.doesNotMatch(last,/查看更多/);
});
test('deep links locate selected event and preserve context when closing',()=>{
 const html=render('project=p&selected=event13');assert.match(html,/Event 13/);assert.match(html,/aria-expanded="true"/);assert.match(html,/project=p&amp;page=5/);assert.match(html,/Detail 13/);
});
test('empty and invalid page remain safe',()=>{
 const html=render('page=999');assert.match(html,/Event 13/);assert.doesNotMatch(html,/Event 0/);
});
