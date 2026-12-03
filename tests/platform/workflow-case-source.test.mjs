import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {SLIDER} from '../../public/js/workflow-case-engine.js';
const read=path=>fs.readFileSync(new URL('../../'+path,import.meta.url),'utf8');
const originals={
 'engine.ts':'05ab33971b9342507281a15a85d0cb60de8534148709788b3f53589282cd24b9',
 'shaders.ts':'42d6d95ec755bc25d4a6ce325d7bc7aece23a51bfe9d0a3bba17eba4aabc792f',
 'data.ts':'ee723bdda9f34192024937cee8a77fbb6a7ac5a6d74c22c88e12bb628dfe8fe5',
 'cases.scss':'e4d9d9777d0e97538b666dfd3755d0651a93b4bd3c5f00814e67f54cef3d3d12',
 'bgLooks.ts':'1f1cfdd0a88ac4809c8b127fde109585278514b3613a9cd3adc958ec0ead6cef',
};
test('supplied Case Transitions sources retain their archive SHA-256 digests',()=>{
 for(const [name,digest] of Object.entries(originals))assert.equal(createHash('sha256').update(read('vendor/case-transitions/'+name)).digest('hex'),digest,name);
});
test('workflow shader variant reaches production and preserves original entry timing',()=>{
 const original=read('src/workflow/shaders.ts'),bundle=read('public/js/workflow-case-engine.js');
 for(const name of ['vertexShader','fragmentShader','galleryVertexShader','galleryFragmentShader']){
  const pattern=new RegExp('(?:const|var) '+name+' =\\s*(`[^`]*`)');
  assert.equal(bundle.match(pattern)?.[1],original.match(pattern)?.[1],name);
 }
 assert.equal(SLIDER.entryMs,1800);assert.equal(SLIDER.entryStartPx,129);
});
test('the shipped workflow engine excludes the unrelated reference demo project data',()=>{
 const bundle=read('public/js/workflow-case-engine.js');
 assert.doesNotMatch(bundle,/BG_LOOKS|LOOK_VIDEOS|assets\/stills\/bg-|Retro Military|Surreal Nature/);
});

