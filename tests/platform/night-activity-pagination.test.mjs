import test from 'node:test';
import assert from 'node:assert/strict';
import {renderNightBusiness} from '../../public/js/legacy/night-business-list.js';
import {mountActivityDisclosure,mountFlowSurfaces} from '../../public/js/flow-surfaces.js';
const list=Array.from({length:14},(_,i)=>({id:'event'+i,title:'Event '+i,detail:'Detail '+i,at:'2026-10-28',actor:'test',source:'personal',projectId:'p',result:'ok'}));
const d={projects:[{id:'p',name:'Project'}]};
const render=(q='',items=list)=>renderNightBusiness({page:'activity',d,q:new URLSearchParams(q),list:items,parts:{time:x=>x,rows:()=>'',filters:''}});

test('activity previews three records, retains all fourteen in drawer and preserves filters',()=>{
 const html=render('project=p&source=personal'),[preview,drawer]=html.split('<div id="night-activity-extra"');
 assert.equal((preview.match(/data-event-id=/g)||[]).length,3);
 assert.equal((drawer.match(/data-event-id=/g)||[]).length,11);
 for(let i=0;i<14;i++){assert.ok(html.includes(`Event ${i}</strong>`));assert.ok(html.includes(`Detail ${i}`));}
 assert.match(html,/aria-hidden="true" inert/);
 assert.match(html,/data-activity-toggle[^>]*aria-expanded="false"[^>]*aria-controls="night-activity-extra"/);
 assert.match(html,/project=p&amp;source=personal&amp;selected=event13/);
 assert.match(html,/共 14 条/);assert.doesNotMatch(html,/night-activity-pagination|上一页|第 \d+ \/ \d+ 页/);
});

test('selected hidden deep link opens the drawer and close route keeps context',()=>{
 const html=render('project=p&source=personal&selected=event13&page=5');
 assert.match(html,/data-activity-selected-extra="true" aria-hidden="false"/);
 assert.match(html,/data-activity-toggle[^>]*aria-expanded="true"/);
 assert.match(html,/href="#\/activity\?project=p&amp;source=personal" aria-expanded="true"/);
 assert.match(html,/Detail 13/);assert.doesNotMatch(html,/page=5/);
 const first=render('selected=event1');assert.match(first,/data-activity-selected-extra="false"/);
});

test('obsolete page values never discard rows; empty, filtered and missing selected are safe',()=>{
 for(const q of ['page=999','page=-1','page=oops'])assert.equal((render(q).match(/data-event-id=/g)||[]).length,14);
 for(const count of [0,1,3,4,14]){
  const html=render('project=p',list.slice(0,count));
  assert.equal((html.match(/data-event-id=/g)||[]).length,count);
  assert.equal(html.includes('data-activity-toggle'),count>3);
 }
 assert.match(render('',[]),/暂无符合条件的活动记录/);
 assert.match(render('selected=missing'),/所选记录不在当前结果中/);
});

function fixture({selected=false,persisted=false,reduced=false}={}){
 const attrs=new Map(),handlers=new Map(),timers=new Map();let next=0,focusCount=0;
 const styles=new Map(),classes=new Set();
 const extra={dataset:{activitySelectedExtra:String(selected)},style:{setProperty:(k,v)=>styles.set(k,v),removeProperty:k=>styles.delete(k)},classList:{toggle:(k,on)=>on?classes.add(k):classes.delete(k)},setAttribute:(k,v)=>attrs.set('extra:'+k,v),contains:e=>e===inside};
 const toggle={dataset:{total:'14',extra:'11'},getAttribute:k=>attrs.get(k),setAttribute:(k,v)=>attrs.set(k,v),addEventListener:(k,fn)=>handlers.set(k,fn),removeEventListener:(k,fn)=>{if(handlers.get(k)===fn)handlers.delete(k);},focus:()=>{focusCount++;doc.activeElement=toggle;}};
 const inside={};
 const section={dataset:{activityExpanded:String(persisted)},querySelector:s=>s==='[data-activity-toggle]'?toggle:extra};
 const win={matchMedia:()=>({matches:reduced}),setTimeout:(fn,ms)=>{timers.set(++next,{fn,ms});return next;},clearTimeout:id=>timers.delete(id)};
 const doc={defaultView:win,documentElement:{dataset:{}},activeElement:inside};
 const root={ownerDocument:doc,nodeType:1,querySelector:s=>s==='#chapter-activity'?section:null,querySelectorAll:()=>[],contains:()=>true};
 return {root,section,extra,toggle,attrs,handlers,timers,styles,doc,inside,click:()=>handlers.get('click')(),focusCount:()=>focusCount};
}

test('drawer handles rapid clicks, inert ARIA, focus return, persistence and cleanup',()=>{
 const f=fixture(),stop=mountActivityDisclosure(f.root);
 assert.equal(f.extra.inert,true);assert.equal(f.attrs.get('aria-expanded'),'false');
 f.click();assert.equal(f.extra.inert,false);assert.equal(f.attrs.get('extra:aria-hidden'),'false');assert.equal(f.styles.get('--activity-drawer-duration'),'520ms');
 f.click();assert.equal(f.extra.inert,true);assert.equal(f.focusCount(),1);assert.equal(f.styles.get('--activity-drawer-duration'),'380ms');
 f.click();assert.equal(f.timers.size,1);assert.equal(f.section.dataset.activityExpanded,'true');
 stop();assert.equal(f.handlers.size,0);assert.equal(f.timers.size,0);
 const stopAgain=mountActivityDisclosure(f.root);assert.equal(f.extra.inert,false);stopAgain();
});

test('deep link auto-expansion and reduced motion work without MutationObserver',()=>{
 const f=fixture({selected:true,reduced:true});
 const stop=mountFlowSurfaces(f.root);
 assert.equal(f.extra.inert,false);f.click();assert.equal(f.styles.get('--activity-drawer-duration'),'0ms');
 assert.equal([...f.timers.values()][0].ms,0);stop();assert.equal(f.handlers.size,0);assert.equal(f.timers.size,0);
});
