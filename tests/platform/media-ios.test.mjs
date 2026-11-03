import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chapterVideoMarkup, CHAPTER_VIDEOS} from '../../public/js/chapter-video.js';
import {streamVideoMarkup} from '../../public/js/stream-video.js';

class Element extends EventTarget {
 constructor() { super(); this.dataset = {}; this.attributes = new Map(); }
 setAttribute(name, value) { this.attributes.set(name, value); }
 removeAttribute(name) { this.attributes.delete(name); }
}
async function fixture({reduced = false, paused = false} = {}) {
 const originals = new Map(['window', 'document', 'navigator', 'localStorage'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
 const window = new Element(), document = new Element(), motion = new Element();
 motion.matches = reduced;
 window.matchMedia = () => motion;
 window.innerHeight = 800;
 let sequence = 0;
 const frames = new Map();
 window.requestAnimationFrame = fn => { frames.set(++sequence, fn); return sequence; };
 window.cancelAnimationFrame = id => frames.delete(id);
 document.hidden = false;
 document.documentElement = new Element();
 const storage = {getItem: () => JSON.stringify({paused}), setItem() {}};
 for (const [key, value] of Object.entries({window, document, navigator: {}, localStorage: storage})) Object.defineProperty(globalThis, key, {value, configurable: true});
 const root = new Element();
 const entries = ['overview', 'projects'].map((id, index) => {
  const figure = new Element(), video = new Element(), stage = new Element(), status = new Element();
  let top = index * 1000;
  stage.getBoundingClientRect = () => ({top, height: 700, bottom: top + 700});
  figure.dataset.videoId = id;
  Object.assign(video, {paused: true, currentTime: 0, duration: 10, readyState: 0, seeking: false, seekable: {length: 0}, buffered: {length: 0}, playCalls: 0, loadCalls: 0, reject: true});
  video.load = () => { video.loadCalls++; };
  video.pause = () => { video.paused = true; };
  video.play = () => {
   video.playCalls++;
   assert.equal(video.defaultMuted, true);
   assert.equal(video.muted, true);
   if (video.reject) return Promise.reject(new Error('NotAllowedError'));
   video.paused = false;
   return Promise.resolve();
  };
  figure.querySelector = selector => ({'[data-chapter-video-media]': video, '[data-chapter-video-stage]': stage, '[data-chapter-video-status]': status}[selector]);
  return {figure, video, status, move: value => { top = value; }};
 });
 root.querySelectorAll = selector => selector === '[data-chapter-video]' ? entries.map(entry => entry.figure) : [];
 const {mountChapterVideos} = await import(`../../public/js/chapter-video.js?test=${Math.random()}`);
 const cleanup = mountChapterVideos(root, {warmAsset: () => false});
 const flush = async () => { const pending = [...frames.values()]; frames.clear(); pending.forEach(fn => fn()); await Promise.resolve(); await Promise.resolve(); };
 return {window, document, entries, flush, cleanup() { cleanup(); for (const [key, descriptor] of originals) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key]; } }};
}

test('every video template has muted inline autoplay and loop without eager chapter sources', () => {
 for (const markup of [...Object.keys(CHAPTER_VIDEOS).map(chapterVideoMarkup), streamVideoMarkup()]) {
  const tag = markup.match(/<video\b[^>]*>/)[0];
  for (const attr of ['muted', 'playsinline', 'webkit-playsinline', 'autoplay', 'loop']) assert.match(tag, new RegExp(`\\s${attr}(?:\\s|>)`));
 }
 assert.match(chapterVideoMarkup('overview'), /preload="none"/);
 assert.doesNotMatch(chapterVideoMarkup('overview').match(/<video\b[^>]*>/)[0], /\ssrc=/);
});

test('autoplay refusal stays silent; first touch retries visible media only and respects manual pause', async () => {
 const f = await fixture();
 try {
  await f.flush();
  const [first, second] = f.entries;
  assert.equal(first.video.playCalls, 1);
  assert.equal(first.status.hidden, true);
  assert.equal(first.status.textContent, '');
  assert.equal(second.video.loadCalls, 0);
  first.video.reject = false;
  f.window.dispatchEvent(new Event('touchstart'));
  assert.equal(first.video.playCalls, 2, 'retry is synchronous in gesture');
  await f.flush();
  first.video.dispatchEvent(new Event('click'));
  f.window.dispatchEvent(new Event('scroll'));
  await f.flush();
  assert.equal(first.video.playCalls, 2, 'manual pause is never undone by gesture');
  assert.equal(second.video.loadCalls, 0);
  assert.equal(first.video.loop, true);
  assert.equal(first.video.playsInline, true);
  f.cleanup();
  f.window.dispatchEvent(new Event('touchstart'));
  assert.equal(first.video.playCalls, 2);
 } catch (error) { f.cleanup(); throw error; }
});

