import test from 'node:test';
import assert from 'node:assert/strict';
import {mountChapterNavigation} from '../../public/js/chapter-navigation.js';

// Exercise disclosure lifecycle and keyboard semantics without browser scripting.
// Native browser visual/touch checks are a separate acceptance step.
function fixture({reduced=false}={}){
 let sequence=0;const frames=new Map(),timers=new Map(),members=new Set();
 const target=(dataset={})=>{
  const listeners=new Map(),attrs=new Map();
  const element={dataset,listeners,attrs,hidden:false,inert:false,textContent:'',
   addEventListener:(name,fn)=>listeners.set(name,fn),removeEventListener:name=>listeners.delete(name),
   setAttribute:(name,value)=>attrs.set(name,value),removeAttribute:name=>attrs.delete(name),
   hasAttribute:name=>attrs.has(name),closest:()=>element,
   focus:()=>{document.activeElement=element;},contains:node=>members.has(node)};
  members.add(element);return element;
 };
 const window={CustomEvent:class{constructor(type,init){this.type=type;this.detail=init.detail;}},matchMedia:()=>({matches:reduced}),
  requestAnimationFrame:fn=>{const id=++sequence;frames.set(id,fn);return id;},cancelAnimationFrame:id=>frames.delete(id),
  setTimeout:fn=>{const id=++sequence;timers.set(id,fn);return id;},clearTimeout:id=>timers.delete(id)};
 const document=target();document.dispatchEvent=e=>document.listeners.get(e.type)?.(e);document.defaultView=window;document.documentElement={dataset:{}};
 const nav=target(),menu=target(),toggle=target(),current=target(),error=target();
 const buttons=[target({streamJump:'overview'}),target({streamJump:'projects'}),target()];buttons[2].attrs.set('data-stream-static','');
 current.textContent='总览';menu.hidden=true;error.hidden=true;
 menu.querySelectorAll=selector=>selector==='[data-stream-jump]'?buttons.slice(0,2):buttons;
 menu.contains=node=>buttons.includes(node);
 const lookup={'#stream-menu':menu,'[data-stream-menu]':toggle,'[data-stream-current]':current,'.stream-nav-error':error};
 nav.querySelector=selector=>lookup[selector];nav.ownerDocument=document;
 const jumps=[];let staticCount=0;
 const control=mountChapterNavigation(nav,{jump:id=>jumps.push(id),toStatic:()=>{staticCount++;}});
 const fire=(node,name,extra={})=>node.listeners.get(name)?.({target:node,preventDefault(){},...extra});
 const paint=()=>{const pending=[...frames.values()];frames.clear();pending.forEach(fn=>fn());};
 const finish=()=>{const pending=[...timers.values()];timers.clear();pending.forEach(fn=>fn());};
 return {nav,menu,toggle,current,error,buttons,document,control,jumps,fire,paint,finish,staticCount:()=>staticCount};
}

test('close remains mounted and a rapid reopen cannot be hidden by stale work',()=>{
 const f=fixture();f.fire(f.nav,'click',{target:f.toggle});
 assert.equal(f.menu.hidden,false);assert.equal(f.menu.inert,false);assert.equal(f.toggle.attrs.get('aria-expanded'),'true');
 f.paint();f.paint();assert.equal(f.menu.dataset.menuOpen,'true');
 f.fire(f.nav,'click',{target:f.toggle});assert.equal(f.menu.hidden,false);assert.equal(f.menu.inert,true);
 f.fire(f.nav,'click',{target:f.toggle});f.finish();
 assert.equal(f.menu.hidden,false);assert.equal(f.menu.dataset.menuOpen,'true');assert.equal(f.menu.inert,false);
 f.control.dispose();
});

test('keyboard focus, Escape, outside close and chapter selection stay independent',()=>{
 const f=fixture();f.fire(f.document,'keydown',{target:f.toggle,key:'ArrowDown'});
 assert.equal(f.document.activeElement,f.buttons[0]);
 f.fire(f.document,'keydown',{target:f.buttons[0],key:'End'});assert.equal(f.document.activeElement,f.buttons[2]);
 f.fire(f.document,'keydown',{target:f.buttons[2],key:'Escape'});assert.equal(f.document.activeElement,f.toggle);f.finish();assert.equal(f.menu.hidden,true);
 f.fire(f.nav,'click',{target:f.toggle});f.paint();f.paint();f.fire(f.nav,'click',{target:f.buttons[1]});
 assert.deepEqual(f.jumps,['projects']);assert.equal(f.toggle.attrs.get('aria-expanded'),'false');
 f.fire(f.nav,'click',{target:f.toggle});f.fire(f.document,'pointerdown',{target:{}});assert.equal(f.toggle.attrs.get('aria-expanded'),'false');
 f.control.setCurrent('projects','项目');assert.equal(f.current.textContent,'项目');assert.equal(f.buttons[1].attrs.get('aria-current'),'location');assert.equal(f.buttons[0].attrs.has('aria-current'),false);
 f.control.dispose();
});

test('reduced motion closes immediately and disposal cancels pending transitions',()=>{
 const f=fixture({reduced:true});f.fire(f.nav,'click',{target:f.toggle});assert.equal(f.menu.dataset.menuOpen,'true');
 f.control.close();assert.equal(f.menu.hidden,true);f.control.dispose();
 const pending=fixture();pending.fire(pending.nav,'click',{target:pending.toggle});pending.control.dispose();pending.paint();pending.paint();
 assert.notEqual(pending.menu.dataset.menuOpen,'true');
});

test('workflow receives close before a chapter jump and before the disclosure layout changes',()=>{
 const f=fixture(),seen=[];
 f.document.addEventListener('noor:navigation-toggle',event=>seen.push({open:event.detail.open,expanded:f.toggle.attrs.get('aria-expanded'),jumps:f.jumps.length}));
 f.fire(f.nav,'click',{target:f.toggle});f.fire(f.nav,'click',{target:f.buttons[1]});
 assert.deepEqual(seen,[{open:true,expanded:undefined,jumps:0},{open:false,expanded:'true',jumps:0}]);
 assert.deepEqual(f.jumps,['projects']);f.control.dispose();
});

test('a same-chapter data refresh preserves the settings entry during the first opening frame',()=>{
 const f=fixture();
 f.fire(f.nav,'click',{target:f.toggle});
 f.control.dispose({preserveOpen:true});
 const next=mountChapterNavigation(f.nav,{jump:id=>f.jumps.push(id)});
 assert.equal(f.menu.hidden,false);
 assert.equal(f.menu.inert,false);
 assert.equal(f.menu.dataset.menuOpen,'true');
 f.fire(f.nav,'click',{target:f.buttons[1]});
 assert.deepEqual(f.jumps,['projects']);
 assert.equal(f.menu.inert,true);
 next.dispose();
});
