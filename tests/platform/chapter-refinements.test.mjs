import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {readRoute,isInspectorRoute} from '../../public/js/detail-navigation.js';
import {withModeCurtain,highlightArrival} from '../../public/js/chapter-refinements.js';
import {dynamicAppearance} from '../../public/js/dynamic-settings.js';
import {renderNightBusiness} from '../../public/js/night-business.js';

test('approval reviews and legacy workflow steps use the inspector',()=>{
 for(const href of ['#/approvals?selected=a','#/workflows?project=p&step=inputs'])assert.equal(isInspectorRoute(readRoute(href)),true);
 for(const href of ['#/projects/ppt','#/artifacts?selected=f&version=v1','#/library?selected=m','#/agents?agent=HERMES','https://example.test/#/artifacts?selected=x','javascript:alert(1)','#/artifacts','#/activity?selected=e','#/workflows?project=p&step=rounds'])assert.equal(isInspectorRoute(readRoute(href)),false);
 assert.equal(readRoute('#/library?selected=m&version=v1').q.get('version'),'v1');
});
test('collapsed event keeps the complete record available without displaying it',()=>{
 const html=renderNightBusiness({page:'activity',d:{projects:[{id:'p',name:'P'}]},q:new URLSearchParams('view=list'),list:[{id:'e1',at:'2026-11-02',projectId:'p',actor:'test',source:'sample',title:'Record',result:'Pending',detail:'FULL DETAILS <unsafe>'}],parts:{time:x=>x,rows:()=>'',filters:''}});
 assert.match(html,/aria-expanded="false"/);assert.match(html,/id="night-event-e1" hidden/);assert.match(html,/class="night-event-summary">Pending<\/span>/);assert.match(html,/FULL DETAILS &lt;unsafe&gt;/);assert.doesNotMatch(html,/<unsafe>/);
});
test('settings retain the original change contracts with keyboard-capable radios',()=>{
 const html=dynamicAppearance({preferences:{density:'compact',reducedMotion:true}});
 for(const id of ['density','cursor-style','reduced-motion']){assert.match(html,new RegExp(`id="${id}"`));assert.match(html,new RegExp(`data-setting-choice="${id}"`));}
 assert.match(html,/value="compact" checked/);assert.match(html,/value="true" checked/);assert.match(html,/class="setting-help"/);assert.match(html,/data-chapter-videos-pause/);
 assert.doesNotMatch(html,/JetBrains/);
});
function curtainDoc({quiet=false,fail=false}={}){
 const animations=[],nodes=[];const doc={defaultView:{matchMedia:()=>({matches:quiet})},documentElement:{dataset:{}},body:{append:n=>nodes.push(n)}};
 doc.createElement=()=>({children:[],setAttribute(){},append(n){this.children.push(n);},remove(){this.removed=true;},animate(frames,options){animations.push({frames,options});return {finished:fail?Promise.reject(new Error('interrupted')):Promise.resolve()};}});
 return {doc,animations,nodes};
}
test('mode curtain changes once at its covered midpoint and always removes overlay',async()=>{
 const h=curtainDoc();let changed=0;await withModeCurtain(()=>{changed++;assert.equal(h.animations.length,7);},{doc:h.doc});assert.equal(changed,1);assert.equal(h.animations.length,14);assert.equal(h.nodes[0].removed,true);
 const failed=curtainDoc({fail:true});await assert.rejects(()=>withModeCurtain(()=>{}, {doc:failed.doc}));assert.equal(failed.nodes[0].removed,true);
 const quiet=curtainDoc({quiet:true});await withModeCurtain(()=>{changed++;},{doc:quiet.doc});assert.equal(quiet.nodes.length,0);
});
test('new visual layer preserves fonts and stays out of static entry',()=>{
 const css=fs.readFileSync('public/css/chapter-refinements.css','utf8').replace(/\/\*[\s\S]*?\*\//g,'');assert.doesNotMatch(css,/font-family\s*:|@font-face|\bfont\s*:/i);
 const source=fs.readFileSync('noor-shell.html','utf8');assert.match(source,/<meta data-dynamic-css="css\/chapter-refinements.css">/);
 assert.match(css,/prefers-reduced-motion/);assert.match(css,/data-refinement-near=true/);
});

test('arrival highlights the target record, cleans after animation, and stays quiet when motion is reduced',()=>{
 const animations=[];let quiet=false;
 const target={ownerDocument:{defaultView:{matchMedia:()=>({matches:quiet})},documentElement:{dataset:{}}},get offsetWidth(){throw Error('must not force layout');},animate:(frames,options)=>{const a={frames,options,cancel(){this.cancelled=true;}};animations.push(a);return a;}};
 const section={querySelector:selector=>selector.includes('.night-file-ledger-row')?target:null};
 highlightArrival(section);assert.equal(animations.length,1);assert.equal(animations[0].options.duration,650);
 highlightArrival(section);assert.equal(animations[0].cancelled,true);assert.equal(animations.length,2);
 quiet=true;highlightArrival(section);assert.equal(animations[1].cancelled,true);assert.equal(animations.length,2);
});
