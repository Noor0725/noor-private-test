import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {mountProjectAperture,animateProjectOculus} from '../../public/js/project-oculus.js';
import {projectApertureAt,projectAperturePath} from '../../public/js/project-aperture-geometry.js';

const css=fs.readFileSync(new URL('../../public/css/flow-layout-refinements.css',import.meta.url),'utf8');
const controller=fs.readFileSync(new URL('../../public/js/project-oculus.js',import.meta.url),'utf8');

test('theatre geometry stays identical through every film phase',()=>{
 const start=projectApertureAt(0),path=projectAperturePath(start,800,800/1.24);
 for(const t of [0,.01,1,2,3,4,5,6.291667,100,NaN]){
  assert.deepEqual(projectApertureAt(t),start);
  assert.equal(projectAperturePath(projectApertureAt(t),800,800/1.24),path);
 }
 assert.ok(start.cx-start.rx>0&&start.cx+start.rx<1);
 assert.ok(start.cy-start.ry>0&&start.cy+start.ry<1);
});

test('rim, text and image use one measured path without playback hooks',()=>{
 let resizeCallback,removed=false,disconnected=false,nextId=0;
 const frames=new Map(),attributes=new Map(),styles=new Map();
 const path={setAttribute:(k,v)=>attributes.set('path:'+k,v)};
 const text={textContent:''};
 const svg={classList:{add(){}},setAttribute:(k,v)=>attributes.set('svg:'+k,v),querySelector:q=>q==='path'?path:text,remove:()=>{removed=true;}};
 const image={style:{set clipPath(v){styles.set('clip-path',v);},removeProperty:k=>styles.delete(k)}};
 const aperture={offsetWidth:800,offsetHeight:600,getBoundingClientRect(){return {width:this.offsetWidth,height:this.offsetHeight};},querySelector:q=>q==='.demo-parallax-media'?image:null,append(){}};
 const win={ResizeObserver:class{constructor(fn){resizeCallback=fn;}observe(){}disconnect(){disconnected=true;}},requestAnimationFrame:fn=>{frames.set(++nextId,fn);return nextId;},cancelAnimationFrame:id=>frames.delete(id)};
 const section={dataset:{},querySelector:q=>q==='.demo-media'?aperture:null,ownerDocument:{defaultView:win,createElementNS:()=>svg}};
 const stop=mountProjectAperture(section);
 assert.equal(section.dataset.apertureAdaptive,'stable');
 const first=attributes.get('path:d');assert.ok(first);
 assert.equal(styles.get('clip-path'),`path('${first}')`);
 assert.ok(text.textContent.includes('NOOR PROJECTS'));
 assert.doesNotMatch(controller,/currentTime|requestVideoFrameCallback|startOffset[^\n]*shape\.time/);
 aperture.offsetWidth=640;aperture.offsetHeight=480;resizeCallback();
 for(const fn of frames.values())fn();frames.clear();
 assert.notEqual(attributes.get('path:d'),first);
 assert.equal(styles.get('clip-path'),`path('${attributes.get('path:d')}')`);
 stop();assert.ok(removed&&disconnected);assert.equal(frames.size,0);
 assert.equal(styles.size,0);assert.equal(section.dataset.apertureAdaptive,undefined);
});

test('scroll animation does not transform the theatre frame or lettering',()=>{
 const calls=[];const ledger={querySelectorAll:()=>[]};
 animateProjectOculus({querySelector:q=>q==='.night-project-ledger'?ledger:null},{gsap:{timeline:()=>({fromTo:(...args)=>calls.push(args)})}});
 assert.equal(calls.length,2);assert.ok(calls.every(args=>Array.isArray(args[0])));
 assert.equal(controller.includes('gsap.fromTo(aperture'),false);
 assert.doesNotThrow(()=>mountProjectAperture(null)());
});

test('selected 02 is near-black, top-bleed and oval; all overrides stay chapter-scoped',()=>{
 const project=css.split('/* 04:')[0];
 assert.match(project,/--study-ground:#07090a;--night-bg:#07090a/);
 assert.match(project,/aspect-ratio:1\.24!important/);
 assert.match(project,/--project-bleed:clamp\(100px,14dvh,160px\)/);
 assert.match(project,/grid-template-columns:minmax\(0,\.38fr\) minmax\(0,\.62fr\)/);
 assert.match(project,/\.study-primary :is\(\.chapter-video-stage,\.chapter-video-fallback,video,img\)/);
 assert.doesNotMatch(project,/#chapter-(?:approvals|artifacts|activity|overview)/);
 assert.doesNotMatch(project,/aspect-ratio:1 \/ 1!important/);
});