test('the native reader clips its own photograph while the same rail mesh remains painted',()=>{
 const bundle=read('public/js/workflow-case-engine.js');
 const stage=read('public/js/workflow-case-stage.js');
 const css=read('public/css/workflow-canvas.css');
 assert.match(bundle,/if \(nativeTrack && openPhase !== "idle"\) return;/);
 assert.doesNotMatch(bundle,/uniform float surfaceMix|liftTextures|0\.090196,0\.074510/);
 assert.doesNotMatch(stage,/dialog\.append\(canvas/);
 assert.doesNotMatch(css+stage,/--workflow-rail-opacity/);
 assert.match(stage,/dialog\.style\.clipPath=curtainClip\(value\)/);
 assert.match(stage,/motion\.run\(\{target:dialog,opening,from:coverage/);
 assert.match(read('public/js/workflow-canvas.js'),/skipEntry:true/);
 assert.doesNotMatch(stage,/dialog\.style\.opacity/);
 assert.match(css,/#workflow-case-dialog::backdrop\{background:transparent;/);
 assert.doesNotMatch(css,/data-workflow-(?:settled|keyboard|case-open)[^{]*\.workflow-case-canvas\s*\{[^}]*visibility:hidden/);
 assert.match(css,/not\(\[data-workflow-motion=static\]\) \.workflow-journey-card\{opacity:0;pointer-events:none/);
 assert.match(css,/data-workflow-settled\] \.workflow-journey-card\[data-workflow-current=true\]\{pointer-events:auto\}/);
 assert.match(css,/\.workflow-case-scroll\{[^}]+border:0;background:transparent/);
 assert.doesNotMatch(css,/#workflow-case-dialog .*workflow-case-scroll\{background:/);
});

test('workflow variant removes Z rotation and back faces while bounding each curved depth band',()=>{
 const source=read('vendor/case-transitions/shaders.ts');
 const expected=source.replace('float bulgeAmount=.2;','float bulgeAmount=0.0;')

 .replace('uniform int backFace;','').replace('if(backFace==1){coords*=rotateMatrix_1(radians(-180.),vec3(1.0,0.0,0.0),center(planeSize));}','')
 .replace('rotateMatrix_1(radians(25.*fadeOut*0.5*fadeDirMod),vec3(0.0,0.0,1.0),vec3(0.0))*','')
 .replace('coords*=rotateMatrix_1(radians(25.*relProgress*curveAmount*1.2),vec3(0.0,0.0,1.0),bottomLeft(planeSize));','')
 .replace('coords*=rotateMatrix_1(radians(30.*relProgress*curveAmount*1.2),vec3(0.0,0.0,1.0),vec3(0.0));','')
 .replace('vec4 position=modelViewMatrix*coords;','coords.z=0.2*coords.z/sqrt(coords.z*coords.z+0.04);vec4 position=modelViewMatrix*coords;');
 const shaders=read('src/workflow/shaders.ts');
 for(const name of ['vertexShader','galleryVertexShader','galleryFragmentShader']){
  const part=new RegExp('export const '+name+' =\\s*(`[^`]*`)');
  assert.equal(shaders.match(part)?.[1],expected.match(part)?.[1],name);
 }
});
test('glass blurs stage-space photography while sampling card ink at native resolution',()=>{
 const shader=read('src/workflow/shaders.ts'),engine=read('public/js/workflow-case-engine.js');
 assert.match(shader,/vec4 face = texture2D\(image, uv\)/);
 assert.match(shader,/gl_FragCoord.xy \/ glassBuffer/);
 assert.match(shader,/texture2D\(glassPhotoA, screen\)/);
 assert.doesNotMatch(shader,/frost\(image,/);
 assert.match(engine,/blendFuncSeparate\(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA\)/);
});

test('card and expanded reader use the same panel tint, blur radius and photographic veil',()=>{
 const card=read('public/css/workflow-canvas.css'),detail=read('public/css/reference-project-reveal.css');
 const glass=read('public/js/workflow-glass.js');
 const shader=read('src/workflow/shaders.ts');
 assert.match(detail,/:where\(#chapter-workflows,#workflow-case-dialog\)\s*\{[^}]+--workflow-glass-alpha:\.56;/);
 for(const token of ['--round-panel-rgb:24 19 16','--round-panel-blur:22px','--workflow-glass-saturation:1.35','--workflow-glass-border:rgba(255,240,228,.16)'])assert.ok(detail.includes(token));
 for(const css of [card,detail])for(const token of ['var(--workflow-glass-fill)','var(--workflow-glass-filter','var(--workflow-glass-border)','background:var(--workflow-photo-veil)'])assert.ok(css.includes(token),token);
 assert.ok(glass.includes("getPropertyValue('--workflow-glass-saturation')"));
 assert.ok(glass.includes('glassPlate(photo,images[i],scene,width,height)'));
 assert.ok(glass.includes('glassPlate(decoded.glass,source,scene,width,height)'));
 assert.ok(shader.includes('texture2D(glassPhotoA, screen).rgb'));
 assert.ok(glass.includes("getPropertyValue('--round-panel-blur')"));
 for(const stop of ['angle','start','mid','stop','end']){
  assert.ok(detail.includes('var(--workflow-veil-'+stop+')'));
  assert.ok(glass.includes("getPropertyValue('--workflow-veil-"+stop+"')"));
 }
});

test('native folds use every display frame and an earlier RAF timestamp cannot reverse them',async t=>{
 const {createSlider}=await import('../../public/js/workflow-case-engine.js');
 let now=100,raf=null,motion,ready;
 t.mock.method(performance,'now',()=>now);
 const noOp=()=>{},globals={
  window:{setTimeout:()=>1,clearTimeout:noOp,devicePixelRatio:1},document:new EventTarget(),
  requestAnimationFrame:fn=>{raf=fn;return 1;},cancelAnimationFrame:()=>{raf=null;},
  IntersectionObserver:class{observe(){} disconnect(){}},
 };
 for(const [key,value] of Object.entries(globals)){
  const saved=Object.getOwnPropertyDescriptor(globalThis,key);
  Object.defineProperty(globalThis,key,{value,configurable:true});
  t.after(()=>{if(saved)Object.defineProperty(globalThis,key,saved);else delete globalThis[key];});
 }
 const gl=new Proxy({},{
  get(_,name){
   if(name===name.toUpperCase())return 1;
   if(name.startsWith('create'))return ()=>({});
   if(name.startsWith('get'))return ()=>1;
   return noOp;
  },
 });
 const canvas={clientWidth:640,clientHeight:480,style:{},getContext:()=>gl};
 const loaded=new Promise(resolve=>{ready=resolve;});
 const slider=createSlider(canvas,{nativeTrack:true,projects:[{id:'one',image:{},imageSize:{width:320,height:240},gallery:[]}],onReady:ready,onFrame:noOp,onMotion:state=>{motion=state;}});
 try{
  await loaded;
  now=250;slider.playEntry();
  // The first frame timestamp can precede resuming the animation.
  raf(240);assert.equal(motion.entry,.001);
  now=260;raf(260);assert.ok(Math.abs(motion.entry-(.001+10/SLIDER.entryMs))<1e-9);
  // Display timestamps can jitter around the 8.33ms interval of a 120Hz screen.
  now=267.8;raf(now);assert.ok(Math.abs(motion.entry-(.001+17.8/SLIDER.entryMs))<1e-9);
  now=276.7;raf(now);assert.ok(Math.abs(motion.entry-(.001+26.7/SLIDER.entryMs))<1e-9);
  now=1000;raf(1000);assert.ok(Math.abs(motion.entry-(.001+74.7/SLIDER.entryMs))<1e-9,'a long pause advances a maximum of 48ms');
  while(motion.entry<1){now+=48;raf(now);}
  assert.equal(motion.locked,false);
 }finally{slider.destroy();}
});
