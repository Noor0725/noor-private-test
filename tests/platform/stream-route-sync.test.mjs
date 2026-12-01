import test from 'node:test';
import assert from 'node:assert/strict';

let fixtureId=0;
// Run the actual stream, navigation and motion mounts against a tiny in-memory
// document/history/animation clock. No browser or application writes are used.
async function fixture({hash='#/activity',saved={}}={}){
 const stream=await import(`../../public/js/dynamic-stream.js?route-fixture=${++fixtureId}`);
 const globals=['window','document','location','history','localStorage','MutationObserver','ResizeObserver','requestAnimationFrame','cancelAnimationFrame','matchMedia','innerHeight','addEventListener','removeEventListener'];
 const previous=new Map(globals.map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
 const target=()=>{
  const listeners=new Map(),attrs=new Map(),classes=new Set();
  const node={listeners,attrs,nodeType:1,classList:{contains:n=>classes.has(n),add:n=>classes.add(n),remove:n=>classes.delete(n)},dataset:{},style:{setProperty(){}},textContent:'',
   addEventListener(type,fn){if(!listeners.has(type))listeners.set(type,new Set());listeners.get(type).add(fn);},
   removeEventListener(type,fn){listeners.get(type)?.delete(fn);},
   dispatchEvent(event){node.emit(event.type,{detail:event.detail});return true;},
   emit(type,extra={}){for(const fn of [...(listeners.get(type)||[])])fn({target:node,preventDefault(){},...extra});},
   setAttribute(k,v){attrs.set(k,v);},removeAttribute(k){attrs.delete(k);},hasAttribute(k){return attrs.has(k);},
   querySelector(){return null;},querySelectorAll(){return [];},matches(){return false;},contains(n){return n===node;},closest(){return null;}};
  return node;
 };
 let serial=0,scrollY=0,renderCount=0,historyLength=1;
 const frames=new Map(),timers=new Map(),replacements=[],scrolls=[];
 const win=target(),doc=target(),root=target(),nav=target(),menu=target(),toggle=target(),label=target(),error=target();
 const loc={hash,pathname:'/',search:'?display=dynamic&keep=1'},historyState={preserved:'history-state'};
 const history={state:historyState,replaceState(state,_title,next){assert.equal(state,historyState);this.state=state;const url=new URL(next,'http://localhost');assert.equal(url.search,'?display=dynamic&keep=1');loc.hash=url.hash;replacements.push(next);},pushState(state,_title,next){assert.equal(state,historyState);historyLength++;const url=new URL(next,'http://localhost');assert.equal(url.search,'?display=dynamic&keep=1');loc.hash=url.hash;}};
 const raf=fn=>{const id=++serial;frames.set(id,fn);return id;},caf=id=>frames.delete(id);
 // Route/context tests use native touch scrolling. The desktop inertia engine
 // and its lifecycle are covered by dynamic-scroll.test.mjs.
 const media=query=>Object.assign(target(),{matches:query==='(pointer: coarse)'});
 Object.assign(win,{CustomEvent,innerHeight:800,matchMedia:media,requestAnimationFrame:raf,cancelAnimationFrame:caf,
  setTimeout:fn=>{const id=++serial;timers.set(id,fn);return id;},clearTimeout:id=>timers.delete(id),
  scrollTo({top}){scrollY=top;scrolls.push(top);win.emit('scroll');},
  scrollBy(_x,dy){scrollY+=dy;scrolls.push(scrollY);win.emit('scroll');}});
 Object.defineProperty(win,'scrollY',{get:()=>scrollY});
 doc.defaultView=win;doc.documentElement={scrollHeight:9000,dataset:{displayMode:'dynamic',reducedMotion:'false'},style:{}};doc.hidden=false;root.ownerDocument=doc;
 const sections=stream.chapters.map(([id],i)=>{
  const section=target(),heading=target(),body=target(),field=target();
  section.id='chapter-'+id;section.dataset.chapter=id;
  section.getBoundingClientRect=()=>({top:i*1000-scrollY,bottom:(i+1)*1000-scrollY,height:1000});
  section.scrollIntoView=()=>win.scrollTo({top:i*1000});body.scrollIntoView=()=>win.scrollTo({top:i*1000+200});
  heading.focus=()=>{doc.activeElement=heading;root.emit('focusin',{target:heading});};
  heading.closest=selector=>selector==='.dynamic-chapter'?section:null;
  section.querySelector=selector=>selector===`#stream-title-${id}`?heading:selector==='.stream-chapter-body'||selector.startsWith('.night-review-detail')?body:null;
  Object.assign(field,{id:'',name:'q',type:'text',value:`unsaved-${id}`,form:{dataset:{filter:id}},checked:false});
  field.closest=selector=>selector==='.dynamic-chapter'?section:null;
  section.querySelectorAll=selector=>selector==='input:not([type=file]),textarea,select'?[field]:[];
  return Object.assign(section,{heading,body,field});
 });
 const buttons=stream.chapters.map(([id])=>{const b=target();b.dataset.streamJump=id;b.closest=()=>b;return b;});
 toggle.closest=()=>toggle;toggle.focus=()=>{doc.activeElement=toggle;};label.textContent='总览';menu.hidden=true;
 nav.ownerDocument=doc;nav.contains=n=>n===toggle||buttons.includes(n);
 nav.querySelector=s=>({'#stream-menu':menu,'[data-stream-menu]':toggle,'[data-stream-current]':label,'.stream-nav-error':error})[s]||null;
 menu.querySelectorAll=()=>buttons;menu.contains=n=>buttons.includes(n);
 root.querySelector=s=>s==='.stream-nav'?nav:s.startsWith('[data-chapter=')?sections.find(x=>s===`[data-chapter="${x.dataset.chapter}"]`)||null:null;
 root.querySelectorAll=s=>s==='.dynamic-chapter'?sections:[];
 doc.querySelector=s=>s==='#route-view'?root:null;
 doc.getElementById=id=>sections.find(s=>s.id===id)||null;
 doc.querySelectorAll=s=>s==='.dynamic-chapter'?sections:s.startsWith('.dynamic-chapter input')?sections.map(x=>x.field):[];
 class Observer{observe(){}disconnect(){}}
 const values={window:win,document:doc,location:loc,history,localStorage:{getItem:key=>key==='noor.display-mode.v1'?'dynamic':null},MutationObserver:Observer,ResizeObserver:Observer,requestAnimationFrame:raf,cancelAnimationFrame:caf,matchMedia:media,innerHeight:800,addEventListener:win.addEventListener.bind(win),removeEventListener:win.removeEventListener.bind(win)};
 for(const [key,value] of Object.entries(values))Object.defineProperty(globalThis,key,{value,writable:true,configurable:true});
 const overview=()=>({c:{pending:0,projects:0,blocked:0,files:0},approvals:'',projects:'',agents:'',files:'',activity:''});
 function remember(id,{path=[id],q={}}={}){
  stream.streamMarkup({},path,new URLSearchParams(q),()=>'',overview);
  sections.find(x=>x.dataset.chapter===id).dataset.context=encodeURIComponent(path.join('/')+'?'+new URLSearchParams(q));
 }
 for(const [id] of stream.chapters)remember(id,saved[id]);
 const renderRoute=()=>{const [p,q='']=loc.hash.slice(2).split('?');remember(p.split('/')[0],{path:p.split('/'),q:new URLSearchParams(q)});};
 renderRoute();
 const mount=(ready=true)=>stream.mountStream(()=>{renderCount++;},ready,{ticker:null,mountStory:()=>()=>{}});
 let elapsed=0;const paint=()=>{elapsed+=1000;const next=[...frames.values()];frames.clear();next.forEach(fn=>fn(elapsed));};
 const move=id=>{scrollY=stream.chapters.findIndex(([key])=>key===id)*1000;win.emit('scroll');paint();};
 const cleanup=()=>{stream.captureStream();for(const [key,descriptor] of previous){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];}};
 return {stream,win,doc,root,nav,buttons,toggle,menu,sections,loc,replacements,scrolls,historyState,mount,paint,move,cleanup,
  renderRoute,remember,historyLength:()=>historyLength,renderCount:()=>renderCount,scrollY:()=>scrollY,chapterTop:id=>stream.chapters.findIndex(([key])=>key===id)*1000,
  pendingFrames:()=>[...frames.values()],navigate(next){loc.hash=next;historyLength++;}};
}

