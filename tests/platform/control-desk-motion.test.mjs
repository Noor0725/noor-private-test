import assert from 'node:assert/strict';
import test from 'node:test';
import {createControlDeskMotion} from '../../public/js/control-desk-motion.js';

function fixture() {
  const win = new EventTarget(), doc = new EventTarget(), media = new EventTarget();
  const section = new EventTarget(), styles = new Map(), frames = new Map();
  let now = 0, id = 0;
  Object.assign(win, {
    innerHeight: 900, scrollY: 32, scrollX: 0,
    performance: {now: () => now},
    matchMedia: () => media,
    MutationObserver: class {observe() {} disconnect() {}},
    scrollTo: ({top}) => {win.scrollY = top;},
    requestAnimationFrame: fn => {frames.set(++id, fn); return id;},
    cancelAnimationFrame: key => frames.delete(key),
  });
  const chapter={};
  let parent=chapter;
  const marker={replaceWith: element=>{assert.equal(element,section);parent=chapter;}};
  Object.assign(doc, {defaultView: win, documentElement: {dataset: {}},createComment:()=>marker,
    body:{append:element=>{assert.equal(element,section);parent=doc.body;}}});
  Object.assign(section, {
    ownerDocument: doc, dataset: {},before: node=>assert.equal(node,marker),
    style: {
      setProperty: (key, value) => styles.set(key, value),
      removeProperty: key => styles.delete(key),
    },
    getBoundingClientRect: () => ({top: parent===doc.body?0:1600-win.scrollY}),
  });
  const advance = elapsed => {
    now += elapsed;
    const callbacks = [...frames.values()];
    frames.clear();
    for (const fn of callbacks) fn(now);
  };
  return {isViewportLayer:()=>parent===doc.body,motion: createControlDeskMotion(section), win, section, media, styles, frames, advance};
}

test('desk reversals keep the visible edge and commit only the last intent', () => {
  const {motion, win, section, styles, frames, advance,isViewportLayer} = fixture();
  const finished = [], home = {top: 32, left: 0};
  const run = (open, label) => motion.run(open, {home, onFinish: () => finished.push(label)});
  run(true, 'first opening');
  assert.equal(isViewportLayer(),true);
  advance(160);
  const openingEdge = Number(styles.get('--cc-reveal'));
  assert.ok(openingEdge > 0 && openingEdge < 1);
  run(false, 'first closing');
  assert.equal(Number(styles.get('--cc-reveal')), openingEdge);
  advance(110);
  const closingEdge = Number(styles.get('--cc-reveal'));
  run(true, 'opened');
  assert.equal(Number(styles.get('--cc-reveal')), closingEdge);
  assert.equal(win.scrollY, home.top);
  advance(1000);
  assert.equal(section.dataset.controlPhase, 'open');
  assert.equal(win.scrollY, 1600);
  assert.equal(isViewportLayer(),false);
  assert.equal(styles.size, 0);
  run(false, 'closed');
  assert.equal(section.dataset.controlPhase, 'closing');
  assert.equal(win.scrollY, home.top);
  advance(1000);
  assert.equal(section.dataset.controlPhase, 'closed');
  assert.deepEqual(finished, ['opened', 'closed']);
  assert.equal(frames.size, 0);
});

test('native scrolling, motion preferences and cross-module navigation settle pending frames', () => {
  const {motion, section, media, win, frames, styles, advance} = fixture();
  const home = {top: 32, left: 0};
  motion.run(true);
  advance(60);
  win.dispatchEvent(new Event('wheel'));
  assert.equal(section.dataset.controlPhase, 'open');
  motion.run(false, {home});
  media.matches = true;
  media.dispatchEvent(new Event('change'));
  assert.equal(section.dataset.controlPhase, 'closed');
  motion.run(true);
  assert.equal(section.dataset.controlPhase, 'open');
  media.matches = false;
  motion.run(false, {home, onFinish: () => assert.fail('superseded close callback')});
  advance(90);
  motion.run(false, {immediate: true});
  win.scrollY = 2200;
  advance(1000);
  assert.equal(win.scrollY, 2200);
  assert.equal(frames.size, 0);
  assert.equal(styles.size, 0);
});
