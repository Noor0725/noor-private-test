import test from 'node:test';
import assert from 'node:assert/strict';
import {CHAPTER_VIDEOS, CHAPTER_VIDEO_MAX_BYTES, CHAPTER_VIDEO_PREFERENCE_KEY, fetchChapterVideoBlob, chapterVideoMarkup, chapterVideoSettingsMarkup, readChapterVideoPreferences, writeChapterVideoPreferences, chapterScrollProgress, chapterSeekTime, chapterSeekNeeded, chapterTimeSeekable, pinnedChapterProgress, activeChapterIndex} from '../../public/js/chapter-video.js';

test('scroll progress follows the media range and clamps entry and exit', () => {
 assert.equal(chapterScrollProgress(850, 600, 1000), 0);
 assert.equal(chapterScrollProgress(200, 600, 1000), .5);
 assert.equal(chapterScrollProgress(-450, 600, 1000), 1);
 assert.equal(chapterScrollProgress(1200, 600, 1000), 0);
 assert.equal(chapterScrollProgress(-1200, 600, 1000), 1);
 assert.equal(chapterScrollProgress(0, 0, 1000), 0);
 assert.equal(chapterScrollProgress(NaN, 600, 1000), 0);
});

test('scrubbing stays inside a finite duration including its final frame', () => {
 assert.equal(chapterSeekTime(0, 8), 0);
 assert.equal(chapterSeekTime(1, 8), 7.94);
 assert.equal(chapterSeekTime(10, 8), 7.94);
 assert.equal(chapterSeekTime(-1, 8), 0);
 assert.equal(chapterSeekTime(.5, .02), 0);
 for (const duration of [0, -3, Infinity, NaN]) assert.equal(chapterSeekTime(.5, duration), 0);
});

test('pinned opening starts at the first frame and spans its actual sticky travel',()=>{
 assert.equal(pinnedChapterProgress(0,1780,1000),0);
 assert.equal(pinnedChapterProgress(-390,1780,1000),.5);
 assert.equal(pinnedChapterProgress(-780,1780,1000),1);
 assert.equal(pinnedChapterProgress(-1000,1780,1000),1);
 assert.equal(pinnedChapterProgress(0,800,1000),0);
});

test('rounded seek results do not resubmit an idle target, while new targets and resets remain seekable', () => {
 assert.equal(chapterSeekNeeded(.1, .149, null), true);
 assert.equal(chapterSeekNeeded(.1, .149, .149), false);
 assert.equal(chapterSeekNeeded(.1, .3, .149), true);
 assert.equal(chapterSeekNeeded(.1, .149, null), true);
 assert.equal(chapterSeekNeeded(.14, .149, null), false);
 assert.equal(chapterSeekNeeded(.1, null, null), false);
});

test('metadata alone and partial ranges do not permit seeking an unavailable target', () => {
 assert.equal(chapterTimeSeekable(2, []), false);
 assert.equal(chapterTimeSeekable(2, [[0, 0]]), false);
 assert.equal(chapterTimeSeekable(2, [[0, 1]]), false);
 assert.equal(chapterTimeSeekable(2, [[0, 1], [3, 5]]), false);
 assert.equal(chapterTimeSeekable(2, [[0, 4.96]]), true);
 assert.equal(chapterTimeSeekable(3.5, [[0, 1], [3, 5]]), true);
 assert.equal(chapterTimeSeekable(0, [[0, 4.96]]), true);
});

test('only one actually visible clip is selected, with stable center ties', () => {
 const bounds = [{top: -500, height: 400}, {top: 100, height: 200}, {top: 400, height: 200}, {top: 1000, height: 200}];
 assert.equal(activeChapterIndex(bounds, 1000), 2);
 assert.equal(activeChapterIndex([{top: 100, height: 200}, {top: 700, height: 200}], 1000), 0);
 assert.equal(activeChapterIndex([{top: -400, height: 400}, {top: 1000, height: 100}], 1000), -1);
 assert.equal(activeChapterIndex([{top: 400, height: 0}], 1000), -1);
 assert.equal(activeChapterIndex(bounds, 0), -1);
});

