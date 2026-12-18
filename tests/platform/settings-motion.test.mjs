import test from 'node:test';
import assert from 'node:assert/strict';
import {mountRefinements} from '../../public/js/chapter-refinements.js';

// Dependency-free DOM/lifecycle fixture. This verifies actual module behavior,
// not browser painting or perceived easing (those require visual browser QA).
let serial = 0;
async function fixture({reduced = false, setting = 'density', values = ['standard','compact']} = {}) {
 const {mountSettingsMotion} = await import(`../../public/js/settings-motion.js?fixture=${++serial}`);
 const frames = new Map(), motions = [], observers = [], measured = [], sources = new Map();
 let frameId = 0, current, cleanup = () => {};
 class Node {
  constructor(kind = '') {
   this.kind=kind;this.children=[];this.attrs={};this.dataset={};this.style={};this.listeners=new Map();
   this.scrollLeft=0;this.scrollTop=0;this.clientLeft=0;this.clientTop=0;this.isConnected=true;
   this.rect={left:0,top:0,width:100,height:40,right:100};this.classes=new Set();
   this.classList={add:(...names)=>names.forEach(name=>this.classes.add(name)),contains:name=>this.classes.has(name)};
  }
  set className(value){this.classes=new Set(value.split(' '));} get className(){return [...this.classes].join(' ');}
  setAttribute(k,v){this.attrs[k]=String(v);} getAttribute(k){return this.attrs[k]??null;} removeAttribute(k){delete this.attrs[k];if(k==='id')delete this.id;}
  append(child){child.parent=this;this.children.push(child);} prepend(child){child.parent=this;this.children.unshift(child);}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(child=>child!==this);this.isConnected=false;}
  contains(node){return node===this||this.children.some(child=>child.contains(node));}
  addEventListener(type,fn){if(!this.listeners.has(type))this.listeners.set(type,new Set());this.listeners.get(type).add(fn);}
  removeEventListener(type,fn){this.listeners.get(type)?.delete(fn);}
  emit(type,event={}){for(const fn of this.listeners.get(type)||[])fn({target:this,preventDefault(){},...event});}
  dispatchEvent(event){this.emit(event.type,event);return true;}
  getBoundingClientRect(){measured.push({node:this,style:{...this.style}});return {...this.rect};}
  closest(selector){if(selector==='label'&&this.kind==='label'||selector==='[role=tab]'&&this.attrs.role==='tab'||selector==='[data-setting-choice]'&&this.dataset.settingChoice)return this;return this.parent?.closest(selector)||null;}
  descendants(){return this.children.flatMap(child=>[child,...child.descendants()]);}
  querySelectorAll(selector){
   const list=this.descendants();
   if(selector==='a,button[data-noor-route]')return list.filter(n=>n.dataset.noorRoute);
   if(selector==='[data-setting-choice]')return list.filter(n=>n.dataset.settingChoice);
   if(selector==='.setting-pills > div')return list.filter(n=>n.kind==='segments');
   if(selector==='[id],[name]')return list.filter(n=>n.id||n.attrs.name);
   return [];
  }
  querySelector(selector){
   if(selector==='[data-setting-choice]')return this.querySelectorAll(selector)[0]||null;
   if(selector==='input:checked')return this.descendants().find(n=>n.kind==='input'&&n.checked)||null;
   const kind={'.stream-layout-settings':'section','.settings-split':'split','.settings-nav':'nav',':scope > .page-panel':'panel'}[selector];
   return this.descendants().find(n=>n.kind===kind)||null;
  }
  cloneNode(deep){const copy=new Node(this.kind);copy.className=this.className;copy.attrs={...this.attrs};copy.style={...this.style};copy.dataset={...this.dataset};copy.id=this.id;copy.rect={...this.rect};if(deep)this.children.forEach(child=>copy.append(child.cloneNode(true)));return copy;}
  focus(){doc.activeElement=this;}
  click(){const index=current.tabs.indexOf(this);if(index>=0)render(index);}
  animate(keyframes,options){let resolve,reject;const motion={node:this,keyframes,options,cancelled:false,finished:new Promise((yes,no)=>{resolve=yes;reject=no;}),finish(){resolve();},cancel(){this.cancelled=true;reject(Error('cancelled'));}};motions.push(motion);return motion;}
 }
 class Observer {constructor(fn){this.fn=fn;observers.push(this);}observe(){}disconnect(){this.disconnected=true;}}
 const win=new Node(),media=new Node();media.matches=reduced;
 Object.assign(win,{Event,matchMedia:()=>media,ResizeObserver:Observer,MutationObserver:Observer,
  requestAnimationFrame:fn=>{const id=++frameId;frames.set(id,fn);return id;},cancelAnimationFrame:id=>frames.delete(id),
  getComputedStyle:node=>({opacity:'1',transform:'none',filter:'none',width:'0px',...node.style})});
 const doc={defaultView:win,documentElement:{dataset:{}},body:new Node('body'),createElement:()=>new Node('indicator')};doc.activeElement=doc.body;
 const docEvents=new Node();doc.addEventListener=docEvents.addEventListener.bind(docEvents);doc.removeEventListener=docEvents.removeEventListener.bind(docEvents);doc.getElementById=id=>sources.get(id)||null;
 const root=new Node('root');root.ownerDocument=doc;
 function render(selected=0){
  cleanup();root.children=[];doc.activeElement=doc.body;
  const section=new Node('section'),split=new Node('split'),nav=new Node('nav'),panel=new Node('panel'),segments=new Node('segments');
  root.append(section);section.append(split);split.append(nav);split.append(panel);panel.append(segments);nav.rect.width=300;nav.rect.right=300;panel.rect.top=60;
  const tabs=Array.from({length:5},(_,i)=>{const tab=new Node('tab');tab.dataset.noorRoute=`#/settings?section=${i}`;tab.rect={left:i*104+4,top:4,width:100,height:40,right:i*104+104};if(i===selected)tab.classList.add('selected');nav.append(tab);return tab;});
  const inputs=values.map((value,i)=>{const label=new Node('label'),input=new Node('input');label.rect={left:4+i*124,top:4,width:120,height:36,right:124+i*124};input.dataset.settingChoice=setting;input.value=value;input.checked=i===0;segments.append(label);label.append(input);return input;});
  current={section,split,nav,panel,segments,tabs,inputs};cleanup=mountSettingsMotion(root);return current;
 }
 return {render,root,doc,win,media,frames,motions,observers,measured,sources,get current(){return current;},cleanup:()=>cleanup(),paint(){const callbacks=[...frames.values()];frames.clear();callbacks.forEach(fn=>fn());},pill:host=>host.children.find(n=>n.classList.contains('settings-sliding-pill'))};
}

