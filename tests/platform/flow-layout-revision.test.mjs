import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import postcss from 'postcss';
import {mountActivityDisclosure} from '../../public/js/flow-surfaces.js';
const css=fs.readFileSync(new URL('../../public/css/xdr-light.css',import.meta.url),'utf8');
const shell=fs.readFileSync(new URL('../../noor-shell.html',import.meta.url),'utf8');
const parsed=postcss.parse(css);
const rule=part=>{let found;parsed.nodes.filter(n=>n.type==='rule').forEach(r=>{if(r.selector.endsWith(part))found=Object.fromEntries(r.nodes.filter(n=>n.type==='decl').map(d=>[d.prop,d.value]));});assert.ok(found,part);return found;};

test('unified presentation replaces retired visual cascades and retains functional styles',()=>{
 const loaded=[...shell.matchAll(/data-dynamic-css="([^"]+)"/g)].map(m=>m[1]);
 for(const name of ['study-base','study-a','study-b','study-c','study-selected','selected-gallery','projects-oculus','flow-ui','flow-layout-refinements','flow-surfaces','demo-story','kinetic-revision'])assert.ok(!loaded.includes(`css/${name}.css`),name);
 for(const name of ['chapter-navigation','night-business','night-workspace','precise-interactions','settings-motion','media-presentation'])assert.ok(loaded.includes(`css/${name}.css`),name);
 assert.equal(loaded.at(-1),'css/xdr-light.css');
});
test('activity disclosure has geometric collapse, clipping and reduced-motion guards in the loaded stylesheet',()=>{
 assert.equal(rule('.night-activity-extra')['grid-template-rows'],'0fr');
 assert.equal(rule('.night-activity-extra.is-expanded')['grid-template-rows'],'1fr');
 assert.equal(rule('.night-activity-extra-inner')['min-height'],'0');assert.equal(rule('.night-activity-extra-inner').overflow,'hidden');
 assert.ok(parsed.nodes.some(n=>n.type==='atrule'&&n.params==='(prefers-reduced-motion:reduce)'&&n.toString().includes('.night-activity-extra')&&n.toString().includes('transition:none')));
 assert.match(css,/:root\[data-reduced-motion=true\][^{]*night-activity-extra[^}]*transition:none/);
});
test('activity expansion keeps visibility, ARIA, focus and cleanup synchronized',()=>{
 const listeners=new Map(),attrs=new Map(),classes=new Set(),timers=new Map();let focused=false;
 const toggle={dataset:{total:'6',extra:'3'},textContent:'',addEventListener:(k,f)=>listeners.set(k,f),removeEventListener:k=>listeners.delete(k),setAttribute:(k,v)=>attrs.set(k,v),getAttribute:k=>attrs.get(k),focus:()=>{focused=true;}};
 const extra={dataset:{},inert:false,style:{setProperty(){},removeProperty(){}},classList:{toggle(k,on){if(on)classes.add(k);else classes.delete(k);}},setAttribute(k,v){this[k]=v;},contains:()=>true};
 const section={dataset:{},querySelector:s=>s==='[data-activity-toggle]'?toggle:extra};
 const win={matchMedia:()=>({matches:false}),setTimeout:fn=>{timers.set(1,fn);return 1;},clearTimeout:id=>timers.delete(id)};
 const doc={defaultView:win,documentElement:{dataset:{}},activeElement:{}};
 const cleanup=mountActivityDisclosure({ownerDocument:doc,querySelector:()=>section});
 assert.equal(extra.inert,true);assert.equal(extra['aria-hidden'],'true');assert.equal(attrs.get('aria-expanded'),'false');assert.equal(classes.has('is-expanded'),false);
 listeners.get('click')();assert.equal(extra.inert,false);assert.equal(extra['aria-hidden'],'false');assert.equal(attrs.get('aria-expanded'),'true');assert.ok(classes.has('is-expanded'));assert.equal(section.dataset.activityExpanded,'true');
 listeners.get('click')();assert.equal(extra.inert,true);assert.equal(focused,true);assert.equal(classes.has('is-expanded'),false);
 cleanup();assert.equal(listeners.size,0);assert.equal(timers.size,0);
});
test('filenames remain readable and workflow retains a data-driven six-step rail below media',()=>{
 const filename=rule('.dynamic-chapter :is(.night-review-title strong,.night-file-ledger-row>span:first-child,.artifact-list .file-name)');
 assert.equal(filename['white-space'],'normal');assert.equal(filename.overflow,'visible');assert.equal(filename['overflow-wrap'],'anywhere');
 const workflow=fs.readFileSync(new URL('../../public/css/night-workspace.css',import.meta.url),'utf8');
 assert.match(workflow,/night-workflow-line[^}]*grid-template-columns:repeat\(6,minmax\(0,1fr\)\)/);
 assert.match(css,/night-workspace \.night-step\.is-current[^}]*border-top:2px solid var\(--accent\)/);
});
