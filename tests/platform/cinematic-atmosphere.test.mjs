import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {cinematicFrame,contourPath,contourMarkup,CINEMATIC_SCENES,mountCinematicAtmosphere} from '../../public/js/cinematic-atmosphere.js';

const js=fs.readFileSync(new URL('../../public/js/cinematic-atmosphere.js',import.meta.url),'utf8');
const css=fs.readFileSync(new URL('../../public/css/cinematic-atmosphere.css',import.meta.url),'utf8');

test('paper-to-ink scene is continuous, bounded and reversible',()=>{
 const start=cinematicFrame(0,{opening:true}),end=cinematicFrame(1,{opening:true});
 assert.equal(start['--cinema-ground'],'232 232 218');assert.equal(end['--cinema-ground'],'20 18 14');
 assert.deepEqual(cinematicFrame(-10,{opening:true}),start);assert.deepEqual(cinematicFrame(10,{opening:true}),end);
 assert.deepEqual(cinematicFrame(NaN,{opening:true}),start);
 let prior=Infinity;
 for(let i=0;i<=200;i++){
  const p=i/200,frame=cinematicFrame(p,{opening:true}),values=Object.values(frame);
  assert.ok(values.every(value=>!value.includes('NaN')&&!value.includes('Infinity')));
  const light=Number(frame['--cinema-ground'].split(' ')[0]);assert.ok(light<=prior);prior=light;
  assert.deepEqual(cinematicFrame(p,{opening:true}),frame);
 }
});

test('curtain completes at the reading band; interaction and both quiet modes show all content',()=>{
 assert.equal(cinematicFrame(0)['--cinema-open'],'0.0000');
 assert.equal(cinematicFrame(.84)['--cinema-open'],'1.0000');
 for(const options of [{held:true},{compact:true},{reduced:true}])for(const progress of [0,.3,.8,1])assert.equal(cinematicFrame(progress,options)['--cinema-open'],'1.0000');
 const quiet=cinematicFrame(.4,{reduced:true,opening:true});
 assert.equal(quiet['--cinema-ground'],'20 18 14');assert.equal(quiet['--cinema-turn'],'0.000deg');assert.equal(quiet['--cinema-stretch'],'1.0000');
});

test('contours are original deterministic closed curves with no external assets',()=>{
 const path=contourPath(2,1);
 assert.equal(path,contourPath(2,1));assert.notEqual(path,contourPath(3,1));assert.notEqual(path,contourPath(2,0));
 assert.match(path,/^M [-\d. ]+ C /);assert.ok(path.endsWith(' Z'));assert.equal((path.match(/ C /g)||[]).length,48);
 assert.doesNotMatch(path,/NaN|Infinity/);
 const markup=contourMarkup();assert.equal((markup.match(/<path /g)||[]).length,17);assert.match(markup,/aria-hidden="true" focusable="false"/);
 assert.doesNotMatch(markup,/<image|<ellipse|https?:|<script|foreignObject/);
});