test('initial deep link survives synchronous motion setup and is restored before observing the viewport',async()=>{
 const hash='#/library?view=files&type=text&selected=source-a&version=v2&page=2&q=moon';
 const f=await fixture({hash});try{
  f.mount();assert.equal(f.loc.hash,hash);assert.deepEqual(f.replacements,[]);assert.equal(f.scrollY(),0);
  f.paint();assert.equal(f.scrollY(),f.chapterTop('library'));assert.equal(f.nav.dataset.navChapter,'library');
  assert.equal(f.loc.hash,hash);assert.deepEqual(f.replacements,[]);assert.equal(f.renderCount(),0);
 }finally{f.cleanup();}
});

test('an audit refresh restores the visible timeline before the next paint',async()=>{
 const f=await fixture();
 try{
  f.mount();f.paint();
  let pageTop=f.scrollY()+190;
  const timeline={getBoundingClientRect(){const top=pageTop-f.scrollY();return {top,bottom:top+278};}};
  for(const node of [f.doc,f.root]){
   const query=node.querySelector;
   node.querySelector=selector=>selector==='.activity-timeline'?timeline:query(selector);
  }
  f.stream.captureStream();
  pageTop+=1107;
  f.renderRoute();f.mount();
  assert.equal(timeline.getBoundingClientRect().top,190);
  f.paint();
  assert.equal(timeline.getBoundingClientRect().top,190);
  assert.equal(f.loc.hash,'#/activity');
 }finally{f.cleanup();}
});

