import test from 'node:test';
import assert from 'node:assert/strict';
import {revealDialog,cancelDialogMotion,flashPress,LANDO_EXPO} from '../../public/js/interaction-motion.js';

function fixture(){
 const animations=[],observers=[];let systemQuiet=false;
 const media={get matches(){return systemQuiet;},addEventListener(){},removeEventListener(){}};
 const doc={documentElement:{dataset:{}},defaultView:{matchMedia:()=>media,getComputedStyle:()=>({borderTopWidth:'0px',borderBottomWidth:'1px'}),MutationObserver:class{constructor(fn){this.fn=fn;observers.push(this);}observe(){}disconnect(){this.disconnected=true;}}}};
 function node(matches=[]){return {ownerDocument:doc,dataset:{},children:[],matches:query=>query.split(',').some(s=>matches.includes(s)),setAttribute(){},removeAttribute(k){if(k==='data-snap-rule')delete this.dataset.snapRule;},append(n){n.parent=this;this.children.push(n);},remove(){this.parent.children=this.parent.children.filter(n=>n!==this);},animate(frames,options){let resolve,reject;const a={frames,options,target:this,finished:new Promise((a,b)=>{resolve=a;reject=b;}),finish:()=>resolve(),cancel(){this.cancelled=true;reject(Error('cancelled'));}};animations.push(a);return a;}};}
 doc.createElement=()=>node();
 const top=node(),title=node(),status=node(['.badge']),body=node(['p']),buttons=node(['.button-row']),actions=node(),content=node();content.children=[status,body,buttons];
 const selectors={'.dialog-top':top,'#detail-title':title,'#detail-content':content,'.dialog-actions':actions};
 const dialog=node(),classes=new Set();dialog.classList={add:name=>classes.add(name),remove:name=>classes.delete(name),contains:name=>classes.has(name)};dialog.querySelector=s=>selectors[s];dialog.querySelectorAll=s=>s==='.snap-divider'?actions.children:s==='[data-snap-rule]'?(actions.dataset.snapRule?[actions]:[]):[actions];
 return {doc,dialog,animations,observers,nodes:{top,title,status,body,buttons,actions},systemQuiet:value=>{systemQuiet=value;}};
}
test('drawer plate, five layers and lines settle within 550 ms without overshoot',async()=>{
 const h=fixture();revealDialog(h.dialog);
 const plate=h.animations[0];assert.equal(plate.options.delay,60);assert.equal(plate.options.duration,420);assert.equal(plate.frames[0].clipPath,'inset(0 0 0 100%)');assert.equal(plate.frames[1].transform,'translate3d(0,0,0)');
 for(const [index,key] of ['top','title','status','body','buttons'].entries()){
  const a=h.animations.find(a=>a.target===h.nodes[key]);assert.equal(a.options.delay,160+index*45);assert.equal(a.options.easing,LANDO_EXPO);assert.ok(a.options.delay+a.options.duration<=550);assert.equal(a.frames[1].opacity,1);
 }
 const line=h.animations.find(a=>a.frames[0].transform==='scaleX(0)');assert.equal(line.options.duration,350);
 h.animations.forEach(a=>a.finish());await Promise.resolve();await Promise.resolve();assert.ok(h.animations.every(a=>a.cancelled));assert.equal(h.observers[0].disconnected,true);
});
test('form drawers animate their own buttons and skip the hidden generic footer and its dividers',()=>{
 const h=fixture();
 h.dialog.classList.add('workspace-form-drawer');
 const read=h.doc.defaultView.getComputedStyle;
 h.doc.defaultView.getComputedStyle=node=>{assert.notEqual(node,h.nodes.actions);return read(node);};
 revealDialog(h.dialog);
 assert.equal(h.animations.some(a=>a.target===h.nodes.actions),false);
 assert.ok(h.animations.some(a=>a.target===h.nodes.buttons));
 assert.equal(h.nodes.actions.children.length,0);
 cancelDialogMotion(h.dialog);
});

test('reopening cancels the old reveal; closing or reduced motion never leaves invisible content',()=>{
 const h=fixture();revealDialog(h.dialog);const first=[...h.animations];revealDialog(h.dialog);assert.ok(first.every(a=>a.cancelled));assert.equal(h.nodes.actions.children.length,1);
 cancelDialogMotion(h.dialog);assert.ok(h.animations.every(a=>a.cancelled));
 h.doc.documentElement.dataset.reducedMotion='true';const count=h.animations.length;revealDialog(h.dialog);assert.equal(h.animations.length,count);assert.equal(h.nodes.actions.children.length,0);assert.equal(h.nodes.actions.dataset.snapRule,undefined);
 h.doc.documentElement.dataset.reducedMotion='false';revealDialog(h.dialog);h.systemQuiet(true);h.observers.at(-1).fn();assert.ok(h.animations.every(a=>a.cancelled));
});
test('click flash has an 80 ms highlight phase and respects reduced motion',()=>{
 const h=fixture();flashPress(h.nodes.top);const a=h.animations[0];assert.equal(a.frames[1].offset*a.options.duration,80);assert.equal(a.options.easing,LANDO_EXPO);a.finish();
 h.systemQuiet(true);flashPress(h.nodes.top);assert.equal(h.animations.length,1);
});
test('clicking any project, review or artifact row never flashes it white',()=>{
 const h=fixture();const row=h.nodes.top;row.closest=()=>row;
 flashPress(row);assert.equal(h.animations.length,0);
});
test('inspectors retain their side-panel layout while generic forms remain centered',()=>{
 const h=fixture();h.doc.documentElement.dataset.reducedMotion='true';
 h.dialog.classList.add('noor-inspector');h.dialog.classList.add('noor-snap-dialog');
 revealDialog(h.dialog);assert.equal(h.dialog.classList.contains('noor-inspector'),true);assert.equal(h.dialog.classList.contains('noor-snap-dialog'),false);
 h.dialog.classList.remove('noor-inspector');revealDialog(h.dialog);
 assert.equal(h.dialog.classList.contains('noor-snap-dialog'),true);
});
