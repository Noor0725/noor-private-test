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