test('fixed media inventory reserves exact exported ratios with inline playback, no loop and no eager source', () => {
 for (const [id, config] of Object.entries(CHAPTER_VIDEOS)) {
  const html = chapterVideoMarkup(id);
  if(id==='activity'){
   assert.match(html,/activity-gloria-selected-20261108\.jpg/);
   assert.match(html,/width="2400" height="1350"/);
   assert.doesNotMatch(html,/<video|data-chapter-video-media/);continue;
  }
  assert.match(html, /muted playsinline webkit-playsinline preload="metadata"/);
  assert.match(html, /object-fit:contain/);
  assert.ok(html.includes(`aspect-ratio:1280/${config.height}`));
  assert.ok(html.includes(`data-src="/assets/motion/${config.file}.mp4"`));
  assert.doesNotMatch(html.match(/<video\b[^>]*>/)[0], /\s(?:src=|loop(?:\s|>)|autoplay(?:\s|>))/);
  assert.doesNotMatch(html,/data-chapter-video-fallback/);
  assert.match(html, /data-chapter-video-media/);
  assert.doesNotMatch(html, /data-chapter-video-(?:toggle|time|progress|scroll)\b/);
  assert.equal(config.behavior, id === 'credit' ? 'once' : 'visible');
 }
});

test('unknown and untrusted IDs never become markup; fixed file aliases resolve', () => {
 for (const id of ['unknown-chapter', '<img src=x onerror=alert(1)>', '__proto__', 'constructor', undefined]) {
  assert.equal(chapterVideoMarkup(id), '');
 }
 assert.equal(chapterVideoMarkup('cloud'), chapterVideoMarkup('overview'));
 assert.equal(chapterVideoMarkup('night-settings'), chapterVideoMarkup('settings'));
});

