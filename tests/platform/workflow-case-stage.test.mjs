import test from 'node:test';
import assert from 'node:assert/strict';
import {mountWorkflowCaseStage} from '../../public/js/workflow-case-stage.js';
import {curtainClip,curtainDuration} from '../../public/js/curved-curtain.js';

// Drive the native dialog and real curtain clock without relying on wall time.
function fixture(t,{ready=true,reduced=false}={}){
 let now=0,serial=0,dialog,resolvePhoto;
 const frames=new Map(),doc=new EventTarget(),win=new EventTarget();
 const winProps={innerWidth:1440,innerHeight:900,scrollY:1247,performance:{now:()=>now},Event,
  requestAnimationFrame(fn){frames.set(++serial,fn);return serial;},cancelAnimationFrame(id){frames.delete(id);},
  setTimeout:()=>0,clearTimeout(){},queueMicrotask,matchMedia:()=>({matches:reduced})};
 Object.assign(win,winProps);doc.defaultView=win;
 class Element extends EventTarget{
  constructor(){
   super();this.ownerDocument=doc;this.dataset={};this.attrs=new Set();this.children=[];
   this.classList={contains:()=>false,add(){},remove(){}};
   this.style={setProperty(){},removeProperty(key){if(key==='clip-path')delete this.clipPath;}};
  }
  append(...children){this.children.push(...children);}
  replaceChildren(...children){this.children=children;}
  remove(){}
  contains(node){return this.children.includes(node);}
  setAttribute(key){this.attrs.add(key);}
  removeAttribute(key){this.attrs.delete(key);}
  hasAttribute(key){return this.attrs.has(key);}
  toggleAttribute(key,on){if(on)this.setAttribute(key);else this.removeAttribute(key);}
  querySelector(selector){return selector==='.workflow-current-link'?link:null;}
  showModal(){assert.ok(!this.open);this.open=true;}
  close(){this.open=false;}
  focus(){doc.activeElement=this;}
 }
 doc.body=new Element();doc.documentElement=new Element();
 const card=new Element(),link=new Element(),chapter=new Element();
 link.isConnected=true;card.append(link);card.dataset.workflowCard='a';chapter.dataset.workflowMotion='webgl';
 const content=new Element();content.dataset.project='a';content.outerHTML='project a';
 doc.createElement=tag=>{
  if(tag==='template')return {content:{querySelector:()=>({content:{firstElementChild:content}})}};
  const el=new Element();if(tag==='dialog')dialog=el;return el;
 };
 if(ready)card.setAttribute('data-workflow-photo-ready');
 const photo=new Promise(resolve=>{resolvePhoto=resolve;});
 const stage=mountWorkflowCaseStage({chapter,cards:[card],quiet:()=>reduced,pin(){},syncLock(){},casePhoto:()=>null,prepareScene:()=>photo});
 t.after(()=>stage.dispose());
 const show=(fromList=false)=>doc.dispatchEvent(new CustomEvent('noor:workflow-case',{detail:{html:content.outerHTML,trigger:fromList?link:null,fromList},cancelable:true}));
 const leave=()=>doc.dispatchEvent(new CustomEvent('noor:workflow-case-leave',{detail:{toList:true}}));
 function advance(ms){now+=ms;const batch=[...frames.values()];frames.clear();for(const frame of batch)frame(now);}
 return {doc,win,stage,dialog,card,link,show,leave,advance,frames,finishPhoto(){card.setAttribute('data-workflow-photo-ready');resolvePhoto();}};
}

test('cold deep links wait for the selected photo, then open and return with the shared clip',async t=>{
 const f=fixture(t,{ready:false});
 assert.equal(f.show(),false);assert.equal(f.dialog.open,true);
 f.advance(600);assert.equal(f.dialog.style.clipPath,curtainClip(0));assert.equal(f.frames.size,0);
 f.finishPhoto();await Promise.resolve();f.advance(100);
 assert.notEqual(f.dialog.style.clipPath,curtainClip(0));
 f.advance(curtainDuration(true)-101);assert.equal(f.dialog.dataset.phase,'opening');
 f.advance(1);assert.equal(f.dialog.dataset.phase,'open');
 f.leave();assert.equal(f.dialog.style.clipPath,curtainClip(1));
 f.advance(curtainDuration(false)-1);assert.equal(f.dialog.dataset.phase,'closing');assert.equal(f.dialog.open,true);
 f.advance(1);assert.equal(f.dialog.open,false);
});

test('history reversals start at the currently painted edge and retain the same modal and card',t=>{
 const f=fixture(t);
 f.stage.recordPick(f.card);f.show(true);f.advance(80);
 const origin=f.stage.originFor(0),first=f.dialog.style.clipPath;assert.equal(origin.top,1247);
 f.leave();assert.equal(f.dialog.style.clipPath,first);
 f.advance(32);const reverse=f.dialog.style.clipPath;assert.notEqual(reverse,first);
 f.show(true);assert.equal(f.dialog.style.clipPath,reverse);f.advance(curtainDuration(true));
 assert.equal(f.dialog.open,true);assert.equal(f.dialog.dataset.phase,'open');
 f.leave();f.advance(curtainDuration(false));assert.equal(f.doc.activeElement,f.link);assert.equal(f.stage.originFor(0),origin);
});

test('reduced motion is synchronous and late photo callbacks cannot reopen a dismissed case',async t=>{
 const f=fixture(t,{ready:false,reduced:true});
 f.show();f.leave();f.finishPhoto();await Promise.resolve();
 assert.equal(f.dialog.open,false);assert.equal(f.frames.size,0);
 f.show();assert.equal(f.dialog.dataset.phase,'open');assert.equal(f.frames.size,0);
 f.leave();assert.equal(f.dialog.open,false);
});
