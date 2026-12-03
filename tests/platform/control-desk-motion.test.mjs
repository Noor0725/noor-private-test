import assert from 'node:assert/strict';
import test from 'node:test';
import {createControlDeskMotion} from '../../public/js/control-desk-motion.js';
import {createCurtainMotion,curtainClip,curtainDuration,curtainProgress} from '../../public/js/curved-curtain.js';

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
    ownerDocument: doc, dataset: {},before: node=>assert.equal(node,marker),querySelector:()=>null,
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
  const openingEdge = styles.get('clip-path');
  assert.match(openingEdge, /^polygon\(/);
  run(false, 'first closing');
  assert.equal(styles.get('clip-path'), openingEdge);
  advance(110);
  const closingEdge = styles.get('clip-path');
  assert.notEqual(closingEdge, openingEdge);
  run(true, 'opened');
  assert.equal(styles.get('clip-path'), closingEdge);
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

test('resize and incidental input preserve the full curtain; preferences and explicit navigation settle it', () => {
  const {motion, section, media, win, frames, styles, advance} = fixture();
  const home = {top: 32, left: 0};
  motion.run(true);
  advance(120);
  win.dispatchEvent(new Event('resize'));
  const wheel = new Event('wheel', {cancelable:true});
  win.dispatchEvent(wheel);
  win.dispatchEvent(new Event('touchmove', {cancelable:true}));
  section.dispatchEvent(new Event('pointerdown'));
  assert.equal(wheel.defaultPrevented, true);
  advance(curtainDuration()-121);
  assert.equal(section.dataset.controlPhase, 'opening');
  advance(1);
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

test('the viewport curtain starts at the visible edge and uses 360ms in each direction', () => {
  assert.equal(curtainDuration(), 360);
  assert.equal(curtainClip(0), 'polygon(0 0,100% 0,'+Array.from({length:17},(_,i)=>`${100-i*6.25}% 0.000%`).join(',')+')');
  assert.match(curtainClip(1), /^polygon\(0 0,100% 0,100% 100\.000%,/);
  for (const t of [0, .05, .25, .5, .75, .99, 1]) {
    assert.equal(curtainProgress(t, true), 1 - (1-t)**3);
    assert.equal(curtainProgress(t, false), 1 - t*t);
  }
  const {win, advance, frames} = fixture();
  const motion = createCurtainMotion(win), progress = [];
  let finished = 0;
  advance(85); // Photo and layout preparation happen before the reveal starts.
  motion.run({opening:true, paint:p=>progress.push(p), finish:()=>finished++});
  assert.equal(progress[0], 0);
  const oldFrame=[...frames.values()][0];
  frames.clear();
  oldFrame(0); // rAF can report an earlier frame-start timestamp.
  assert.equal(progress.at(-1), progress[0]);
  advance(359);
  assert.equal(finished, 0);
  advance(1);
  assert.equal(finished, 1);
  assert.equal(progress.at(-1), 1);
  assert.equal(frames.size, 0);
  motion.run({opening:false, paint:p=>progress.push(p), finish:()=>finished++});
  advance(240);
  assert.equal(finished, 1);
  assert.equal(progress.at(-1), 1 - (240/360)**2);
  advance(119);
  assert.ok(progress.at(-1)>0);
  advance(1);
  assert.equal(progress.at(-1), 0);
  assert.equal(finished, 2);
  assert.equal(frames.size, 0);
});

test('a native mask and its content stay at the first frame until the browser starts playback', () => {
  const {win, section, advance} = fixture();
  let active;
  win.KeyframeEffect = class {};
  win.Animation = class {
    constructor() { active = this; this.currentTime = 0; }
    play() {}
    cancel() {}
  };
  const motion = createCurtainMotion(win), samples = [];
  let completed = false;
  motion.run({target:section,opening:true,paint:p=>samples.push(p),finish:()=>{completed=true;}});
  advance(55);
  assert.deepEqual(samples,[0,0]);
  active.currentTime=8.33;
  advance(8.33);
  assert.equal(samples.at(-1),curtainProgress(8.33/360,true));
  active.currentTime=360;
  advance(360);
  assert.equal(completed,true);
});
