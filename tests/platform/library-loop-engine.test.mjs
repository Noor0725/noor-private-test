import test from 'node:test';
import assert from 'node:assert/strict';
import {createVerticalLoop} from '../../public/js/library-loop-engine.js';

function rig(count, initialIndex = 0) {
  let time = 0;
  let serial = 0;
  let resize;
  const frames = new Map();
  const timers = new Map();
  const seen = [];
  class Node {
    style = {};
    dataset = {};
    attrs = new Map();
    events = new Map();
    children = [];
    addEventListener(type, handle) { this.events.set(type, handle); }
    emit(type, event) { this.events.get(type)?.(event); }
    setAttribute(key, value) { this.attrs.set(key, value); }
    getAttribute(key) { return this.attrs.get(key); }
    append(...nodes) {
      for (const node of nodes) node.parent = this;
      this.children.push(...nodes);
    }
    replaceChildren() { this.children = []; }
    remove() { this.parent.children = this.parent.children.filter(node => node !== this); }
    setPointerCapture() { this.captured = true; }
    hasPointerCapture() { return this.captured; }
    releasePointerCapture() { this.captured = false; }
    closest() { return this; }
    contains(target) { return target?.parent === content; }
    focus() { this.focused = true; }
  }
  const win = Object.assign(new Node(), {
    innerWidth: 390, matchMedia: () => ({matches:false}),
    getComputedStyle: () => ({height:'64px'}),
    requestAnimationFrame: fn => (frames.set(++serial, fn), serial),
    cancelAnimationFrame: id => frames.delete(id),
    setTimeout: (fn, delay) => (timers.set(++serial, {fn, time:time+delay}), serial),
    clearTimeout: id => timers.delete(id),
    ResizeObserver: class {
      constructor(callback) { resize = callback; }
      observe() {}
      disconnect() { resize = null; }
    }
  });
  const doc = {defaultView:win, createElement:() => new Node()};
  const container = Object.assign(new Node(), {ownerDocument:doc,clientHeight:512});
  const content = new Node();
  const items = Array.from({length:count}, (_, i) => ({text:`文件 ${i}.md`, link:'#/library?selected='+i, img:'cover-'+i}));
  const loop = createVerticalLoop({container,content,items,initialIndex,onActive:item => seen.push(item)});
  const selected = () => content.children.filter(row => row.getAttribute('aria-selected')==='true');
  function advance(ms = 16) {
    time += ms;
    for (const [id, timer] of timers) if (timer.time <= time) { timers.delete(id); timer.fn(); }
    for (const [id, frame] of [...frames]) { frames.delete(id); frame(time); }
  }
  function settle() {
    for (let i=0; (frames.size || timers.size) && i<120; i++) advance();
    assert.equal(frames.size + timers.size, 0);
  }
  function wheel(deltaY, overrides = {}) {
    let intercepted = false;
    container.emit('wheel', {deltaY,deltaX:0,cancelable:true,preventDefault:() => intercepted=true,...overrides});
    return intercepted;
  }
  function pointer(type, y, extra = {}) {
    container.emit(type, {isPrimary:true,button:0,pointerId:1,pointerType:'touch',clientX:72,clientY:y,timeStamp:time,...extra});
  }
  function click(target) {
    let stopped = false;
    win.emit('click', {target,detail:1,button:0,preventDefault:() => stopped=true,stopImmediatePropagation(){}});
    return stopped;
  }
  return {container,content,items,loop,seen,selected,wheel,pointer,click,advance,settle,
    pending: () => frames.size + timers.size,
    resize(height) { container.clientHeight=height; resize(); }
  };
}

for (const count of [1,2,57]) {
  test(`${count} result(s) remain covered and centered across both seams and resizes`, () => {
    const env = rig(count);
    let expected = 0;
    for (const delta of [-600,-600,600,600,600]) {
      assert.equal(env.wheel(delta), true);
      env.settle();
      expected = (expected + Math.sign(delta) + count) % count;
      assert.equal(env.loop.index(), expected);
      assert.equal(env.selected().length, 1);
      const [row] = env.selected();
      assert.equal(row.style.transform,'translateY(-32px)');
      assert.equal(row.style.filter,'none');
      assert.equal(row.style.opacity,'1');
      assert.equal(row.getAttribute('aria-hidden'),'false');
      assert.equal(row.href,env.items[expected].link);
      assert.equal(env.seen.at(-1),env.items[expected]);
      assert.match(env.items[expected].text,/\.md$/);
    }
    env.resize(692);
    const boxes=env.content.children.map(row=>parseFloat(row.style.transform.match(/[-\d.]+/)[0]));
    assert.ok(Math.min(...boxes) <= -346);
    assert.ok(Math.max(...boxes) + 64 >= 346);
    assert.equal(env.content.children.length,15);
    env.loop.destroy();
    assert.equal(env.pending(),0);
  });
}

test('tracks small input continuously and bounds a long wheel burst', () => {
  const env = rig(57, 16);
  const row = env.selected()[0];
  assert.equal(env.wheel(28), true);
  env.advance();
  assert.notEqual(row.style.transform, 'translateY(-32px)');
  for (let i=0; i<60; i++) { env.wheel(320); env.advance(8); }
  env.settle();
  assert.equal(env.loop.index(), 18);
  assert.equal(env.wheel(10,{ctrlKey:true}), false);
  assert.equal(env.wheel(10,{deltaX:45}), false);
  env.loop.destroy();
});

test('positive drags are bounded, prevent a click, and leave the edge gesture to the browser', () => {
  const env = rig(12, 4);
  env.pointer('pointerdown', 440);
  env.advance(16);
  env.pointer('pointermove', 380);
  env.advance(16);
  env.pointer('pointermove', 85);
  env.pointer('pointerup', 85);
  assert.equal(env.click(env.selected()[0]), true);
  env.settle();
  assert.ok(env.loop.index() > 4 && env.loop.index() <= 7);

  const current = env.loop.index();
  env.pointer('pointerdown', 440,{clientX:15});
  env.advance(16);
  env.pointer('pointermove', 355,{clientX:92});
  env.pointer('pointerup', 355,{clientX:92});
  env.settle();
  assert.equal(env.loop.index(),current);

  const other = env.content.children.find(row => row.getAttribute('aria-hidden')==='false' && row !== env.selected()[0]);
  env.pointer('pointerdown', 440);
  env.pointer('pointerup', 440);
  assert.equal(env.click(other),false);
  assert.equal(env.loop.index(),Number(other.dataset.index));
  assert.equal(env.container.focused,true);
  env.loop.destroy();
});
