import test from 'node:test';
import assert from 'node:assert/strict';
import {mountNarrativeMotion} from '../../public/js/narrative-motion.js';

class Events{
 constructor(){this.listeners=new Map();}
 addEventListener(type,fn){if(!this.listeners.has(type))this.listeners.set(type,new Set());this.listeners.get(type).add(fn);}
 removeEventListener(type,fn){this.listeners.get(type)?.delete(fn);}
 emit(type,event={}){for(const fn of this.listeners.get(type)||[])fn(event);}
 get listenerCount(){return [...this.listeners.values()].reduce((sum,set)=>sum+set.size,0);}
}
function fixture(t,{systemReduced=false,appReduced=false,coarse=false,initialScroll=0,groupDemo=false,secondDemoTop=1080}={}){
 const writes=[],observers=[],frames=new Map(),callbacks=new Set();let reads=0,frameId=0,requested=false,now=0,requests=0;
 const win=new Events(),doc=new Events(),root=new Events(),reduce=new Events(),pointer=new Events();
 reduce.matches=systemReduced;pointer.matches=coarse;
 const html={dataset:{displayMode:'dynamic',...(appReduced?{reducedMotion:'true'}:{})}};
 doc.documentElement=html;doc.hidden=false;doc.defaultView=win;root.ownerDocument=doc;
 const styleFor=node=>{const values=new Map();return {
  setProperty(name,value){values.set(name,String(value));writes.push({node,name,value:String(value)});},
  getPropertyValue:name=>values.get(name)||''
 };};
 const makeNode=(kind,text,top,height)=>{
  const node={kind,dataset:{},offsetTop:top,offsetParent:null,children:[],closest:()=>null};
  Object.defineProperty(node,'offsetHeight',{get(){reads++;return height;}});
  Object.defineProperty(node,'textContent',{get:()=>text,set(){throw Error('Motion must not rewrite or split whole-line text');}});
  node.style=styleFor(node);return node;
 };
 const chapter=makeNode('chapter','',0,2800);chapter.dataset.chapter='approvals';
 const descriptors=[
  ['statement','让每一个想法成为完整的一行',900],
  ['demo','YOUR',900],
  ['demo','DECISION',secondDemoTop],
  ['backtype','NOOR',900],
  ['chapter-word','NOOR / A SPACE FOR IDEAS',900]
 ];
 const demoParent={kind:'demo-english'};
 const lines=descriptors.map(([kind,text,top])=>{
  const line=makeNode(kind,text,top,72);
  line.parentElement=groupDemo&&kind==='demo'?demoParent:null;
  const emphasis=makeNode('emphasis','完整的强调词组',0,0);
  line.children=Object.freeze([emphasis]);line.childNodes=Object.freeze([{nodeType:3,textContent:text},emphasis]);
  return line;
 });
 const selectors={
  '[data-statement-line]':'statement',
  '.demo-english > span':'demo',
  '.narrative-backtype > .chapter-hero-title':'backtype',
  '.narrative-chapter-word.chapter-hero-title':'chapter-word'
 };
 root.querySelectorAll=selector=>{
  if(selector==='.dynamic-chapter')return [chapter];
  const kinds=selector.split(',').map(part=>{
   const canonical=part.trim().replace(/\s*>\s*/g,' > ');
   assert.ok(selectors[canonical],`Unexpected title query: ${canonical}`);return selectors[canonical];
  });
  return lines.filter(line=>kinds.includes(line.kind));
 };
 root.querySelector=()=>null;
 class Observer{
  constructor(fn){this.fn=fn;this.targets=[];this.disconnected=false;observers.push(this);}
  observe(target,options={}){this.targets.push({target,options});}
  disconnect(){this.disconnected=true;this.targets=[];}
 }
 Object.assign(win,{innerHeight:800,scrollY:initialScroll,ResizeObserver:Observer,MutationObserver:Observer,
  matchMedia:query=>query.includes('prefers-reduced-motion')?reduce:pointer,
  requestAnimationFrame:fn=>{const id=++frameId;frames.set(id,fn);return id;},cancelAnimationFrame:id=>frames.delete(id)});
 const replacements={window:win,document:doc,performance:{now:()=>now},MutationObserver:Observer,ResizeObserver:Observer,
  requestAnimationFrame:win.requestAnimationFrame,cancelAnimationFrame:win.cancelAnimationFrame};
 const saved=Object.fromEntries(Object.keys(replacements).map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
 for(const [key,value] of Object.entries(replacements))Object.defineProperty(globalThis,key,{value,writable:true,configurable:true});
 let cleanup=()=>{};
 t.after(()=>{cleanup();for(const [key,descriptor] of Object.entries(saved)){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];}});
 const clock={request(){requested=true;requests++;},subscribe(fn){callbacks.add(fn);return()=>callbacks.delete(fn);}};
 const chapters=[];cleanup=mountNarrativeMotion(root,id=>chapters.push(id),clock);
 function tick(ms=0){now+=ms;if(requested){requested=false;for(const fn of callbacks)fn();}}
 function scrollTo(y,{settle=true}={}){win.scrollY=y;clock.request();tick();if(settle&&requested)tick(1200);}
 function setSystemReduced(value){reduce.matches=value;reduce.emit('change',{matches:value});tick();}
 function setAppReduced(value){
  if(value)html.dataset.reducedMotion='true';else delete html.dataset.reducedMotion;
  for(const observer of observers)if(!observer.disconnected&&observer.targets.some(({target,options})=>target===html&&options.attributes&&options.attributeFilter.includes('data-reduced-motion')))
   observer.fn([{type:'attributes',target:html,attributeName:'data-reduced-motion'}],observer);
  tick();
 }
 const light=line=>{const raw=line.style.getPropertyValue('--line-light');assert.notEqual(raw,'',`${line.kind} must participate in whole-line light`);return Number(raw);};
 return {root,doc,win,html,lines,chapter,writes,observers,frames,callbacks,reduce,pointer,clock,chapters,cleanup,tick,scrollTo,setSystemReduced,setAppReduced,light,reads:()=>reads,pending:()=>requested,requests:()=>requests};
}

