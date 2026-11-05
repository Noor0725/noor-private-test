import test from 'node:test';
import assert from 'node:assert/strict';
import {mountXdrSurfaceLight} from '../../public/js/xdr-surface-light.js';

// Small standards-shaped DOM fixture, following the existing motion tests.
// Events bubble through actual ancestors; selectors inspect actual IDs/classes.
// Geometry and frame delivery are deterministic; browser painting is separate QA.
function splitOutside(text,delimiter){
 const parts=[];let start=0,depth=0,quote='';
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(quote){if(c===quote&&text[i-1]!=='\\')quote='';continue;}
  if(c==='"'||c==="'"){quote=c;continue;}
  if(c==='('||c==='[')depth++;
  else if(c===')'||c===']')depth--;
  else if(depth===0&&delimiter(c)){if(i>start)parts.push(text.slice(start,i).trim());start=i+1;}
 }
 if(start<text.length)parts.push(text.slice(start).trim());
 return parts.filter(Boolean);
}
function matchesCompound(node,source){
 let selector=source.trim();
 for(let i=0;i<selector.length;){
  const rest=selector.slice(i);
  if(rest[0]==='*'){i++;continue;}
  const functional=rest.match(/^:(is|where|not)\(/);
  if(functional){
   let depth=1,end=i+functional[0].length;
   for(;end<selector.length&&depth;end++){if(selector[end]==='(')depth++;if(selector[end]===')')depth--;}
   assert.equal(depth,0,`Unbalanced selector: ${source}`);
   const inner=selector.slice(i+functional[0].length,end-1),matched=matchesSelector(node,inner);
   if(functional[1]==='not'?matched:!matched)return false;
   i=end;continue;
  }
  const id=rest.match(/^#([\w-]+)/);if(id){if(node.id!==id[1])return false;i+=id[0].length;continue;}
  const cls=rest.match(/^\.([\w-]+)/);if(cls){if(!node.classList.contains(cls[1]))return false;i+=cls[0].length;continue;}
  const attr=rest.match(/^\[([\w-]+)(?:\s*=\s*["']?([^\]"']+)["']?)?\]/);
  if(attr){if(!node.hasAttribute(attr[1])||(attr[2]!==undefined&&node.getAttribute(attr[1])!==attr[2].trim()))return false;i+=attr[0].length;continue;}
  if(rest.startsWith(':root')){if(node!==node.ownerDocument?.documentElement)return false;i+=5;continue;}
  const tag=rest.match(/^[\w-]+/);if(tag){if(node.tagName.toLowerCase()!==tag[0].toLowerCase())return false;i+=tag[0].length;continue;}
  throw new Error(`Fixture does not implement CSS selector ${source}`);
 }
 return true;
}
function matchesSelector(node,selector){
 return splitOutside(selector,c=>c===',').some(branch=>{
  const parts=splitOutside(branch.replace(/\s*>\s*/g,' > '),c=>/\s/.test(c));
  function at(candidate,index){
   if(!candidate||candidate.nodeType!==1||!matchesCompound(candidate,parts[index]))return false;
   if(index===0)return true;
   if(parts[index-1]==='>')return at(candidate.parentElement,index-2);
   for(let p=candidate.parentElement;p;p=p.parentElement)if(at(p,index-1))return true;
   return false;
  }
  return at(node,parts.length-1);
 });
}
class Events{
 constructor(){this.listeners=new Map();}
 addEventListener(type,fn,options={}){
  const capture=options===true||Boolean(options?.capture),list=this.listeners.get(type)||[];
  if(!list.some(e=>e.fn===fn&&e.capture===capture))list.push({fn,capture,once:Boolean(options?.once)});
  this.listeners.set(type,list);
 }
 removeEventListener(type,fn,options={}){
  const capture=options===true||Boolean(options?.capture);
  this.listeners.set(type,(this.listeners.get(type)||[]).filter(e=>e.fn!==fn||e.capture!==capture));
 }
 notify(type,event,capture=false){
  for(const listener of [...this.listeners.get(type)||[]])if(listener.capture===capture){
   listener.fn.call(this,event);
   if(listener.once)this.removeEventListener(type,listener.fn,capture);
   if(event.immediateStopped)break;
  }
 }
 emit(type,detail={}){const event={type,target:this,...detail};this.notify(type,event,true);this.notify(type,event);return event;}
 get listenerCount(){return [...this.listeners.values()].reduce((n,list)=>n+list.length,0);}
}
function fixture(t,{fine=true,reduced=false,rootKind='document'}={}){
 const frames=new Map(),observers=[],records=[],nodes=[],media=new Map();let serial=0,time=0;
 const doc=new Events(),win=new Events();
 const enqueue=record=>records.push(record);
 const dataName=key=>'data-'+key.replace(/[A-Z]/g,c=>'-'+c.toLowerCase());
 class Element extends Events{
  constructor(tag='div',attrs={}){
   super();this.nodeType=1;this.tagName=tag.toUpperCase();this.ownerDocument=doc;
   this.children=[];this.parentNode=null;this.attrs=new Map();this.rect={left:40,top:60,width:320,height:180};
   this.classList={contains:name=>(this.getAttribute('class')||'').split(/\s+/).includes(name),
    add:(...names)=>this.setAttribute('class',[...new Set((this.getAttribute('class')||'').split(/\s+/).filter(Boolean).concat(names))].join(' ')),
    remove:(...names)=>this.setAttribute('class',(this.getAttribute('class')||'').split(/\s+/).filter(n=>!names.includes(n)).join(' '))};
   this.dataset=new Proxy({}, {get:(_,key)=>this.getAttribute(dataName(key))??undefined,
    set:(_,key,value)=>{this.setAttribute(dataName(key),value);return true;},deleteProperty:(_,key)=>{this.removeAttribute(dataName(key));return true;}});
   const properties=new Map();this.style={setProperty:(k,v)=>properties.set(k,String(v)),getPropertyValue:k=>properties.get(k)||'',removeProperty:k=>{const v=properties.get(k)||'';properties.delete(k);return v;}};
   nodes.push(this);for(const [key,value] of Object.entries(attrs))this.setAttribute(key,value);
  }
  get id(){return this.getAttribute('id')||'';}set id(v){this.setAttribute('id',v);}
  get hidden(){return this.hasAttribute('hidden');}set hidden(v){if(v)this.setAttribute('hidden','');else this.removeAttribute('hidden');}
  get parentElement(){return this.parentNode?.nodeType===1?this.parentNode:null;}
  get isConnected(){return doc.contains(this);}
  getAttribute(name){return this.attrs.get(name)??null;}hasAttribute(name){return this.attrs.has(name);}
  setAttribute(name,value){const oldValue=this.getAttribute(name);this.attrs.set(name,String(value));enqueue({type:'attributes',target:this,attributeName:name,oldValue});}
  removeAttribute(name){if(this.attrs.has(name)){const oldValue=this.getAttribute(name);this.attrs.delete(name);enqueue({type:'attributes',target:this,attributeName:name,oldValue});}}
  append(...children){for(const child of children){child.remove();child.parentNode=this;this.children.push(child);enqueue({type:'childList',target:this,addedNodes:[child],removedNodes:[]});}}
  remove(){if(this.parentNode?.children){const parent=this.parentNode;parent.children=parent.children.filter(c=>c!==this);this.parentNode=null;enqueue({type:'childList',target:parent,addedNodes:[],removedNodes:[this]});}}
  contains(node){return this===node||this.children.some(child=>child.contains(node));}
  matches(selector){return matchesSelector(this,selector);}
  closest(selector){for(let n=this;n;n=n.parentElement)if(n.matches(selector))return n;return null;}
  querySelectorAll(selector){return this.children.flatMap(child=>[...(child.matches(selector)?[child]:[]),...child.querySelectorAll(selector)]);}
  querySelector(selector){return this.querySelectorAll(selector)[0]||null;}
  getBoundingClientRect(){return {...this.rect,right:this.rect.left+this.rect.width,bottom:this.rect.top+this.rect.height,x:this.rect.left,y:this.rect.top};}
 }
 doc.nodeType=9;doc.documentElement=new Element('html');doc.documentElement.parentNode=doc;
 doc.body=new Element('body');doc.documentElement.append(doc.body);doc.defaultView=win;doc.hidden=false;
 Object.defineProperty(doc,'visibilityState',{get:()=>doc.hidden?'hidden':'visible'});
 doc.contains=node=>doc===node||doc.documentElement.contains(node);
 doc.querySelectorAll=selector=>[...(doc.documentElement.matches(selector)?[doc.documentElement]:[]),...doc.documentElement.querySelectorAll(selector)];
 doc.querySelector=selector=>doc.querySelectorAll(selector)[0]||null;
 doc.getElementById=id=>doc.querySelector('#'+id);doc.createElement=tag=>new Element(tag);doc.hasFocus=()=>true;
 const html=doc.documentElement;html.dataset.displayMode='dynamic';
 const route=new Element('main',{id:'route-view'});doc.body.append(route);
 const sections={};for(const id of ['overview','projects','approvals','artifacts','workflows','library','settings','agents','activity']){
  sections[id]=new Element('section',{id:'chapter-'+id,class:'dynamic-chapter stream-layout-'+id});route.append(sections[id]);
 }
 function add(parent,cls,tag='div'){const node=new Element(tag,{class:cls});parent.append(node);return node;}
 const surfaces={};for(const [id,cls] of [['projects','night-project-row'],['approvals','night-review-row'],['artifacts','night-file-ledger-row'],['activity','night-event-trigger']])surfaces[id]=add(add(sections[id],'night-business'),cls);
 const collage=add(sections.overview,'narrative-collage');surfaces.overview=add(add(collage,'panel'),'approval-card');
 const gallery=add(sections.workflows,'workflow-gallery-canvas');surfaces.workflows=add(gallery,'workflow-scene-frame');
 surfaces.library=add(sections.library,'library-atlas-entry','a');surfaces.settings=add(sections.settings,'dynamic-setting-card');
 const agentEntry=add(sections.agents,'night-agent-entry','a');surfaces.agents=add(agentEntry,'night-agent-image');
 const detail=new Element('section',{id:'detail-page'});doc.body.append(detail);
 const excluded=[add(sections.overview,'night-business'),add(sections.workflows,'night-business'),
  add(doc.body,'night-business'),add(detail,'night-business'),agentEntry,add(sections.library,'night-business'),
  add(sections.projects,'library-atlas-entry'),add(sections.agents,'dynamic-setting-card'),
  add(sections.workflows,'night-step','a'),add(sections.workflows,'night-step-point'),
  add(sections.overview,'panel'),add(add(collage,'unrelated-wrapper'),'panel'),
  add(sections.projects,'workflow-scene-frame'),surfaces.projects.parentElement,surfaces.overview.parentElement];
 const preference={fine,reduced};
 function evaluate(query){
  let result=true;
  if(/prefers-reduced-motion\s*:\s*reduce\b/.test(query))result&&=preference.reduced;
  if(/prefers-reduced-motion\s*:\s*no-preference/.test(query))result&&=!preference.reduced;
  if(/(?:any-)?pointer\s*:\s*fine/.test(query)||/(?:any-)?hover\s*:\s*hover/.test(query))result&&=preference.fine;
  if(/(?:any-)?pointer\s*:\s*coarse/.test(query)||/(?:any-)?hover\s*:\s*none/.test(query))result&&=!preference.fine;
  return result;
 }
 win.document=doc;win.Element=Element;win.HTMLElement=Element;
 win.matchMedia=query=>{if(!media.has(query)){const m=new Events();m.media=query;m.matches=evaluate(query);m.addListener=fn=>m.addEventListener('change',fn);m.removeListener=fn=>m.removeEventListener('change',fn);media.set(query,m);}return media.get(query);};
 win.requestAnimationFrame=fn=>{const id=++serial;frames.set(id,fn);return id;};win.cancelAnimationFrame=id=>frames.delete(id);
 win.getComputedStyle=node=>({display:node.hidden?'none':'block',visibility:'visible',getPropertyValue:key=>node.style.getPropertyValue(key)});
 class Observer{
  constructor(fn){this.fn=fn;this.targets=[];this.disconnected=false;observers.push(this);}
  observe(target,options){this.targets.push({target,options});this.disconnected=false;}
  disconnect(){this.disconnected=true;this.targets=[];}
  takeRecords(){return [];}
 }
 win.MutationObserver=Observer;
 const replacements={window:win,document:doc,Element,HTMLElement:Element,MutationObserver:Observer,
  requestAnimationFrame:win.requestAnimationFrame,cancelAnimationFrame:win.cancelAnimationFrame,matchMedia:win.matchMedia};
 const saved=Object.fromEntries(Object.keys(replacements).map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
 for(const [key,value] of Object.entries(replacements))Object.defineProperty(globalThis,key,{value,writable:true,configurable:true});
 let cleanup=()=>{};
 t.after(()=>{cleanup();for(const [key,descriptor] of Object.entries(saved)){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];}});
 records.length=0;cleanup=mountXdrSurfaceLight(rootKind==='document'?doc:route);
 assert.equal(typeof cleanup,'function');
 function mutations(){
  const pending=records.splice(0);
  for(const observer of observers)if(!observer.disconnected){
   const matching=pending.filter(record=>observer.targets.some(({target,options})=>(record.target===target||(options.subtree&&target.contains(record.target)))&&
    (record.type==='attributes'?options.attributes&&(!options.attributeFilter||options.attributeFilter.includes(record.attributeName)):options.childList)));
   if(matching.length)observer.fn(matching,observer);
  }
 }
 function dispatch(target,type,detail={}){
  const path=[];for(let n=target;n;n=n.parentNode)path.push(n);if(path.includes(doc))path.push(win);
  const event={type,target,currentTarget:null,pointerType:'mouse',isPrimary:true,clientX:110,clientY:100,relatedTarget:null,
   bubbles:true,cancelable:true,defaultPrevented:false,stopped:false,immediateStopped:false,
   preventDefault(){this.defaultPrevented=true;},stopPropagation(){this.stopped=true;},stopImmediatePropagation(){this.stopped=true;this.immediateStopped=true;},
   composedPath:()=>path,...detail};
  for(const n of [...path].reverse()){event.currentTarget=n;n.notify(type,event,true);if(event.stopped)break;}
  if(!event.stopped)for(const n of path){event.currentTarget=n;n.notify(type,event);if(event.stopped||!event.bubbles)break;}
  return event;
 }
 function paint(dt=1000/60){const batch=[...frames.values()];frames.clear();time+=dt;for(const fn of batch)fn(time);}
 function settle(limit=160){let count=0;while(frames.size&&count<limit){assert.equal(frames.size,1,'At most one light RAF may be scheduled');paint();count++;}assert.equal(frames.size,0,'Light must converge and stop requesting frames');return count;}
 function setMedia(values){Object.assign(preference,values);for(const m of media.values()){const matches=evaluate(m.media);if(matches!==m.matches){m.matches=matches;m.emit('change',{matches,media:m.media});}}}
 const active=()=>nodes.filter(node=>node.dataset.xdrLightActive==='true');
 const point=node=>['x','y'].map(axis=>{const value=node.style.getPropertyValue('--xdr-light-'+axis);assert.match(value,/^-?\d+(?:\.\d+)?px$/);return Number.parseFloat(value);});
 return {doc,win,html,route,sections,surfaces,agentEntry,excluded,nodes,frames,observers,media,add,dispatch,paint,settle,mutations,setMedia,active,point,cleanup};
}
function assertActive(h,expected){assert.deepEqual(h.active().map(node=>h.nodes.indexOf(node)),expected.map(node=>h.nodes.indexOf(node)),'Unexpected active surfaces');}
function assertInactive(h){assertActive(h,[]);assert.equal(h.frames.size,0,'Inactive light must not leave a RAF loop running');}
function activate(h,target=h.surfaces.projects){h.dispatch(target,'pointermove');h.settle();assertActive(h,[target]);}

test('mount is idle, then primary mouse movement writes local pixel coordinates without blocking controls',t=>{
 const h=fixture(t);assertInactive(h);
 const button=h.add(h.surfaces.projects,'outline-button','button');let clicks=0;button.addEventListener('click',()=>clicks++);
 const beforeRect={...h.surfaces.projects.rect};
 const move=h.dispatch(button,'pointermove',{clientX:131,clientY:113});h.settle();
 assertActive(h,[h.surfaces.projects]);
 const [x,y]=h.point(h.surfaces.projects);assert.ok(Math.abs(x-91)<=.25);assert.ok(Math.abs(y-53)<=.25);
 const click=h.dispatch(button,'click');assert.equal(clicks,1);
 assert.equal(move.defaultPrevented,false);assert.equal(move.stopped,false);assert.equal(click.defaultPrevented,false);assert.equal(click.stopped,false);
 assert.deepEqual(h.surfaces.projects.rect,beforeRect);
});

test('rapid pointer updates coalesce and ease toward the newest position, then RAF stops',t=>{
 const h=fixture(t);activate(h);const surface=h.surfaces.projects;
 const start=h.point(surface);
 for(let i=0;i<60;i++){h.dispatch(surface,'pointermove',{clientX:180+i,clientY:130+i});assert.ok(h.frames.size<=1);}
 assert.equal(h.frames.size,1);assert.deepEqual(h.point(surface),start,'Position updates belong to the next frame');
 h.paint();const middle=h.point(surface),destination=[199,129];
 for(let i=0;i<2;i++)assert.ok(middle[i]>start[i]&&middle[i]<destination[i],'Light should ease, not jump or overshoot');
 const count=h.settle();assert.ok(count>0&&count<100);
 const end=h.point(surface);for(let i=0;i<2;i++)assert.ok(Math.abs(end[i]-destination[i])<=.25);
 h.paint();assert.equal(h.frames.size,0);assert.deepEqual(h.point(surface),end);
});

for(const name of ['overview','projects','approvals','artifacts','workflows','activity','library','settings','agents'])test(`delegation activates only the intended ${name} surface`,t=>{
 const h=fixture(t);const child=h.add(h.surfaces[name],'content');h.dispatch(child,'pointermove');h.settle();
 assertActive(h,[h.surfaces[name]]);
});

test('similarly named elements outside the allowed chapter scopes never activate',t=>{
 const h=fixture(t);for(const target of h.excluded){h.dispatch(target,'pointermove');h.settle();assertInactive(h);}
});

test('nested eligible cards light only their nearest surface and switching clears the previous one',t=>{
 const h=fixture(t),outer=h.surfaces.projects,nested=h.add(outer,'night-project-row'),button=h.add(nested,'action','button');
 h.dispatch(button,'pointermove');h.settle();assertActive(h,[nested]);
 h.dispatch(h.surfaces.approvals,'pointermove');h.settle();assertActive(h,[h.surfaces.approvals]);
});

test('newly rendered surfaces work through delegation without remounting',t=>{
 const h=fixture(t,{rootKind:'element'});h.surfaces.projects.remove();
 const replacement=h.add(h.sections.projects,'night-project-row');const child=h.add(replacement,'new-control','button');
 h.dispatch(child,'pointermove',{clientX:150,clientY:140});h.settle();
 assertActive(h,[replacement]);assert.deepEqual(h.point(replacement),[110,80]);
});

for(const input of [{pointerType:'touch'},{pointerType:'pen'},{pointerType:'mouse',isPrimary:false}])test(`${input.pointerType}${input.isPrimary===false?' non-primary':''} input does not start surface light`,t=>{
 const h=fixture(t);h.dispatch(h.surfaces.projects,'pointermove',input);h.settle();assertInactive(h);
});

test('pointerout within the same surface preserves light; leaving cancels pending frames',t=>{
 const h=fixture(t),a=h.add(h.surfaces.projects,'one'),b=h.add(h.surfaces.projects,'two');activate(h);
 h.dispatch(a,'pointerout',{relatedTarget:b});assertActive(h,[h.surfaces.projects]);
 h.dispatch(b,'pointermove',{clientX:240,clientY:170});assert.equal(h.frames.size,1);
 h.dispatch(b,'pointerout',{relatedTarget:h.doc.body});assertInactive(h);h.paint();assertInactive(h);
});

for(const [name,block,restore] of [
 ['system reduced motion',h=>h.setMedia({reduced:true}),h=>h.setMedia({reduced:false})],
 ['app reduced motion',h=>{h.html.dataset.reducedMotion='true';h.mutations();},h=>{delete h.html.dataset.reducedMotion;h.mutations();}],
 ['fine hover loss',h=>h.setMedia({fine:false}),h=>h.setMedia({fine:true})],
 ['document visibility',h=>{h.doc.hidden=true;h.doc.emit('visibilitychange');},h=>{h.doc.hidden=false;h.doc.emit('visibilitychange');}],
 ['static display mode',h=>{h.html.dataset.displayMode='static';h.mutations();},h=>{h.html.dataset.displayMode='dynamic';h.mutations();}],
 ['detail page',h=>{h.html.dataset.detailPage='true';h.mutations();},h=>{delete h.html.dataset.detailPage;h.mutations();}],
 ['inspector',h=>{h.html.dataset.inspectorOpen='true';h.mutations();},h=>{delete h.html.dataset.inspectorOpen;h.mutations();}],
 ['hidden route',h=>{h.route.hidden=true;h.mutations();},h=>{h.route.hidden=false;h.mutations();}]
])test(`${name} cancels active interpolation, blocks input, and permits a fresh hover after restoration`,t=>{
 const h=fixture(t);activate(h);h.dispatch(h.surfaces.projects,'pointermove',{clientX:260,clientY:190});assert.equal(h.frames.size,1);
 block(h);assertInactive(h);h.dispatch(h.surfaces.projects,'pointermove');h.settle();assertInactive(h);
 restore(h);assertInactive(h);activate(h);
});

for(const options of [{reduced:true},{fine:false}])test(`an initially ${options.reduced?'reduced-motion':'coarse/no-hover'} environment starts and stays idle`,t=>{
 const h=fixture(t,options);assertInactive(h);h.dispatch(h.surfaces.projects,'pointermove');h.settle();assertInactive(h);
});

test('an open native modal blocks new light even without an inspector flag',t=>{
 const h=fixture(t),dialog=h.add(h.doc.body,'native-modal','dialog');dialog.setAttribute('open','');
 h.dispatch(h.surfaces.projects,'pointermove');h.settle();assertInactive(h);
 dialog.removeAttribute('open');activate(h);
});

test('pointer cancellation hides active light without interfering with the event',t=>{
 const h=fixture(t);activate(h);h.dispatch(h.surfaces.projects,'pointermove',{clientX:250,clientY:190});
 const event=h.dispatch(h.surfaces.projects,'pointercancel');assertInactive(h);assert.equal(event.defaultPrevented,false);
});

for(const type of ['blur','pagehide','scroll'])test(`${type} clears the current light and cancels pending work`,t=>{
 const h=fixture(t);activate(h);h.dispatch(h.surfaces.projects,'pointermove',{clientX:250,clientY:190});assert.equal(h.frames.size,1);
 h.win.emit(type);assertInactive(h);h.paint();assertInactive(h);
});

test('cleanup is idempotent and removes listeners, observers, active state and all scheduled work',t=>{
 const h=fixture(t);activate(h);h.dispatch(h.surfaces.projects,'pointermove',{clientX:270,clientY:180});assert.equal(h.frames.size,1);
 h.cleanup();h.cleanup();assertInactive(h);
 for(const target of [h.doc,h.win,...h.nodes,...h.media.values()])assert.equal(target.listenerCount,0,'Effect listener leaked');
 assert.ok(h.observers.every(observer=>observer.disconnected),'Observer leaked');
 h.dispatch(h.surfaces.projects,'pointermove');h.setMedia({reduced:true});h.mutations();h.paint();assertInactive(h);
});

test('surface reflection has the same travel time at 60Hz and 120Hz',t=>{
 const a=fixture(t);a.dispatch(a.surfaces.projects,'pointermove',{clientX:100});a.dispatch(a.surfaces.projects,'pointermove',{clientX:260});a.paint();a.paint(1000/60);const sixty=a.point(a.surfaces.projects);
 const b=fixture(t);b.dispatch(b.surfaces.projects,'pointermove',{clientX:100});b.dispatch(b.surfaces.projects,'pointermove',{clientX:260});b.paint();b.paint(1000/120);b.paint(1000/120);const oneTwenty=b.point(b.surfaces.projects);
 assert.ok(Math.abs(sixty[0]-oneTwenty[0])<.02);assert.ok(Math.abs(sixty[1]-oneTwenty[1])<.02);
 a.settle();b.settle();
});
