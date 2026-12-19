import test from 'node:test';
import assert from 'node:assert/strict';
import {renderAgentEntry} from '../../public/js/dynamic-agent-entry.js';
import {agentFanLayout,agentFanOutwardPose,mountReferenceAgentMotion} from '../../public/js/reference-agent-motion.js';
import {renderAgentCards} from '../../public/js/agent-status.js';
import {emptyPersonalWorkspace} from '../../public/js/personal-workspace.js';

const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
test('eight numbered portraits share the stage with three active and five standby seats',()=>{
 const html=renderAgentEntry({}, {e:escape,url:(path,q)=>'#/'+path+'?'+new URLSearchParams(q)});
 assert.equal((html.match(/data-agent-entry=/g)||[]).length,8);
 assert.equal((html.match(/data-spotlight="standby"/g)||[]).length,5);
 for(const agent of ['HERMES','CODEX','GEMINI','CLAUDE-CODE','ANTIGRAVITY','DEEPSEEK','GROK','LOVABLE'])assert.ok(html.includes('agent='+agent+'"'));
 assert.doesNotMatch(html,/<details|储备席位/);
 assert.equal((html.match(/data-spotlight="active"/g)||[]).length,3);
 assert.doesNotMatch(html,/night-agent-source-note|GROK BOT · 历史记录|实时在线|未接入|暂无提交记录|data-entry-status|agent=GENSPARK/);
 assert.equal([...html.matchAll(/img src="\.\/assets\/[^"]+"/g)].length,8);
});

test('reserved agent deep links remain readable without execution or source controls',()=>{
 for(const [agent,name] of [['GEMINI','Gemini'],['KIMI','Kimi'],['DEEPSEEK','DeepSeek'],['CLAUDE-CODE','Claude Code']]){
  const d=emptyPersonalWorkspace();
  const html=renderAgentCards(d,new URLSearchParams({agent}));
  assert.ok(html.includes('<h3>'+name+'</h3>'));assert.doesNotMatch(html,/在线|正在执行任务/);
  assert.match(html,/返回智能体/);
  assert.doesNotMatch(html,/data-source-status|data-source-refresh|data-action=|agent-work-actions/);
 }
});

test('each active uploader sees only its submitted project, exact versions and reviews',()=>{
 const ids=[['CODEX','CODEX'],['ANTIGRAVITY','ANTIGRAVITY'],['GROK','GROK BOT']];
 const data=emptyPersonalWorkspace();data.agentWork={jobs:[]};data.textQueue=[];
 for(const [route,agent] of ids){
  const job='ct_upload_'+route;
  data.projects.push({id:'p'+route,name:route});
  data.agentWork.jobs.push({id:job,agent,projectId:'p'+route,title:agent,provenance:'upload',deliveries:[
   {fileId:'f'+route,versionId:route+'-v1',approvalId:route+'-r1'},
   {fileId:'f'+route,versionId:route+'-v2',approvalId:route+'-r2'}
  ]});
  data.files.push({id:'f'+route,name:agent,versions:[{id:route+'-v1',label:'v1.0'},{id:route+'-v2',label:'v1.1'}]});
  data.approvals.push({id:route+'-r1',status:'returned',projectId:'p'+route},{id:route+'-r2',status:'pending',projectId:'p'+route});
  data.textQueue.push({id:route,agent,provenance:'upload',title:agent+' global',status:'pending_review',href:'/connect/?jobId='+route});
 }
 for(const [route,identity] of ids){
  const html=renderAgentCards(data,new URLSearchParams({agent:route}));
  assert.ok(html.includes('data-upload-workspace="'+route+'"'));
  assert.ok(html.includes('jobId=ct_upload_'+route));
  for(const id of ['-v1','-v2','-r1','-r2'])assert.ok(html.includes(route+id));
  assert.ok(html.includes(identity+' global'));
  for(const [other] of ids.filter(([id])=>id!==route))assert.ok(!html.includes('ct_upload_'+other));
  assert.doesNotMatch(html,/预留席位|任务分发尚未接入|data-action=|href="https?:/);
 }
 assert.ok(renderAgentCards(data,new URLSearchParams({agent:'GROK BOT'})).includes('GROK-r1'));
});

test('four phone cards open into readable pairs with no overlapping rows',()=>{
 for(const width of [280,342,390,600]){
  const height=480,{cardWidth,positions}=agentFanLayout(4,width,height);
  assert.ok(cardWidth>=110);
  assert.ok(positions[2].y>=height+24);
  for(const p of positions){const rad=Math.abs(p.rotation)*Math.PI/180;assert.ok(Math.abs(p.x)+cardWidth/2*Math.cos(rad)+height*.85*Math.sin(rad)<=width/2+.1);}
 }
});

test('fan keeps the centre highest and portrait bounds inside narrow and desktop stages',()=>{
 for(const width of [280,342,768,1120])for(const count of [1,3,5,7]){
  const height=480,{cardWidth,positions}=agentFanLayout(count,width,height),center=positions[Math.floor(count/2)];
  assert.equal(positions.length,count);
  if(width<640&&count>=3){
   assert.ok(positions[2].y>=height+24);
   assert.ok(positions.every(p=>Math.abs(p.x)+cardWidth/2<=width/2));
   if(count===3)assert.equal(positions[2].x,0);
   continue;
  }
  assert.equal(center.y,count%2?0:positions[0].y);assert.equal(center.rotation,count%2?0:center.rotation);
  for(const p of positions){
   assert.ok(p.z<=center.z);
   const rad=Math.abs(p.rotation)*Math.PI/180;
   assert.ok(Math.abs(p.x)+cardWidth/2*Math.cos(rad)+height*.85*Math.sin(rad)<=width/2+.01);
  }
 }
});

function harness({reduced=false,count=3}={}){
 const frames=new Map(),intersections=[],resizes=[],mutations=[];let next=0;
 const element=()=>Object.assign(new EventTarget(),{dataset:{},childNodes:[],append(){},replaceWith(){},querySelector(){return null;},style:{values:new Map(),setProperty(k,v){this.values.set(k,v);},removeProperty(k){this.values.delete(k);}}});
 const cards=Array.from({length:count},()=>Object.assign(element(),{offsetHeight:440}));
 const fan=Object.assign(element(),{clientWidth:342,querySelectorAll:()=>cards});
 const media=Object.assign(new EventTarget(),{matches:reduced});
 const observer=collection=>class{constructor(callback,options){this.callback=callback;this.options=options;this.connected=false;collection.push(this);}observe(){this.connected=true;}disconnect(){this.connected=false;}};
 const view=Object.assign(new EventTarget(),{
  matchMedia:()=>media,requestAnimationFrame:fn=>{frames.set(++next,fn);return next;},cancelAnimationFrame:id=>frames.delete(id),
  IntersectionObserver:observer(intersections),ResizeObserver:observer(resizes),MutationObserver:observer(mutations)
 });
 const document={createElement:element,defaultView:view,documentElement:{dataset:{}}};
 const root={ownerDocument:document,querySelectorAll:()=>[fan]};
 return {root,fan,cards,frames,intersections,resizes,mutations,media,document,view,tick(){const pending=[...frames.values()];frames.clear();pending.forEach(fn=>fn());}};
}

test('the native grid below the library keeps its original children and controls on mount',()=>{
 const h=harness({count:8});
 for(const card of h.cards)card.append=()=>assert.fail('a native grid seat was reparented or duplicated');
 const dispose=mountReferenceAgentMotion(h.root);
 assert.equal(h.fan.dataset.fanReady,'true');
 assert.equal(h.fan.dataset.fanOpen,'true');
 assert.equal(h.resizes.length+h.intersections.length+h.mutations.length+h.frames.size,0);
 dispose();
 assert.equal(h.fan.dataset.fanReady,undefined);
 assert.equal(h.fan.dataset.fanOpen,undefined);
});

test('a status resize cannot cancel the pending entrance; focus opens the fan and cleanup releases resources',()=>{
 const h=harness();h.fan.clientWidth=1120;const dispose=mountReferenceAgentMotion(h.root);
 h.resizes[0].callback();h.tick();h.tick();
 assert.equal(h.intersections[0].connected,true);assert.equal(h.intersections[0].options.threshold,.65);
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
 const changed=harness();changed.fan.clientWidth=1120;const dispose=mountReferenceAgentMotion(changed.root);
 changed.document.documentElement.dataset.reducedMotion='true';changed.mutations[0].callback();
 assert.equal(changed.fan.dataset.fanOpen,'true');changed.tick();changed.tick();
 assert.equal(changed.intersections[0].connected,false);dispose();changed.tick();
 assert.equal(changed.fan.dataset.fanOpen,undefined);
});

test('six portraits form mirror pairs with a central gap and equal outer height',()=>{
 for(const width of [640,768,1120,1440]){
  const {positions}=agentFanLayout(6,width,438);
  for(let i=0;i<3;i++){const a=positions[i],b=positions[5-i];assert.equal(a.x,-b.x);assert.equal(a.rotation,-b.rotation);assert.equal(a.y,b.y);}
  assert.equal(positions[0].stack,0);assert.ok(positions[0].x<positions[1].x);assert.ok(positions[2].x<0&&positions[3].x>0);
 }
});

test('selection opens toward the outside of each fan seat and respects narrow-stage bounds',()=>{
 for(const width of [768,1000,1120]){
  const {positions,cardWidth}=agentFanLayout(6,width,438);
  for(const p of positions){const active=agentFanOutwardPose(p,width,cardWidth,438),side=Math.sign(p.x)||1;assert.ok((active.rotation-p.rotation)*side>=0);assert.ok((active.x-p.x)*side>=0);assert.ok(Math.abs(active.rotation)>=Math.abs(p.rotation));}
  assert.ok(agentFanOutwardPose(positions[0],width,cardWidth,438).rotation<0);
 }
});

test('a returned fan starts open without waiting for the first row to intersect',()=>{
 const h=harness();h.fan.clientWidth=1120;
 const dispose=mountReferenceAgentMotion(h.root,{initiallyOpen:true});
 assert.equal(h.fan.dataset.fanOpen,'true');
 assert.equal(h.intersections.length,0);
 dispose();
});

test('only pointer movement lifts a card, and focus or returning from a reader leaves it settled',()=>{
 const h=harness();h.fan.clientWidth=1120;
 h.cards.forEach(card=>{card.closest=()=>card;});
 const dispose=mountReferenceAgentMotion(h.root);
 const send=(type,target,pointerType='mouse',relatedTarget=null)=>{
  const event=new Event(type);
  Object.defineProperties(event,{target:{value:target},pointerType:{value:pointerType},relatedTarget:{value:relatedTarget}});
  h.fan.dispatchEvent(event);
 };
 send('pointermove',h.cards[1]);assert.equal(h.cards[1].dataset.fanActive,'true');
 send('pointerout',h.cards[1],'mouse',h.cards[1]);assert.equal(h.cards[1].dataset.fanActive,'true');
 send('pointerout',h.cards[1],'mouse',h.fan);assert.ok(h.cards.every(card=>!card.dataset.fanActive));
 send('pointermove',h.cards[2]);assert.equal(h.cards[2].dataset.fanActive,'true');
 send('pointermove',h.cards[0],'touch');assert.equal(h.cards[2].dataset.fanActive,'true');
 h.document.activeElement=h.cards[2];
 send('pointerleave',h.fan);assert.ok(h.cards.every(card=>!card.dataset.fanActive));
 send('focusin',h.cards[2]);assert.equal(h.fan.dataset.fanOpen,'true');
 assert.ok(h.cards.every(card=>!card.dataset.fanActive));
 send('pointermove',h.cards[2]);h.root.inert=true;h.mutations[1].callback();
 assert.ok(h.cards.every(card=>!card.dataset.fanActive));
 h.root.inert=false;h.view.location={hash:'#/agents'};
 send('pointerover',h.cards[0]);h.mutations[1].callback();
 assert.ok(h.cards.every(card=>!card.dataset.fanActive));
 dispose();send('pointermove',h.cards[1]);assert.ok(h.cards.every(card=>!card.dataset.fanActive));
});