test('loading chapters start presentation and restore their deep link before data is ready',async()=>{
 const hash='#/agents';
 const f=await fixture({hash});try{
  f.mount(false);
  assert.ok(f.pendingFrames().length>0);f.paint();
  assert.equal(f.scrollY(),f.chapterTop('agents'));assert.equal(f.nav.dataset.navChapter,'agents');
  assert.equal(f.loc.hash,hash);assert.deepEqual(f.replacements,[]);
  f.stream.captureStream();f.renderRoute();f.mount(true);f.paint();
  assert.equal(f.scrollY(),f.chapterTop('agents'));assert.equal(f.nav.dataset.navChapter,'agents');
  assert.equal(f.loc.hash,hash);assert.deepEqual(f.replacements,[]);assert.equal(f.renderCount(),0);
 }finally{f.cleanup();}
});

test('passive scrolling preserves complete chapter contexts, draft nodes, history state and entry count',async()=>{
 const library={view:'files',type:'text',project:'project-a',q:'未保存关键词',page:'2',selected:'source-a',version:'v2'};
 const f=await fixture({saved:{library:{q:library},projects:{path:['projects','project-a'],q:{tab:'files',category:'软件开发',q:'keep'}}}});try{
  f.mount();f.paint();
  const field=f.sections.find(s=>s.dataset.chapter==='library').field;field.value='draft still here';
  const length=f.historyLength();f.move('library');
  assert.equal(f.loc.hash,'#/library?'+new URLSearchParams(library));assert.equal(f.nav.dataset.navChapter,'library');
  assert.equal(f.historyLength(),length);assert.equal(f.renderCount(),0);assert.equal(field.value,'draft still here');
  assert.equal(f.sections.find(s=>s.dataset.chapter==='library').field,field);
  const writes=f.replacements.length;f.win.emit('scroll');f.paint();assert.equal(f.replacements.length,writes);
  f.move('projects');assert.equal(f.loc.hash,'#/projects/project-a?tab=files&category='+encodeURIComponent('软件开发')+'&q=keep');
  f.move('library');assert.equal(f.loc.hash,'#/library?'+new URLSearchParams(library));
 }finally{f.cleanup();}
});