test('mount measures real selected controls and prepares accessible tabs',async()=>{
 const f=await fixture();const n=f.render();
 assert.equal(f.pill(n.nav).style.transform,'translateX(4px)');assert.equal(f.pill(n.nav).style.width,'100px');
 assert.equal(f.pill(n.segments).style.width,'120px');assert.equal(n.nav.getAttribute('role'),'tablist');
 assert.equal(n.tabs[0].tabIndex,0);assert.equal(n.tabs[1].tabIndex,-1);assert.equal(n.panel.getAttribute('aria-labelledby'),n.tabs[0].id);
 f.cleanup();assert.equal(f.frames.size,0);assert.ok(f.observers.every(o=>o.disconnected));
});

test('resize callbacks skip hidden controls and coalesce visible measurements before disposal',async()=>{
 const f=await fixture(),n=f.render();f.paint();f.paint();
 const resize=width=>f.observers[0].fn([{contentRect:{width}}]);
 resize(0);assert.equal(f.frames.size,0);
 n.tabs[0].rect.width=135;resize(325);resize(326);
 assert.equal(f.frames.size,1);assert.equal(f.pill(n.nav).style.width,'100px');
 f.paint();assert.equal(f.pill(n.nav).style.width,'135px');
 resize(342);f.cleanup();assert.equal(f.frames.size,0);
});