test('the video is keyboard focusable and named without per-video controls or technical labels', () => {
 for (const [id, config] of Object.entries(CHAPTER_VIDEOS)) {
  const html = chapterVideoMarkup(id);
  if(id==='activity'){assert.match(html,/<img [^>]*alt="[^"]+"/);assert.doesNotMatch(html,/tabindex=|role="button"/);continue;}
  const video = html.match(/<video\b[^>]*data-chapter-video-media[^>]*>/)?.[0];
  assert.ok(video, `${id}: the video remains the playback target`);
  assert.match(video, /\btabindex="0"/);
  assert.match(video, /\brole="button"/);
  assert.ok(video.includes(`aria-label="播放 ${config.title}"`));
  assert.doesNotMatch(html, /<(?:button|input|label|progress|time)\b|chapter-video-(?:controls|title|time|progress|toggle|scroll)\b/);
  assert.doesNotMatch(video, /\scontrols(?:\s|=|>)/);
  const status = html.match(/<figcaption\b[^>]*data-chapter-video-status[^>]*>/)?.[0];
  assert.ok(status, `${id}: playback failures retain an accessible status`);
  assert.match(status, /role="status"/);
  assert.match(status, /\shidden(?:\s|=|>)/);
 }
});

function preferenceStorage(initialValue = null) {
 const values = new Map(initialValue === null ? [] : [[CHAPTER_VIDEO_PREFERENCE_KEY, initialValue]]);
 const writes = [];
 return {
  writes,
  getItem(key) { return values.get(key) ?? null; },
  setItem(key, value) { writes.push([key, value]); values.set(key, value); }
 };
}

test('chapter video settings are centralized and explicitly local to this browser', () => {
 const html = chapterVideoSettingsMarkup();
 assert.match(html, /仅本浏览器/);
 const button = html.match(/<button\b[^>]*data-chapter-videos-pause[^>]*>[\s\S]*?<\/button>/)?.[0];
 assert.ok(button, 'pause-all setting remains a native button');
 assert.match(button, /type="button"/);
 assert.match(button, /暂停全部影像|恢复自动播放/);
 assert.doesNotMatch(html, /data-chapter-videos-scroll|恢复随滚动|手动片段需要点击播放/);
 const status = html.match(/<[^>]+\bdata-chapter-videos-status\b[^>]*>/)?.[0];
 assert.ok(status);
 assert.match(status, /\shidden(?:\s|=|>)/);
 assert.doesNotMatch(html, /data-(?:cloud|owner)|name="(?:owner|ownerId|workspaceId|cloudSync)"|\b(?:ownerId|workspaceId|cloudSync)\b|云端同步/);
});

test('chapter video preferences survive reload reads and serialize only browser playback fields', () => {
 assert.equal(CHAPTER_VIDEO_PREFERENCE_KEY, 'noor.chapter-video.v1');
 const storage = preferenceStorage();
 assert.deepEqual(readChapterVideoPreferences(storage), {paused: false});
 const saved = writeChapterVideoPreferences({paused: true, ownerId: 'unrelated-owner', cloudSync: true}, storage);
 assert.deepEqual(saved, {paused: true});
 assert.equal(storage.writes.length, 1);
 assert.equal(storage.writes[0][0], CHAPTER_VIDEO_PREFERENCE_KEY);
 assert.deepEqual(JSON.parse(storage.writes[0][1]), {paused: true});
 const firstRead = readChapterVideoPreferences(storage);
 assert.deepEqual(firstRead, saved);
 firstRead.paused = false;
 assert.deepEqual(readChapterVideoPreferences(storage), {paused: true});
 const legacyExtras = preferenceStorage(JSON.stringify({paused: false, ownerId: 'not-a-playback-field', workspaceId: 'workspace', cloudSync: true}));
 assert.deepEqual(readChapterVideoPreferences(legacyExtras), {paused: false});
});

test('missing, corrupt, and invalid stored preferences return safe defaults without writing', () => {
 const defaults = {paused: false};
 for (const raw of [null, '', '{broken', 'null', '[]', 'true', '{}',
  '{"other":"value"}', '{"paused":"false"}', '{"paused":1}',
  '{"paused":0}', '{"paused":null}', '{"paused":[]}']) {
  const storage = preferenceStorage(raw);
  assert.deepEqual(readChapterVideoPreferences(storage), defaults, `invalid stored value ${raw}`);
  assert.equal(storage.writes.length, 0);
 }
 assert.deepEqual(readChapterVideoPreferences(null), defaults);
 const blocked = {getItem() { throw new DOMException('Storage blocked', 'SecurityError'); }};
 assert.deepEqual(readChapterVideoPreferences(blocked), defaults);
});

test('preference writes reject non-boolean pauses before storage mutation', () => {
 const storage = preferenceStorage(JSON.stringify({paused: true}));
 const invalid = [null, undefined, [], {}, true, false, 'false'];
 for (const paused of ['true', 'false', 0, 1, null, undefined, [], {}, NaN]) invalid.push({paused});
 for (const value of invalid) assert.throws(() => writeChapterVideoPreferences(value, storage));
 assert.equal(storage.writes.length, 0);
 assert.deepEqual(readChapterVideoPreferences(storage), {paused: true});
});

test('blocked preference writes surface the failure and do not report a saved result', () => {
 const failure = new DOMException('Storage blocked', 'SecurityError');
 const blocked = {setItem() { throw failure; }};
 assert.throws(() => writeChapterVideoPreferences({paused: true}, blocked));
 assert.throws(() => writeChapterVideoPreferences({paused: true}, null));
});

test('pausing all videos and restoring automatic playback both persist across later reads', () => {
 const storage = preferenceStorage();
 writeChapterVideoPreferences({paused: true}, storage);
 assert.deepEqual(readChapterVideoPreferences(storage), {paused: true});
 writeChapterVideoPreferences({paused: false}, storage);
 assert.deepEqual(readChapterVideoPreferences(storage), {paused: false});
 assert.deepEqual(readChapterVideoPreferences(storage), {paused: false});
 assert.deepEqual(storage.writes.map(([, value]) => JSON.parse(value)), [{paused: true}, {paused: false}]);
});

function streamResponse(chunks, {status = 200, headers = {}} = {}) {
 const events = {reads: 0, canceled: false};
 let index = 0;
 const body = new ReadableStream({
  pull(controller) {
   events.reads += 1;
   if (index < chunks.length) controller.enqueue(chunks[index++]);
   else controller.close();
  },
  cancel() { events.canceled = true; }
 }, {highWaterMark: 0});
 return {response: new Response(body, {status, headers}), events};
}

test('legacy blob helper accepts only its six fixed sources and makes one bounded same-origin request', async () => {
 assert.equal(CHAPTER_VIDEO_MAX_BYTES, 8 * 1024 * 1024);
 const controller = new AbortController();
 for (const id of ['overview', 'projects', 'artifacts', 'workflows', 'library', 'agents']) {
  const config = CHAPTER_VIDEOS[id];
  for (const source of [id, config.file]) {
   const calls = [];
   const blob = await fetchChapterVideoBlob(source, {
    signal: controller.signal,
    fetchImpl: async (...args) => {
     calls.push(args);
     return new Response(new Uint8Array([1, 2, 3]), {headers: {'Content-Type': 'video/mp4'}});
    }
   });
   assert.equal(calls.length, 1);
   const [url, options] = calls[0];
   assert.equal(url, `/assets/motion/${config.file}.mp4`);
   assert.equal(options.credentials, 'same-origin');
   assert.equal(options.redirect, 'error');
   assert.equal(options.signal, controller.signal);
   assert.equal(new Headers(options.headers).has('Range'), false);
   assert.ok(blob instanceof Blob);
   assert.equal(blob.type, 'video/mp4');
   assert.deepEqual(new Uint8Array(await blob.arrayBuffer()), new Uint8Array([1, 2, 3]));
  }
 }
});

test('legacy blob helper rejects unknown, settings, and credit sources before fetching', async () => {
 let calls = 0;
 const fetchImpl = async () => { calls += 1; throw new Error('must not fetch'); };
 for (const source of [undefined, null, '', 'approvals', 'activity', '__proto__', 'constructor', '../cloud', '/assets/motion/cloud.mp4', 'https://example.com/cloud.mp4', 'credit', 'settings', 'water-story']) {
  await assert.rejects(fetchChapterVideoBlob(source, {fetchImpl}), {code: 'invalid_video_source'});
 }
 assert.equal(calls, 0);
});

test('blob fallback rejects every non-200 response without retrying', async () => {
 for (const status of [201, 206, 400, 404, 416, 500]) {
  let calls = 0;
  const {response, events} = streamResponse([new Uint8Array([1])], {status});
  await assert.rejects(fetchChapterVideoBlob('overview', {fetchImpl: async () => { calls += 1; return response; }}), {code: `http_${status}`});
  assert.equal(calls, 1, `status ${status} must not retry`);
  assert.equal(events.reads, 0, `status ${status} must not consume the body`);
  assert.equal(events.canceled, true, `status ${status} must cancel its unused body`);
 }
});

test('blob fallback rejects an oversized declared length before consuming the stream', async () => {
 const {response, events} = streamResponse([new Uint8Array([1])], {headers: {'Content-Length': String(CHAPTER_VIDEO_MAX_BYTES + 1)}});
 await assert.rejects(fetchChapterVideoBlob('cloud', {fetchImpl: async () => response}), {code: 'media_too_large'});
 assert.equal(events.reads, 0);
 assert.equal(events.canceled, true);
});

test('blob fallback enforces the streamed byte limit with missing or understated lengths', async () => {
 for (const headers of [{}, {'Content-Length': '1'}]) {
  const {response, events} = streamResponse([
   new Uint8Array(CHAPTER_VIDEO_MAX_BYTES), new Uint8Array([1]), new Uint8Array([2])
  ], {headers});
  await assert.rejects(fetchChapterVideoBlob('overview', {fetchImpl: async () => response}), {code: 'media_too_large'});
  assert.equal(events.reads, 2, 'stop immediately after the chunk crosses the limit');
  assert.equal(events.canceled, true);
 }
});

test('blob fallback accepts the exact byte limit and assembles the complete file', async () => {
 const first = new Uint8Array(CHAPTER_VIDEO_MAX_BYTES - 2);
 first[0] = 42;
 const {response, events} = streamResponse([first, new Uint8Array([7, 9])], {
  headers: {'Content-Length': String(CHAPTER_VIDEO_MAX_BYTES), 'Content-Type': 'application/octet-stream'}
 });
 const blob = await fetchChapterVideoBlob('overview', {fetchImpl: async () => response});
 assert.equal(blob.size, CHAPTER_VIDEO_MAX_BYTES);
 assert.equal(blob.type, 'video/mp4');
 assert.equal(events.canceled, false);
 assert.deepEqual(new Uint8Array(await blob.slice(0, 1).arrayBuffer()), new Uint8Array([42]));
 assert.deepEqual(new Uint8Array(await blob.slice(-2).arrayBuffer()), new Uint8Array([7, 9]));
});

test('blob fallback accepts MP4, generic binary, and missing media types only', async () => {
 for (const type of ['video/mp4', 'video/mp4; codecs="avc1.640028"', 'application/octet-stream', null]) {
  const headers = type === null ? {} : {'Content-Type': type};
  const {response} = streamResponse([new Uint8Array([1, 2])], {headers});
  const blob = await fetchChapterVideoBlob('overview', {fetchImpl: async () => response});
  assert.equal(blob.type, 'video/mp4');
  assert.equal(blob.size, 2);
 }
 for (const type of ['text/html', 'text/plain', 'application/json', 'video/webm']) {
  const {response, events} = streamResponse([new Uint8Array([1])], {headers: {'Content-Type': type}});
  await assert.rejects(fetchChapterVideoBlob('overview', {fetchImpl: async () => response}), {code: 'invalid_media_type'});
  assert.equal(events.reads, 0);
  assert.equal(events.canceled, true);
 }
});

test('blob fallback rejects missing and empty response bodies', async () => {
 await assert.rejects(fetchChapterVideoBlob('overview', {fetchImpl: async () => new Response(null)}), {code: 'unavailable_media_body'});
 const {response} = streamResponse([]);
 await assert.rejects(fetchChapterVideoBlob('overview', {fetchImpl: async () => response}));
});

test('blob fallback rejects a pre-aborted request without starting a fetch', async () => {
 const controller = new AbortController();
 controller.abort();
 let calls = 0;
 await assert.rejects(fetchChapterVideoBlob('overview', {
  signal: controller.signal,
  fetchImpl: async () => { calls += 1; return new Response(new Uint8Array([1])); }
 }), {name: 'AbortError'});
 assert.equal(calls, 0);
});

test('blob fallback aborts a pending stream read and cancels its reader', {timeout: 2000}, async () => {
 const controller = new AbortController();
 let started, canceled = false;
 const reading = new Promise(resolve => { started = resolve; });
 const body = new ReadableStream({
  pull() { started(); return new Promise(() => {}); },
  cancel() { canceled = true; }
 }, {highWaterMark: 0});
 const result = fetchChapterVideoBlob('overview', {
  signal: controller.signal,
  fetchImpl: async () => new Response(body)
 });
 await reading;
 controller.abort();
 await assert.rejects(result, {name: 'AbortError'});
 assert.equal(canceled, true);
 assert.equal(body.locked, false);
});
