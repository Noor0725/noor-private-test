import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {mountReferenceWorkflowMotion} from '../../public/js/reference-workflow-motion.js';

const target=()=>({listeners:new Map(),addEventListener(type,fn){const list=this.listeners.get(type)||new Set();list.add(fn);this.listeners.set(type,list);},removeEventListener(type,fn){this.listeners.get(type)?.delete(fn);},emit(type,event={}){for(const fn of this.listeners.get(type)||[])fn(event);}});
const style=()=>({height:'',setProperty(){},removeProperty(){}});

test('phone defaults to all projects and restores both view and matrix X after a drawer remount',()=>{
 const reduced={...target(),matches:false},desktop={...target(),matches:false};
 const html={dataset:{}},doc={documentElement:html},win={...target(),scrollY:0,innerHeight:844,matchMedia:q=>q.includes('prefers-reduced')?reduced:desktop,getComputedStyle:()=>({top:'80px'}),cancelAnimationFrame(){}};doc.defaultView=win;
 const lane={dataset:{},style:style(),offsetTop:1000,offsetParent:null,contains:()=>true};
 const sticky={offsetHeight:440},viewport={...target(),id:'workflow-progress-all',scrollLeft:0,clientHeight:440,get clientWidth(){return lane.dataset.workflowMobileView==='project'?344:244;}},track={style:style(),offsetHeight:408,get scrollWidth(){return lane.dataset.workflowMobileView==='project'?344:888;}};
 const stops=Array.from({length:6},(_,i)=>({offsetLeft:i*148,offsetWidth:148}));
 const choices=['all','project'].map(mode=>({dataset:{workflowMobileViewChoice:mode},pressed:null,setAttribute(name,value){this.pressed=value;},closest:q=>q==='[data-workflow-mobile-view-choice]'?choices.find(c=>c.dataset.workflowMobileViewChoice===mode):null}));
 lane.querySelector=q=>({'.reference-workflow-sticky':sticky,'.reference-workflow-viewport':viewport,'.reference-workflow-track':track})[q]||null;
 lane.querySelectorAll=q=>q==='[data-reference-workflow-stop]'?stops:q==='[data-workflow-mobile-view-choice]'?choices:[];
 const chapter={...target(),dataset:{},nextElementSibling:null,querySelector:q=>q==='[data-reference-workflow]'?lane:null,querySelectorAll:()=>[],getBoundingClientRect:()=>({top:1000,bottom:2000})};
 const root={...target(),ownerDocument:doc,querySelector:()=>chapter};let tick;
 const clock={request(){},subscribe(fn){tick=fn;return()=>{};}};
 let stop=mountReferenceWorkflowMotion(root,clock);
 assert.equal(lane.dataset.workflowMobileView,'all');assert.equal(choices[0].pressed,'true');
 viewport.scrollLeft=230;tick();chapter.emit('click',{target:choices[1]});tick();
 assert.equal(lane.dataset.workflowMobileView,'project');assert.equal(viewport.scrollLeft,0);assert.equal(choices[1].pressed,'true');
 stop();stop=mountReferenceWorkflowMotion(root,clock);
 assert.equal(lane.dataset.workflowMobileView,'project');
 chapter.emit('click',{target:choices[0]});tick();
 assert.equal(lane.dataset.workflowMobileView,'all');assert.equal(viewport.scrollLeft,230);
 stop();
});

test('phone workflow hides artwork only in its mobile sheet and retains the all-project matrix',()=>{
 const css=fs.readFileSync(new URL('../../public/css/business-mobile-workflow.css',import.meta.url),'utf8');
 assert.match(css,/@media\(max-width:767px\)/);
 assert.match(css,/\.reference-workflow-intro-media \{display:none!important\}/);
 assert.match(css,/data-workflow-mobile-view=all/);assert.match(css,/data-workflow-mobile-view=project/);
 assert.match(css,/data-workflow-mobile-view=project\] \[data-workflow-selected=false\]/);
 const source=fs.readFileSync(new URL('../../public/js/night-workspace.js',import.meta.url),'utf8');
 assert.match(source,/data-workflow-mobile-view="all"/);
 assert.match(source,/data-workflow-mobile-view-choice="all" aria-pressed="true">全部项目/);
 assert.match(source,/data-workflow-mobile-view-choice="project" aria-pressed="false">当前项目/);
 assert.match(source,/data-workflow-selected="\$\{p.id===pid\}"/);
});