test('remount carries previous pill geometry and crossfades only changed tabs',async()=>{
 const f=await fixture();f.render(0);const next=f.render(2),pill=f.pill(next.nav);
 assert.equal(pill.style.transform,'translateX(212px)');
 assert.ok(f.measured.some(entry=>entry.node===pill&&entry.style.transform==='translateX(4px)'&&entry.style.transition==='none'));
 const enter=f.motions.find(m=>m.node===next.panel);assert.equal(enter.options.duration,380);
 assert.deepEqual(enter.keyframes[0],{opacity:0,transform:'translateY(10px)',filter:'blur(4px)'});
 const exit=f.motions.find(m=>m.node.classList.contains('settings-panel-outgoing'));
 assert.equal(exit.node.inert,true);assert.equal(exit.node.getAttribute('aria-hidden'),'true');assert.equal(exit.node.id,undefined);
 exit.finish();await Promise.resolve();assert.equal(exit.node.isConnected,false);
 const count=f.motions.length;f.render(2);assert.equal(f.motions.length,count);f.cleanup();
});

test('rapid navigation cancels old animations and keeps only the latest outgoing panel',async()=>{
 const f=await fixture();f.render();f.render(1);const old=[...f.motions];const next=f.render(4);
 assert.ok(old.every(m=>m.cancelled));assert.equal(next.split.children.filter(n=>n.classList.contains('settings-panel-outgoing')).length,1);
 f.cleanup();assert.ok(f.motions.every(m=>m.cancelled));assert.equal(f.frames.size,0);
});

test('keyboard, radio changes, resize and focus survive replacement',async()=>{
 const f=await fixture();let n=f.render(0);
 n.nav.emit('keydown',{target:n.tabs[0],key:'End'});n=f.current;
 assert.equal(n.tabs[4].getAttribute('aria-selected'),'true');assert.equal(f.doc.activeElement,n.tabs[4]);assert.ok(n.nav.scrollLeft>0);
 n.nav.emit('keydown',{target:n.tabs[4],key:'ArrowRight'});n=f.current;assert.equal(n.tabs[0].getAttribute('aria-selected'),'true');
 n.inputs[0].checked=false;n.inputs[1].checked=true;n.section.emit('change',{target:n.inputs[1]});assert.equal(f.pill(n.segments).style.transform,'translateX(128px)');
 n.tabs[0].rect.width=132;f.win.emit('resize');assert.equal(f.pill(n.nav).style.width,'132px');
 f.cleanup();assert.equal(n.nav.listeners.get('keydown').size,0);assert.equal(f.win.listeners.get('resize').size,0);
});

test('system and app reduced-motion preferences avoid and cancel transitions',async()=>{
 const system=await fixture({reduced:true});system.render();const next=system.render(1);assert.equal(system.motions.length,0);assert.equal(system.pill(next.nav).style.transition,'none');system.cleanup();
 const app=await fixture();app.render();app.render(1);app.doc.documentElement.dataset.reducedMotion='true';app.observers.at(-1).fn();
 assert.ok(app.motions.every(m=>m.cancelled));app.render(2);assert.equal(app.motions.length,2);app.cleanup();
});

test('saved cursor preference restored after motion mount moves the indicator without a user change',async()=>{
 for(const reduced of [false,true]){
  const f=await fixture({reduced,setting:'cursor-style',values:['system','silver']});
  const n=f.render();f.sources.set('cursor-style',{type:'select-one',value:'silver'});
  let changes=0;f.root.addEventListener('change',()=>changes++);
  // Deep-link restoration mounts refinements after the first motion frame.
  // Its checked-property sync then runs after the second-frame measurement.
  f.paint();const stopRefinements=mountRefinements(f.root);f.paint();
  assert.deepEqual(n.inputs.map(input=>input.checked),[false,true]);
  assert.equal(f.pill(n.segments).style.transform,'translateX(128px)');
  assert.equal(changes,0,'restoration must not dispatch a business change');
  if(reduced)assert.equal(f.pill(n.segments).style.transition,'none');
  stopRefinements();f.cleanup();
  assert.equal(f.root.listeners.get('noor:settings-synced')?.size||0,0);
 }
});
