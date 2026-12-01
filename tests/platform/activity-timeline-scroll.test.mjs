import test from 'node:test';
import assert from 'node:assert/strict';
import {createTimelineCarousel} from '../../public/js/activity-timeline-engine.js';

test('small and large wheel deltas move by their own distance and release the page at the end', t => {
  const frames = new Map();
  let frame = 0;
  const environment = {
    window:new EventTarget(), matchMedia:() => ({matches:false}), devicePixelRatio:1,
    getComputedStyle:() => ({color:'white'}), ResizeObserver:class {observe() {} disconnect() {}},
    requestAnimationFrame:fn => { frames.set(++frame,fn); return frame; },
    cancelAnimationFrame:id => frames.delete(id)
  };
  for (const [key,value] of Object.entries(environment)) {
    const original = Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(() => original ? Object.defineProperty(globalThis,key,original) : delete globalThis[key]);
  }
  const canvas = {clientHeight:52, getContext:() => null};
  const ruler = {setAttribute() {}, querySelector:key => key==='canvas' ? canvas : {style:{}}};
  const rail = Object.assign(new EventTarget(), {clientWidth:800, scrollWidth:2200, scrollLeft:0, style:{setProperty() {}}});
  const root = Object.assign(new EventTarget(), {classList:{add() {}}, querySelector:key => key==='.timeline-carousel' ? rail : ruler});
  const engine = createTimelineCarousel(root,{count:6,initialIndex:2,quiet:true,onSelect() {}});
  function wheel(delta) {
    const event = Object.assign(new Event('wheel',{cancelable:true}), {deltaX:0,deltaY:delta,deltaMode:0});
    rail.dispatchEvent(event);
    for (const [id,run] of [...frames]) {frames.delete(id);run(performance.now()+16);}
    return event.defaultPrevented;
  }
  try {
    const start = rail.scrollLeft;
    for (const delta of [8,39,40,42,-12]) {
      const before = rail.scrollLeft;
      assert.equal(wheel(delta),true);
      assert.equal(rail.scrollLeft,before+delta);
    }
    assert.equal(rail.scrollLeft,start+117);
    wheel(10000);
    assert.equal(rail.scrollLeft,1400);
    assert.equal(wheel(1),false);
  } finally { engine.destroy(); }
});
