import test from 'node:test';
import assert from 'node:assert/strict';
import {openingKineticValues as values} from '../../public/js/opening-kinetic.js';
test('opening reverses typography and completes its drawing without changing playback time',()=>{
 const start=values(0),middle=values(.5),end=values(1);
 assert.equal(start['--opening-scale'],'1.0000');assert.equal(end['--opening-scale'],'0.5800');
 assert.equal(start['--opening-control-x'],'-15.000%');assert.equal(end['--opening-control-x'],'10.000%');
 assert.equal(start['--opening-archive-x'],'15.000%');assert.equal(end['--opening-archive-x'],'-10.000%');
 assert.equal(middle['--opening-rotate'],'-2.500deg');assert.equal(end['--opening-rotate'],'-0.000deg');
 assert.equal(start['--opening-draw'],'1.0000');assert.equal(end['--opening-draw'],'0.0000');
 assert.equal(start['--opening-slice-opacity'],'0.0000');assert.equal(end['--opening-slice-opacity'],'0.0000');
 assert.deepEqual(values(-3),start);assert.deepEqual(values(8),end);assert.deepEqual(values(NaN),start);
});

test('opening typography stays visible through the signature exit and keeps moving',()=>{
 const tail=[.78,.85,.92,1].map(values);
 assert.equal(tail.at(-1)['--opening-gesture-opacity'],'0.0000');
 for(let i=0;i<tail.length;i++){
  assert.ok(Number(tail[i]['--opening-type-opacity'])>=.76,'the backdrop must remain painted until it scrolls out');
  if(i){assert.ok(Number(tail[i]['--opening-type-opacity'])>=Number(tail[i-1]['--opening-type-opacity']));assert.notEqual(tail[i]['--opening-control-x'],tail[i-1]['--opening-control-x']);}
 }
});