test('functional workflow and source media remain outside the effect boundary',()=>{
 assert.deepEqual(CINEMATIC_SCENES,['overview','projects','library']);
 assert.doesNotMatch(js,/currentTime\s*=|\.play\(|\.pause\(|localStorage|sessionStorage|fetch\(|setInterval|preventDefault/);
 assert.doesNotMatch(css,/#chapter-workflows|\.workflow-|object-fit|\bvideo\s*[{:]/);
 assert.match(css,/pointer-events:none/);assert.match(css,/:focus-within/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
 assert.match(css,/\[data-reduced-motion=true\]/);
 assert.match(css,/position:absolute;inset:0;z-index:-1/);
});

function fixture(){
 const winListeners=new Map(),rootListeners=new Map(),docListeners=new Map(),callbacks=new Set(),pending=new Map();let requests=0,unsubscribed=0;
 const preferences=[];
 const media=query=>{const result={matches:false,addEventListener(){},removeEventListener(){}};preferences.push([query,result]);return result;};
 class Observer {observe(){} disconnect(){this.stopped=true;}}
 const host=(id,top,height)=>({id,offsetTop:top,offsetHeight:height,offsetParent:null,dataset:{},fields:[],style:{values:new Map(),setProperty(k,v){this.values.set(k,v);},removeProperty(k){this.values.delete(k);}},prepend(field){this.fields.unshift(field);field.host=this;},querySelector(){return null;}});
 const open=host('opening',0,2000),stage=host('stage',0,800),project=host('project',2050,500),library=host('library',4000,500);
 const chapters={overview:{querySelector:s=>s==='[data-narrative-opening]'?open:stage},projects:{querySelector:()=>project},library:{querySelector:()=>library}};
 const win={scrollY:0,innerHeight:800,matchMedia:media,ResizeObserver:Observer,MutationObserver:Observer,addEventListener:(k,v)=>winListeners.set(k,v),removeEventListener:k=>winListeners.delete(k),requestAnimationFrame(fn){const id=pending.size+1;pending.set(id,fn);return id;},cancelAnimationFrame(id){pending.delete(id);}};
 const doc={defaultView:win,documentElement:{dataset:{}},hidden:false,addEventListener:(k,v)=>docListeners.set(k,v),removeEventListener:k=>docListeners.delete(k),createElement:()=>({setAttribute(){},remove(){this.host.fields.splice(this.host.fields.indexOf(this),1);}})};
 const root={ownerDocument:doc,offsetTop:0,offsetHeight:5000,offsetParent:null,dataset:{},querySelector:s=>chapters[s.slice('#chapter-'.length)],addEventListener:(k,v)=>rootListeners.set(k,v),removeEventListener:k=>rootListeners.delete(k)};
 const clock={request(){requests++;},subscribe(fn){callbacks.add(fn);return()=>{callbacks.delete(fn);unsubscribed++;};}};
 return{win,doc,root,clock,stage,project,library,rootListeners,winListeners,docListeners,callbacks,preferences,get requests(){return requests;},get unsubscribed(){return unsubscribed;}};
}

test('mount uses one shared clock, survives locks, opens for focus and cleans up all owned presentation',()=>{
 const f=fixture(),stop=mountCinematicAtmosphere(f.root,f.clock);
 assert.equal(f.callbacks.size,1);assert.equal(f.stage.fields.length,1);assert.equal(f.project.fields.length,1);
 assert.equal(f.stage.style.values.get('--cinema-ground'),'232 232 218');assert.equal(f.winListeners.has('scroll'),false);
 f.win.scrollY=750;for(const fn of f.callbacks)fn();assert.notEqual(f.stage.style.values.get('--cinema-ground'),'232 232 218');
 const held=f.stage.style.values.get('--cinema-ground');f.doc.documentElement.dataset.inspectorOpen='true';f.win.scrollY=0;for(const fn of f.callbacks)fn();assert.equal(f.stage.style.values.get('--cinema-ground'),held);
 delete f.doc.documentElement.dataset.inspectorOpen;f.win.scrollY=1800;for(const fn of f.callbacks)fn();
 f.rootListeners.get('focusin')({target:{closest:()=>f.project}});assert.equal(f.project.dataset.cinematicHeld,'true');assert.equal(f.project.style.values.get('--cinema-open'),'1');
 stop();assert.equal(f.callbacks.size,0);assert.equal(f.unsubscribed,1);assert.equal(f.stage.fields.length,0);assert.equal(f.project.fields.length,0);assert.equal(f.library.fields.length,0);
 assert.deepEqual(f.stage.dataset,{});assert.equal(f.stage.style.values.size,0);assert.equal(f.rootListeners.size,0);assert.equal(f.winListeners.size,0);assert.equal(f.docListeners.size,0);
});

test('reduced motion is a settled state rather than a hidden scene',()=>{
 const f=fixture();f.doc.documentElement.dataset.reducedMotion='true';const stop=mountCinematicAtmosphere(f.root,f.clock);
 assert.equal(f.stage.style.values.get('--cinema-ground'),'20 18 14');assert.equal(f.stage.style.values.get('--cinema-open'),'1.0000');assert.equal(f.stage.dataset.cinematicQuiet,'true');stop();
});
