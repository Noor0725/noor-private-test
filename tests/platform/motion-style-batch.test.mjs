import test from 'node:test';
import assert from 'node:assert/strict';
import {createMotionStyleBatch,withMotionStyleFrame} from '../../public/js/motion-style-batch.js';

test('independent scene reads complete before shared frame writes, without a frame of lag',()=>{
 const events=[],element={style:{setProperty:(key,value)=>events.push(['write',key,value])}};
 const first=createMotionStyleBatch(),second=createMotionStyleBatch();
 withMotionStyleFrame(()=>{
  events.push(['read','first']);const a=first();a.set(element,'--first','1');a.flush();
  withMotionStyleFrame(()=>{events.push(['read','second']);const b=second();b.set(element,'--second','2');b.flush();});
  assert.deepEqual(events,[['read','first'],['read','second']]);
 });
 assert.deepEqual(events,[['read','first'],['read','second'],['write','--first','1'],['write','--second','2']]);
});

test('a failed subscriber does not leave later mounts deferred or lose already queued styles',()=>{
 const writes=[],element={style:{setProperty:(key,value)=>writes.push([key,value])}},next=createMotionStyleBatch();
 assert.throws(()=>withMotionStyleFrame(()=>{const a=next();a.set(element,'--value','1');a.flush();throw Error('subscriber');}));
 assert.deepEqual(writes,[['--value','1']]);
 const b=next();b.set(element,'--value','2');b.flush();
 assert.deepEqual(writes,[['--value','1'],['--value','2']]);
});

test('batch defers writes and skips saturated values without losing updates',()=>{
 const writes=[];const element={style:{setProperty:(key,value)=>writes.push([key,value])}};
 const next=createMotionStyleBatch();
 const first=next();first.set(element,'--progress','0.000');first.set(element,'--shift','0px');
 assert.equal(writes.length,0);first.flush();assert.equal(writes.length,2);
 const same=next();same.set(element,'--progress','0.000');same.set(element,'--shift','0px');same.flush();
 assert.equal(writes.length,2);
 const moved=next();moved.set(element,'--progress','0.500');moved.set(element,'--shift','0px');moved.flush();
 assert.deepEqual(writes.at(-1),['--progress','0.500']);assert.equal(writes.length,3);
 const back=next();back.set(element,'--progress','0.000');back.flush();
 assert.deepEqual(writes.at(-1),['--progress','0.000']);
});

test('synthetic scrolling preserves chapter values while reducing unchanged writes',()=>{
 let writes=0,baselineWrites=0;
 const next=createMotionStyleBatch();
 const chapters=Array.from({length:9},()=>{
  const values=new Map();
  return {values,style:{setProperty:(name,value)=>{writes++;values.set(name,value);}}};
 });
 for(let frame=0;frame<120;frame++){
  const batch=next(),expected=[];
  for(let i=0;i<chapters.length;i++){
   const top=i*1800-frame*20,height=1800,viewport=900;
   const progress=Math.max(0,Math.min(1,(viewport-top)/(viewport+height)));
   const pair=[progress.toFixed(3),`${((progress-.5)*60).toFixed(2)}px`];expected.push(pair);
   batch.set(chapters[i],'--chapter-progress',pair[0]);batch.set(chapters[i],'--atmosphere-shift',pair[1]);baselineWrites+=2;
  }
  batch.flush();
  chapters.forEach((chapter,i)=>assert.deepEqual([chapter.values.get('--chapter-progress'),chapter.values.get('--atmosphere-shift')],expected[i]));
 }
 assert.ok(writes<baselineWrites/2,`optimized ${writes}, baseline ${baselineWrites}`);
 console.log(`synthetic 120 frames: ${baselineWrites} unconditional writes vs ${writes} changed-value writes`);
});