test('scroll fallback retries a blocked visible clip, then pauses when it leaves the viewport', async () => {
 const f = await fixture();
 try {
  await f.flush();
  const [first] = f.entries;
  first.video.reject = false;
  f.window.dispatchEvent(new Event('scroll'));
  assert.equal(first.video.playCalls, 2);
  await f.flush();
  first.move(-1000);
  f.window.dispatchEvent(new Event('scroll'));
  await f.flush();
  assert.equal(first.video.paused, true);
 } finally { f.cleanup(); }
});

for (const setting of [{reduced: true}, {paused: true}]) test(`gesture fallback respects ${JSON.stringify(setting)}`, async () => {
 const f = await fixture(setting);
 try {
  await f.flush();
  f.window.dispatchEvent(new Event('touchstart'));
  f.window.dispatchEvent(new Event('scroll'));
  await f.flush();
  for (const {video} of f.entries) { assert.equal(video.playCalls, 0); assert.equal(video.loadCalls, 0); }
 } finally { f.cleanup(); }
});

test('local preview retries silently and removes gesture listeners on cleanup', async () => {
 const source = await readFile(new URL('../../public/js/stream-video.js', import.meta.url), 'utf8');
 assert.match(source, /video\.defaultMuted = true/);
 assert.match(source, /document\.hidden \|\| !visible\(\) \|\| reduced\(\) \|\| sync\.checked \|\| userPaused/);
 for (const event of ['touchstart', 'scroll']) {
  assert.ok(source.includes(`addEventListener('${event}', retryVisiblePlayback, {passive: true, once: true})`));
  assert.ok(source.includes(`removeEventListener('${event}', retryVisiblePlayback)`));
 }
});

async function streamFixture({reduced = false} = {}) {
 const names = ['window', 'document', 'MutationObserver', 'cancelAnimationFrame', 'requestAnimationFrame'];
 const originals = new Map(names.map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
 const window = new Element(), document = new Element(), motion = new Element(), section = new Element();
 motion.matches = reduced;
 window.innerHeight = 800;
 window.matchMedia = () => motion;
 document.documentElement = new Element();
 document.hidden = false;
 let top = 0;
 section.getBoundingClientRect = () => ({top, bottom: top + 600, height: 600});
 section.classList = {toggle() {}};
 const parts = Object.fromEntries(['file', 'media', 'stage', 'controls', 'status', 'note', 'play', 'sync', 'clear'].map(key => [key, new Element()]));
 const video = parts.media;
 Object.assign(video, {paused: true, currentTime: 0, duration: 10, plays: 0, reject: true,
  load() {}, pause() { if (!this.paused) { this.paused = true; this.dispatchEvent(new Event('pause')); } },
  play() { this.plays++; assert.equal(this.defaultMuted, true); assert.equal(this.muted, true); if (this.reject) return Promise.reject(new Error('NotAllowedError')); this.paused = false; this.dispatchEvent(new Event('play')); return Promise.resolve(); }
 });
 section.querySelector = selector => parts[selector.match(/data-stream-video-(.+)\]/)[1]];
 const root = {querySelector: () => section};
 const values = {window, document, MutationObserver: class {observe() {} disconnect() {}}, cancelAnimationFrame() {}, requestAnimationFrame: () => 1};
 for (const [key, value] of Object.entries(values)) Object.defineProperty(globalThis, key, {value, configurable: true});
 const {mountStreamVideo} = await import(`../../public/js/stream-video.js?test=${Math.random()}`);
 const cleanup = mountStreamVideo(root);
 parts.file.files = [new File(['video'], 'local.mp4', {type: 'video/mp4'})];
 parts.file.dispatchEvent(new Event('change'));
 video.dispatchEvent(new Event('loadedmetadata'));
 return {window, document, video, parts, move: value => { top = value; }, cleanup() { cleanup(); for (const [key, descriptor] of originals) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key]; } }};
}

test('local preview gesture is silent, honors manual pause, and pauses offscreen', async () => {
 const f = await streamFixture();
 try {
  const status = f.parts.status.textContent;
  f.window.dispatchEvent(new Event('touchstart'));
  assert.equal(f.video.plays, 1);
  await Promise.resolve();
  assert.equal(f.parts.status.textContent, status);
  f.video.reject = false;
  f.window.dispatchEvent(new Event('scroll'));
  assert.equal(f.video.plays, 2);
  assert.equal(f.video.paused, false);
  f.parts.play.dispatchEvent(new Event('click'));
  assert.equal(f.video.paused, true);
  f.window.dispatchEvent(new Event('touchstart'));
  assert.equal(f.video.plays, 2);
  f.parts.play.dispatchEvent(new Event('click'));
  assert.equal(f.video.paused, false);
  f.move(-1000);
  f.window.dispatchEvent(new Event('scroll'));
  assert.equal(f.video.paused, true);
 } finally { f.cleanup(); }
});

test('local preview reduced-motion preference blocks gesture autoplay', async () => {
 const f = await streamFixture({reduced: true});
 try {
  f.window.dispatchEvent(new Event('touchstart'));
  f.window.dispatchEvent(new Event('scroll'));
  assert.equal(f.video.plays, 0);
 } finally { f.cleanup(); }
});
