import test from 'node:test';
import assert from 'node:assert/strict';
import {renderAgentEntry} from '../../public/js/dynamic-agent-entry.js';
import {agentFanLayout,mountReferenceAgentMotion} from '../../public/js/reference-agent-motion.js';

const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
test('fan preserves the actual role identities, records, deep links and source status hook',()=>{
 const record={agent:'CODEX',title:'A < B',status:'人工登记'};
 const html=renderAgentEntry({}, {e:escape,url:(path,q)=>'#/'+path+'?'+new URLSearchParams(q),agentEntryRecords:()=>[record],latestEntryRecord:(records,id)=>records.find(r=>r.agent===id),renderEntrySummary:r=>r?escape(r.title):'暂无记录'});
 assert.equal((html.match(/data-agent-entry=/g)||[]).length,3);
 for(const agent of ['HERMES','CODEX','GENSPARK'])assert.ok(html.includes(`href="#/agents?agent=${agent}"`));
 assert.ok(html.includes(`data-base-record="${escape(JSON.stringify(record))}"`));
 assert.match(html,/data-role-only="true"/);assert.match(html,/data-entry-status role="status"/);
 assert.match(html,/不提供连接或自动调度/);assert.doesNotMatch(html,/data-noor-connect/);
});

test('fan keeps the centre highest and portrait bounds inside narrow and desktop stages',()=>{
 for(const width of [280,342,768,1120])for(const count of [1,3,5,7]){
  const height=480,{cardWidth,positions}=agentFanLayout(count,width,height),center=positions[Math.floor(count/2)];
  assert.equal(positions.length,count);assert.equal(center.y,0);assert.equal(center.rotation,0);
  for(const p of positions){
   assert.ok(p.z<=center.z);
   const rad=Math.abs(p.rotation)*Math.PI/180;
   assert.ok(Math.abs(p.x)+cardWidth/2*Math.cos(rad)+height*.85*Math.sin(rad)<=width/2+.01);
  }
 }
});

function harness({reduced=false}={}){
 const frames=new Map(),intersections=[],resizes=[],mutations=[];let next=0;
 const element=()=>Object.assign(new EventTarget(),{dataset:{},style:{values:new Map(),setProperty(k,v){this.values.set(k,v);},removeProperty(k){this.values.delete(k);}}});
 const cards=Array.from({length:3},()=>Object.assign(element(),{offsetHeight:440}));
 const fan=Object.assign(element(),{clientWidth:342,querySelectorAll:()=>cards});
 const media=Object.assign(new EventTarget(),{matches:reduced});
 const observer=collection=>class{constructor(callback){this.callback=callback;this.connected=false;collection.push(this);}observe(){this.connected=true;}disconnect(){this.connected=false;}};
 const view=Object.assign(new EventTarget(),{
  matchMedia:()=>media,requestAnimationFrame:fn=>{frames.set(++next,fn);return next;},cancelAnimationFrame:id=>frames.delete(id),
  IntersectionObserver:observer(intersections),ResizeObserver:observer(resizes),MutationObserver:observer(mutations)
 });
 const document={defaultView:view,documentElement:{dataset:{}}};
 const root={ownerDocument:document,querySelectorAll:()=>[fan]};
 return {root,fan,cards,frames,intersections,resizes,mutations,media,document,view,tick(){const pending=[...frames.values()];frames.clear();pending.forEach(fn=>fn());}};
}

test('a status resize cannot cancel the pending entrance; focus opens the fan and cleanup releases resources',()=>{
 const h=harness(),dispose=mountReferenceAgentMotion(h.root);
 h.resizes[0].callback();h.tick();h.tick();
 assert.equal(h.intersections[0].connected,true);
 assert.equal(h.fan.dataset.fanOpen,undefined);
 h.fan.dispatchEvent(new Event('focusin'));assert.equal(h.fan.dataset.fanOpen,'true');
 h.cards[1].offsetHeight=630;h.resizes[0].callback();h.tick();
 assert.equal(h.fan.style.values.get('--fan-height'),'684px');
 dispose();assert.equal(h.frames.size,0);assert.equal(h.fan.dataset.fanReady,undefined);
 for(const observer of [...h.intersections,...h.resizes,...h.mutations])assert.equal(observer.connected,false);
 h.view.dispatchEvent(new Event('resize'));h.fan.dispatchEvent(new Event('focusin'));
 assert.equal(h.frames.size,0);assert.equal(h.fan.dataset.fanOpen,undefined);
});

test('reduced motion is immediately expanded and can be enabled while waiting for entrance',()=>{
 const immediate=harness({reduced:true}),stop=mountReferenceAgentMotion(immediate.root);
 assert.equal(immediate.fan.dataset.fanOpen,'true');assert.equal(immediate.intersections.length,0);stop();
 const changed=harness(),dispose=mountReferenceAgentMotion(changed.root);
 changed.document.documentElement.dataset.reducedMotion='true';changed.mutations[0].callback();
 assert.equal(changed.fan.dataset.fanOpen,'true');changed.tick();changed.tick();
 assert.equal(changed.intersections[0].connected,false);dispose();changed.tick();
 assert.equal(changed.fan.dataset.fanOpen,undefined);
});
