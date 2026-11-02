import test from 'node:test';
import assert from 'node:assert/strict';
import {quickActionsMarkup,mountQuickActions} from '../../public/js/quick-actions.js';

function fixture(reduced=false){
 let id=0;const frames=new Map(),timers=new Map(),members=new Set();
 const make=(dataset={})=>{const listeners=new Map(),attrs=new Map();const el={dataset,listeners,attrs,hidden:false,inert:false,disabled:false,
  addEventListener:(name,fn)=>listeners.set(name,fn),removeEventListener:name=>listeners.delete(name),setAttribute:(name,value)=>attrs.set(name,value),
  closest:()=>el,contains:n=>members.has(n),focus:()=>{doc.activeElement=el;}};members.add(el);return el;};
 const doc=make();doc.documentElement={dataset:{}};doc.defaultView={matchMedia:()=>({matches:reduced}),requestAnimationFrame:fn=>{frames.set(++id,fn);return id;},cancelAnimationFrame:n=>frames.delete(n),setTimeout:fn=>{timers.set(++id,fn);return id;},clearTimeout:n=>timers.delete(n)};
 const bar=make(),root=make(),toggle=make(),menu=make(),items=[make(),make(),make()];
 bar.ownerDocument=doc;bar.querySelector=()=>root;root.querySelector=s=>s==='[data-quick-toggle]'?toggle:menu;menu.querySelectorAll=()=>items;menu.contains=n=>items.includes(n);menu.hidden=true;
 const clean=mountQuickActions(bar),fire=(node,name,extra={})=>node.listeners.get(name)?.({target:node,preventDefault(){},...extra});
 const paint=()=>{const f=[...frames.values()];frames.clear();f.forEach(fn=>fn());},finish=()=>{const t=[...timers.values()];timers.clear();t.forEach(fn=>fn());};
 return{bar,root,toggle,menu,items,doc,fire,paint,finish,clean};
}

test('entry maps to existing upload/status sections and refresh cannot submit a form',()=>{
 const html=quickActionsMarkup(false);
 assert.match(html,/href="\/public-submit\.html#upload"/);
 assert.match(html,/href="\/public-submit\.html#report"/);
 assert.match(html,/<button type="button" data-action="retry"/);
 assert.equal((html.match(/<p /g)||[]).length,1);
 assert.match(html,/<p role="status" aria-live="polite" hidden>/);
 assert.match(quickActionsMarkup(true),/data-action="retry"[^>]*disabled/);
});

test('closing is inert immediately and reopening cancels the pending hide',()=>{
 const f=fixture();f.fire(f.root,'click',{target:f.toggle});f.paint();f.paint();assert.equal(f.menu.dataset.open,'true');
 f.fire(f.root,'click',{target:f.toggle});assert.equal(f.menu.inert,true);assert.equal(f.menu.hidden,false);
 f.fire(f.root,'click',{target:f.toggle});f.finish();assert.equal(f.menu.hidden,false);assert.equal(f.menu.dataset.open,'true');
 f.fire(f.doc,'keydown',{key:'Escape',target:f.items[0]});assert.equal(f.doc.activeElement,f.toggle);f.finish();assert.equal(f.menu.hidden,true);f.clean();
});

test('selection leaves the real action event intact and keyboard skips disabled refresh',()=>{
 const f=fixture();f.items[2].disabled=true;f.fire(f.doc,'keydown',{target:f.toggle,key:'ArrowDown'});assert.equal(f.doc.activeElement,f.items[0]);
 f.fire(f.doc,'keydown',{target:f.items[0],key:'End'});assert.equal(f.doc.activeElement,f.items[1]);
 let prevented=false;f.fire(f.root,'click',{target:f.items[1],preventDefault(){prevented=true;}});assert.equal(prevented,false);assert.equal(f.toggle.attrs.get('aria-expanded'),'false');
 f.fire(f.root,'click',{target:f.toggle});f.fire(f.doc,'pointerdown',{target:{}});assert.equal(f.menu.inert,true);f.clean();
 const r=fixture(true);r.fire(r.root,'click',{target:r.toggle});assert.equal(r.menu.dataset.open,'true');r.fire(r.root,'click',{target:r.toggle});assert.equal(r.menu.hidden,true);r.clean();
});