test('statement lines, English spans and both overview hero title forms all receive one light value',t=>{
 const h=fixture(t);
 for(const line of h.lines){assert.equal(h.light(line),0);assert.equal(h.writes.filter(write=>write.node===line&&write.name==='--line-light').length,1);}
 assert.equal(h.callbacks.size,1,'Use the shared clock subscription');assert.equal(h.frames.size,0,'No additional title RAF loop');
});

for(const kind of ['statement','demo','backtype','chapter-word'])test(`${kind} whole-line light progresses through intermediate values and reaches one on scroll`,t=>{
 const h=fixture(t),line=h.lines.find(node=>node.kind===kind);
 const text=line.textContent,children=line.children,childNodes=line.childNodes;
 assert.equal(h.light(line),0);
 h.scrollTo(line.offsetTop-600);const first=h.light(line);assert.ok(first>0&&first<1);
 h.scrollTo(line.offsetTop-500);const second=h.light(line);assert.ok(second>first&&second<1);
 h.scrollTo(line.offsetTop-400);assert.equal(h.light(line),1);
 assert.equal(line.textContent,text);assert.equal(line.children,children);assert.equal(line.childNodes,childNodes);
 assert.equal(h.writes.filter(write=>children.includes(write.node)).length,0,'Nested emphasis must inherit; never animate words or characters');
 const lineWrites=h.writes.filter(write=>write.node===line);assert.ok(lineWrites.every(write=>write.name==='--line-light'));
});

test('vertically separated title lines illuminate separately without remeasuring on each scroll frame',t=>{
 const h=fixture(t),[first,second]=h.lines.filter(line=>line.kind==='demo'),reads=h.reads();
 h.scrollTo(220);assert.ok(h.light(first)>0&&h.light(first)<1);assert.equal(h.light(second),0);
 h.scrollTo(500);assert.equal(h.light(first),1);assert.ok(h.light(second)>0&&h.light(second)<1);
 h.scrollTo(700);assert.equal(h.light(second),1);assert.equal(h.reads(),reads,'Scroll uses cached untransformed layout geometry');
});

for(const source of ['system','app'])test(`${source} reduced motion fixes every complete line at one and responds to preference changes`,t=>{
 const h=fixture(t,{systemReduced:source==='system',appReduced:source==='app'});
 const set=source==='system'?h.setSystemReduced:h.setAppReduced;
 for(const line of h.lines)assert.equal(h.light(line),1);
 h.scrollTo(150);for(const line of h.lines)assert.equal(h.light(line),1);assert.equal(h.pending(),false,'Reduced motion must not request an arrival loop');
 h.scrollTo(0);set(false);for(const line of h.lines)assert.equal(h.light(line),0);
 h.scrollTo(350);assert.ok(h.lines.some(line=>h.light(line)>0&&h.light(line)<1));
 set(true);for(const line of h.lines)assert.equal(h.light(line),1);assert.equal(h.pending(),false);
 h.scrollTo(0);for(const line of h.lines)assert.equal(h.light(line),1);
});

test('coarse pointers retain whole-line illumination while geometry-heavy motion is quiet',t=>{
 const h=fixture(t,{coarse:true});assert.equal(h.light(h.lines[0]),0);
 h.scrollTo(350);assert.ok(h.light(h.lines[0])>0&&h.light(h.lines[0])<1);
 h.scrollTo(600);assert.equal(h.light(h.lines[0]),1);
});