test('pending record navigation is never overwritten and the rendered record keeps its own context',async()=>{
 const f=await fixture({hash:'#/library?type=text&selected=a&version=a1'});try{
  f.mount();f.paint();
  const next='#/library?type=text&selected=b&version=b2';f.navigate(next);f.move('activity');
  assert.equal(f.loc.hash,next);assert.deepEqual(f.replacements,[]);
  f.stream.captureStream();f.renderRoute();f.mount();f.paint();
  assert.equal(f.scrollY(),f.chapterTop('library')+200);assert.equal(f.loc.hash,next);
  f.move('activity');f.move('library');assert.equal(f.loc.hash,next);
  const back='#/library?type=text';f.navigate(back);f.stream.captureStream();f.renderRoute();f.mount();f.paint();
  assert.equal(f.loc.hash,back);f.move('activity');f.move('library');assert.equal(f.loc.hash,back);
 }finally{f.cleanup();}
});

test('new navigation and disposal each cancel a stale restoration frame before scroll or URL updates',async()=>{
 const f=await fixture({hash:'#/library?selected=a'});try{
  f.mount();f.navigate('#/artifacts?selected=new-file');f.paint();
  assert.deepEqual(f.scrolls,[]);assert.deepEqual(f.replacements,[]);assert.equal(f.loc.hash,'#/artifacts?selected=new-file');
  f.stream.captureStream();f.renderRoute();f.mount();
  const stale=f.pendingFrames();f.stream.captureStream();stale.forEach(fn=>fn());
  assert.deepEqual(f.scrolls,[]);assert.deepEqual(f.replacements,[]);
  f.move('activity');assert.equal(f.loc.hash,'#/artifacts?selected=new-file');
 }finally{f.cleanup();}
});

test('a repeated visible chapter can resync after focus changes context without rerendering',async()=>{
 const f=await fixture({saved:{library:{q:{type:'text',selected:'source-a'}}}});try{
  f.mount();f.paint();f.move('library');
  const projects=f.sections.find(s=>s.dataset.chapter==='projects');f.root.emit('focusin',{target:projects.field});
  assert.equal(f.loc.hash,'#/projects');
  f.win.emit('scroll');f.paint();assert.equal(f.loc.hash,'#/library?type=text&selected=source-a');
  assert.equal(f.renderCount(),0);
 }finally{f.cleanup();}
});

test('an internal chapter interaction before restoration skips the old scroll but still mounts motion',async()=>{
 const f=await fixture({hash:'#/library?selected=source-a'});try{
  f.mount();
  const projects=f.sections.find(s=>s.dataset.chapter==='projects');
  projects.scrollIntoView();projects.heading.focus();
  assert.equal(f.loc.hash,'#/projects');f.paint();
  assert.deepEqual(f.scrolls,[1000]);assert.equal(f.loc.hash,'#/projects');
  f.move('activity');assert.equal(f.loc.hash,'#/activity');assert.equal(f.renderCount(),0);
 }finally{f.cleanup();}
});


test('intentional directory navigation pushes once, closes menu and keeps the entry query',async()=>{
 const f=await fixture({hash:'#/projects'});try{
  f.mount();f.paint();const before=f.historyLength();
  f.nav.emit('click',{target:f.buttons.find(b=>b.dataset.streamJump==='activity')});
  assert.equal(f.historyLength(),before+1);assert.equal(f.loc.hash,'#/activity');
  assert.equal(f.doc.documentElement.dataset.chapterJump,'true');
  f.root.emit('focusin',{target:f.sections.find(s=>s.dataset.chapter==='projects').field});
  assert.equal(f.loc.hash,'#/activity','intermediate focus must not replace the pending target');
  f.paint();f.paint();assert.equal(f.scrollY(),f.chapterTop('activity'));assert.equal(f.renderCount(),0);
  f.move('agents');f.move('activity');f.move('activity');f.move('projects');
  assert.equal(f.historyLength(),before+1);assert.equal(f.renderCount(),0);
  assert.ok(f.replacements.every(url=>url.startsWith('/?display=dynamic&keep=1#/')));
  // Simulate the application's existing hashchange render after Back/Forward.
  for(const route of ['#/projects','#/activity']){f.navigate(route);f.stream.captureStream();f.renderRoute();f.mount();f.paint();assert.equal(f.loc.hash,route);}
 }finally{f.cleanup();}
});
