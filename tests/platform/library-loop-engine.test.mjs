import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {build} from 'esbuild';
import {createVerticalLoop as adapted} from '../../public/js/library-loop-engine.js';
const compiled=await build({entryPoints:['vendor/infinite-vertical-loop/engine.ts'],bundle:true,write:false,format:'esm',target:'es2022'});
const {createVerticalLoop:reference}=await import('data:text/javascript;base64,'+Buffer.from(compiled.outputFiles[0].text).toString('base64'));
function rig(mobile){
 let viewportHeight=900,now=0,serial=0,frame=new Map(),timers=new Map(),links=[];const events=new Map();
 const cl=()=>{const set=new Set();return {add:(...v)=>v.forEach(x=>set.add(x)),remove:(...v)=>v.forEach(x=>set.delete(x)),contains:x=>set.has(x)}};
 const eventNode=()=>({style:{},classList:cl(),addEventListener:(k,f)=>events.set(k,f),removeEventListener:k=>events.delete(k)});
 const cadre=eventNode(),container={...eventNode(),getBoundingClientRect:()=>({top:0,bottom:viewportHeight,height:viewportHeight})};
 const content={style:{},get scrollHeight(){return links.reduce((s,l)=>s+l.offsetHeight,0)},querySelectorAll:()=>links};
 Object.defineProperty(content,'innerHTML',{set(html){let top=0;links=[...html.matchAll(/data-set="(\d+)" data-index="(\d+)"/g)].map(([,,index])=>{const height=120+Number(index)%3*14,offset=top;top+=height;return {style:{},attrs:{},setAttribute(k,v){this.attrs[k]=v;},offsetTop:offset,offsetHeight:height,classList:cl(),getAttribute:k=>k==='data-img'?'image-'+index:null,addEventListener(){},removeEventListener(){},getBoundingClientRect(){const y=Number(/translate3d\(0, ([-.\d]+)px/.exec(content.style.transform||'')?.[1]||0);return {top:offset+y,bottom:offset+y+height,height}}};});}});
 const saved=new Map(),set=(k,v)=>{saved.set(k,Object.getOwnPropertyDescriptor(globalThis,k));Object.defineProperty(globalThis,k,{value:v,writable:true,configurable:true});};
 set('window',{innerWidth:mobile?390:1440,innerHeight:900,addEventListener:(k,f)=>events.set('window:'+k,f),removeEventListener:k=>events.delete('window:'+k),...(mobile?{ontouchstart:null}:{})});set('navigator',{maxTouchPoints:mobile?1:0});
 set('Image',class{naturalWidth=800;naturalHeight=600;set src(v){Promise.resolve().then(()=>this.onload?.());}});
 set('ResizeObserver',class{observe(){}disconnect(){}});
 set('requestAnimationFrame',f=>{const id=++serial;frame.set(id,f);return id});set('cancelAnimationFrame',id=>frame.delete(id));
 set('setTimeout',(f,delay)=>{const id=++serial;timers.set(id,{f,at:now+delay});return id});set('clearTimeout',id=>timers.delete(id));
 const dateNow=Date.now;Date.now=()=>now;
 return {container,content,cadre,rows:()=>links,coverage:()=>({top:links[0]?.getBoundingClientRect().top,bottom:links.at(-1)?.getBoundingClientRect().bottom,active:links.filter(l=>l.classList.contains(mobile?'active-touch':'active-auto')).length,height:viewportHeight}),resize:h=>{viewportHeight=h;events.get('window:resize')?.();},emit:(name,e)=>events.get(name)?.(e),tick(ms=16){now+=ms;for(const [id,t]of timers)if(t.at<=now){timers.delete(id);t.f();}const next=frame;frame=new Map();for(const f of next.values())f();},sample:()=>[content.style.transform,links.findIndex(l=>l.classList.contains(mobile?'active-touch':'active-auto'))],pending:()=>frame.size,restore(){Date.now=dateNow;for(const [k,v]of saved){if(v)Object.defineProperty(globalThis,k,v);else delete globalThis[k];}}};
}
async function simulate(create,mobile){
 const env=rig(mobile),items=Array.from({length:8},(_,i)=>({text:'Item '+i,subtitle:'Metadata',img:'image-'+i,link:'#/library?selected='+i}));
 const api=create({...env,items}),samples=[];
 for(let i=0;i<1000;i++){
  if(i<300&&i%13===0)env.emit('wheel',{deltaY:i%26===0?735:-320,preventDefault(){}});
  if(i===400)env.emit('touchstart',{touches:[{clientY:700}]});
  if(i>400&&i<420)env.emit('touchmove',{touches:[{clientY:700-(i-400)*17}]});
  if(i===420)env.emit('touchend',{});
  if(i===700)env.emit('wheel',{deltaY:-4200,preventDefault(){}});
  env.tick(i%3===0?8:16);samples.push(env.sample());
 }
 await Promise.resolve();api.destroy();assert.equal(env.pending(),0);env.restore();return samples;
}
for(const mobile of [false,true])test(`${mobile?'touch':'desktop'}: 1,000 motion frames match the supplied engine exactly, including wrap and decay`,async()=>{assert.deepEqual(await simulate(adapted,mobile),await simulate(reference,mobile));});
test('the runtime includes the reference physics and uses the host for images and focus',()=>{
 const runtime=fs.readFileSync('public/js/library-loop-engine.js','utf8');
 for(const pair of ['friction: 0.95','friction: 0.9','maxSpeed: 35','maxSpeed: 20','speedLerp: 0.1','wheelScale: 0.8','touchVelocityScale: 16'])assert.ok(runtime.includes(pair),pair);
 assert.match(runtime,/COPIES = 3/);
 assert.doesNotMatch(runtime,/Retro Military|Surreal Nature|mouseenter|backgroundImage/);
});

for(const count of [1,2,3,4])test(`${count} real records stay unique and bounded through selection and resizing`,()=>{
 const env=rig(false),items=Array.from({length:count},(_,i)=>({text:'Row '+i,link:'#/library?selected='+i}));
 const api=adapted({...env,items});
 try{
  const check=index=>{
   assert.equal(env.rows().length,count);
   assert.equal(env.coverage().active,1);
   assert.equal(env.sample()[1],index);
   assert.ok(env.rows().every(row=>row.attrs['aria-hidden']==='false'));
   assert.equal(env.pending(),0);
  };
  check(0);
  api.select(-1);check(0);
  let prevented=false;
  env.emit('wheel',{deltaY:96,preventDefault(){prevented=true;}});
  assert.equal(prevented,count>1);
  check(count===1?0:1);
  api.select(count+1);check(count-1);
  env.resize(460);env.tick(180);check(count-1);
  env.emit('wheel',{deltaY:-80,preventDefault(){}});
  check(Math.max(0,count-2));
  env.resize(1300);env.tick();check(Math.max(0,count-2));
 }finally{api.destroy();assert.equal(env.pending(),0);env.restore();}
});

test('a long list keeps the same record when switching layouts and copy counts',()=>{
 const env=rig(false);
 const items=Array.from({length:6},(_,i)=>({text:'Item '+i,link:'#/library?selected='+i}));
 const api=adapted({...env,items,initialIndex:5});
 try{
  for(const height of [138,680,1850,438,850]){
   env.resize(height);env.tick();
   assert.equal(env.sample()[1]%items.length,5);
   assert.equal(env.coverage().active,1);
  }
 }finally{api.destroy();env.restore();}
});

test('library stops requesting frames at rest and wakes for selection, input and resize',()=>{
 const env=rig(false);
 const items=Array.from({length:14},(_,i)=>({text:'File '+i,link:'#/library?selected='+i}));
 const api=adapted({...env,items,initialIndex:2});
 try{
  assert.equal(env.pending(),0);
  const first=env.sample();
  api.select(11);assert.equal(env.pending(),1);env.tick(8);
  assert.notDeepEqual(env.sample(),first);assert.equal(env.pending(),0);
  env.emit('wheel',{deltaY:210,preventDefault(){}});
  env.emit('wheel',{deltaY:190,preventDefault(){}});
  assert.equal(env.pending(),1);
  for(let i=0;i<400;i++)env.tick(8);
  assert.equal(env.pending(),0);
  env.resize(1180);assert.equal(env.pending(),1);env.tick();
  assert.equal(env.coverage().active,1);assert.equal(env.pending(),0);
  env.emit('touchstart',{touches:[{clientX:200,clientY:700}]});
  env.emit('touchmove',{touches:[{clientX:200,clientY:620}]});
  assert.equal(env.pending(),1);
 }finally{api.destroy();assert.equal(env.pending(),0);env.restore();}
});