test('cleanup releases the shared clock, observers and listeners; later scroll or preference events cannot write',t=>{
 const h=fixture(t);h.scrollTo(350);const count=h.writes.length;
 h.cleanup();assert.equal(h.callbacks.size,0);assert.equal(h.frames.size,0);
 assert.ok(h.observers.every(observer=>observer.disconnected));
 for(const target of [h.root,h.doc,h.win,h.reduce,h.pointer])assert.equal(target.listenerCount,0);
 h.scrollTo(800);h.setSystemReduced(true);h.setAppReduced(true);h.win.emit('resize');h.doc.emit('visibilitychange');h.tick();
 assert.equal(h.writes.length,count);
});

for(const kind of ['demo','backtype','chapter-word'])test(`${kind} title entered directly at a deep link starts dim, brightens over 900ms and then stops requesting frames`,t=>{
 const h=fixture(t,{initialScroll:500}),line=h.lines.find(node=>node.kind===kind);
 assert.equal(h.light(line),.12,'Arrival must start dim even when scroll geometry would already be fully lit');
 assert.equal(h.pending(),true);
 h.tick(450);const midway=h.light(line);assert.ok(midway>.12&&midway<1);assert.equal(h.pending(),true);
 h.tick(450);assert.equal(h.light(line),1);assert.equal(h.pending(),false,'All visible lines have settled; no perpetual ticker requests');
 const count=h.writes.length,requests=h.requests();h.tick(5000);assert.equal(h.writes.length,count);assert.equal(h.requests(),requests);
});

test('leaving and reentering the viewport restarts complete-line arrival without changing its text',t=>{
 const h=fixture(t,{initialScroll:500}),line=h.lines[0],text=line.textContent;h.tick(900);assert.equal(h.light(line),1);
 h.scrollTo(0,{settle:false});assert.equal(h.pending(),false);
 h.scrollTo(500,{settle:false});assert.equal(h.light(line),.12);assert.equal(h.pending(),true);
 h.tick(900);assert.equal(h.light(line),1);assert.equal(h.pending(),false);assert.equal(line.textContent,text);
});

for(const source of ['system','app'])test(`${source} reduced motion cancels a pending title arrival immediately`,t=>{
 const h=fixture(t,{initialScroll:500});assert.equal(h.pending(),true);
 if(source==='system')h.setSystemReduced(true);else h.setAppReduced(true);
 for(const line of h.lines)assert.equal(h.light(line),1);assert.equal(h.pending(),false);
 const count=h.writes.length;h.tick(900);assert.equal(h.writes.length,count);
});

test('cleanup during arrival removes its clock subscriber before a queued frame can paint',t=>{
 const h=fixture(t,{initialScroll:500});assert.equal(h.pending(),true);const count=h.writes.length;
 h.cleanup();assert.equal(h.callbacks.size,0);h.tick(450);h.tick(450);assert.equal(h.writes.length,count);assert.equal(h.frames.size,0);
});


test('two visual rows of one title start 160ms apart and settle at 900ms and 1060ms',t=>{
 const h=fixture(t,{initialScroll:700,groupDemo:true}),[first,second]=h.lines.filter(line=>line.kind==='demo');
 assert.equal(first.parentElement,second.parentElement);assert.notEqual(first.offsetTop,second.offsetTop);
 assert.deepEqual([h.light(first),h.light(second)],[.12,.12]);assert.equal(h.pending(),true);
 h.tick(159);assert.ok(h.light(first)>.12);assert.equal(h.light(second),.12,'The second visual row must wait for its delay');
 h.tick(1);assert.equal(h.light(second),.12,'The second visual row starts at 160ms');
 h.tick(290);assert.ok(h.light(first)>h.light(second));assert.ok(h.light(second)>.12&&h.light(first)<1);
 h.tick(450);assert.equal(h.light(first),1);assert.ok(h.light(second)>.12&&h.light(second)<1);assert.equal(h.pending(),true);
 h.tick(160);assert.deepEqual([h.light(first),h.light(second)],[1,1]);assert.equal(h.pending(),false);
 const writes=h.writes.length,requests=h.requests();h.tick(5000);assert.equal(h.writes.length,writes);assert.equal(h.requests(),requests);
});

for(const secondDemoTop of [900,902])test(`title spans on the same visual row (${secondDemoTop-900}px top difference) share one light phase`,t=>{
 const h=fixture(t,{initialScroll:700,groupDemo:true,secondDemoTop}),[first,second]=h.lines.filter(line=>line.kind==='demo');
 assert.equal(first.parentElement,second.parentElement);assert.deepEqual([h.light(first),h.light(second)],[.12,.12]);
 h.tick(450);assert.ok(h.light(first)>.12&&h.light(first)<1);assert.equal(h.light(first),h.light(second));
 h.tick(450);assert.deepEqual([h.light(first),h.light(second)],[1,1]);assert.equal(h.pending(),false);
 const writes=h.writes.length;h.tick(160);assert.equal(h.writes.length,writes);
});
