import {mountVideoFrameCover} from './video-frame-cover.js';
import {warmVisualAsset} from './visual-cache-client.js';
// Sources and posters are local, silent exports. State lasts for this app session,
// including route redraws; no storage or external media service is involved.
export const CHAPTER_VIDEOS = Object.freeze({
 credit: Object.freeze({file: 'credit', title: 'NOOR / INTRO', height: 590, behavior: 'once'}),
 overview: Object.freeze({file: 'overview-source-hq-20261028', title: 'CLOUD', height: 722, behavior: 'visible'}),
 projects: Object.freeze({file: 'projects-source-hq-20261028', title: 'PORTAL', height: 722, behavior: 'visible'}),
 approvals: Object.freeze({file: 'approvals-reflection-hq-20261028', title: 'YOUR DECISION', height: 722, behavior: 'visible'}),
 artifacts: Object.freeze({file: 'afterland-a-source-hq-20261028', title: 'COLLECTION', height: 540, behavior: 'visible'}),
 workflows: Object.freeze({file: 'workflows-source-hq-20261028', title: '自由的你 / THE WAY', height: 592, behavior: 'visible'}),
 library: Object.freeze({file: 'library-source-hq-20261028', title: 'REFLECTION', height: 722, behavior: 'visible'}),
 agents: Object.freeze({file: 'agents-source-hq-20261028', title: 'RED STAGE', height: 722, behavior: 'visible'}),
 activity: Object.freeze({file: 'activity-source-hq-web-20261028', title: 'WORK IN TIME', height: 722, behavior: 'visible'}),
 settings: Object.freeze({file: 'settings-source-hq-20261028', title: 'MAKE IT YOURS', height: 722, behavior: 'visible'})
});

const sessions = new Map();
const mounts = new WeakMap();
const clamp = value => Math.max(0, Math.min(1, value));
// Public callers may retain the original fixed clip names across a media refresh.
const legacyVideoIds = Object.freeze({cloud: 'overview', portal: 'projects',
 collection: 'artifacts', process: 'workflows', reflection: 'library',
 'red-stage': 'agents', 'water-story': 'settings', 'night-settings': 'settings'});
const canonicalId = id => Object.hasOwn(CHAPTER_VIDEOS, id)
 ? id : (Object.hasOwn(legacyVideoIds, id) ? legacyVideoIds[id]
 : Object.keys(CHAPTER_VIDEOS).find(key => CHAPTER_VIDEOS[key].file === id));

export const CHAPTER_VIDEO_MAX_BYTES = 8 * 1024 * 1024;
export const CHAPTER_VIDEO_PREFERENCE_KEY = 'noor.chapter-video.v1';
const validPreferences = value => value && typeof value.paused === 'boolean';
export function readChapterVideoPreferences(storage) {
 try {
  const value = JSON.parse((storage ?? globalThis.localStorage)?.getItem(CHAPTER_VIDEO_PREFERENCE_KEY) || 'null');
  if (validPreferences(value)) return {paused: value.paused};
 } catch { /* A blocked or corrupt local preference must not break the page. */ }
 return {paused: false};
}
export function writeChapterVideoPreferences(value, storage) {
 if (!validPreferences(value)) throw new Error('invalid_video_preferences');
 const next = {paused: value.paused};
 const target = storage ?? globalThis.localStorage;
 if (!target) throw new Error('video_preferences_unavailable');
 target.setItem(CHAPTER_VIDEO_PREFERENCE_KEY, JSON.stringify(next));
 return next;
}
export function chapterVideoSettingsMarkup() {
 const preferences = readChapterVideoPreferences();
 return `<div class="setting-row chapter-video-settings" data-chapter-video-settings><div><strong>影像播放</strong><p>仅本浏览器保存。影像可见时静音播放，离开画面即暂停。点击画面或用回车、空格播放与暂停。</p><p data-chapter-videos-status role="status" hidden></p></div><div class="button-row"><button type="button" class="outline-button" data-chapter-videos-pause aria-pressed="${preferences.paused}">${preferences.paused ? '恢复自动播放' : '暂停全部影像'}</button></div></div>`;
}
const mediaFailure = code => Object.assign(new Error(code), {code});
const abortFailure = () => new DOMException('Media loading cancelled', 'AbortError');

// A complete, bounded copy of one already-public same-origin clip. This request
// never probes another address, bypasses credentials, or retries an HTTP failure.
export async function fetchChapterVideoBlob(id, {signal, fetchImpl = globalThis.fetch} = {}) {
 const key = canonicalId(id), config = CHAPTER_VIDEOS[key];
 if (!config || !['overview','projects','artifacts','workflows','library','agents'].includes(key)) throw mediaFailure('invalid_video_source');
 if (signal?.aborted) throw abortFailure();
 const response = await fetchImpl(`/assets/motion/${config.file}.mp4`, {
  credentials: 'same-origin', redirect: 'error', signal
 });
 const rejectResponse = async code => {
  try { await response.body?.cancel(); } catch { /* The fetch may already be aborted. */ }
  throw mediaFailure(code);
 };
 if (response.status !== 200) return rejectResponse(`http_${response.status}`);
 const declared = response.headers.get('content-length');
 if (declared && Number(declared) > CHAPTER_VIDEO_MAX_BYTES) return rejectResponse('media_too_large');
 const type = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
 if (type && !['video/mp4', 'application/octet-stream'].includes(type)) return rejectResponse('invalid_media_type');
 if (!response.body?.getReader) throw mediaFailure('unavailable_media_body');
 const reader = response.body.getReader(), chunks = [];
 let size = 0, complete = false;
 const cancel = () => { void reader.cancel().catch(() => {}); };
 signal?.addEventListener('abort', cancel, {once: true});
 try {
  while (true) {
   if (signal?.aborted) throw abortFailure();
   const {done, value} = await reader.read();
   if (signal?.aborted) throw abortFailure();
   if (done) break;
   size += value.byteLength;
   if (size > CHAPTER_VIDEO_MAX_BYTES) throw mediaFailure('media_too_large');
   chunks.push(value);
  }
  if (!size) throw mediaFailure('empty_media_body');
  complete = true;
  return new Blob(chunks, {type: 'video/mp4'});
 } finally {
  signal?.removeEventListener('abort', cancel);
  if (!complete) { try { await reader.cancel(); } catch { /* Already cancelled. */ } }
  reader.releaseLock();
 }
}

// The range belongs to the media itself, independent of the business chapter's height.
export function chapterScrollProgress(top, height, viewport) {
 if (![top, height, viewport].every(Number.isFinite) || height <= 0 || viewport <= 0) return 0;
 return clamp((viewport * .85 - top) / (height + viewport * .7));
}

export function chapterSeekTime(progress, duration) {
 if (!Number.isFinite(duration) || duration <= 0) return 0;
 return clamp(Number.isFinite(progress) ? progress : 0) * Math.max(0, duration - .06);
}

export function pinnedChapterProgress(top,height,viewport){
 if(![top,height,viewport].every(Number.isFinite)||viewport<=0||height<=viewport)return 0;
 return clamp(-top/(height-viewport));
}

export function chapterSeekNeeded(currentTime, desiredTime, submittedTime) {
 return Number.isFinite(desiredTime) && desiredTime !== submittedTime
  && Math.abs(currentTime - desiredTime) >= .04;
}

export function chapterTimeSeekable(time, ranges) {
 return Number.isFinite(time) && ranges.some(([start, end]) =>
  Number.isFinite(start) && Number.isFinite(end) && end > start && time >= start && time <= end);
}

function mediaRanges(ranges) {
 try { return Array.from({length: ranges.length}, (_, index) => [ranges.start(index), ranges.end(index)]); }
 catch { return []; }
}

export function activeChapterIndex(bounds, viewport) {
 if (!Number.isFinite(viewport) || viewport <= 0) return -1;
 let selected = -1, distance = Infinity;
 bounds.forEach((rect, index) => {
  if (!Number.isFinite(rect.top) || !Number.isFinite(rect.height) || rect.height <= 0
   || rect.top >= viewport || rect.top + rect.height <= 0) return;
  const nextDistance = Math.abs(rect.top + rect.height / 2 - viewport / 2);
  if (nextDistance < distance) { selected = index; distance = nextDistance; }
 });
 return selected;
}

function sessionFor(id) {
 if (!sessions.has(id)) sessions.set(id, {
  mode: 'auto',
  time: 0, duration: 0, ended: false, creditStarted: false, userPaused: false
 });
 return sessions.get(id);
}

export function chapterVideoMarkup(requestedId) {
 const id = canonicalId(requestedId);
 if (!id) return '';
 const config = CHAPTER_VIDEOS[id];
 if(id==='activity')return '<figure class="chapter-video activity-selected-still"><div class="chapter-video-stage" style="aspect-ratio:16/9"><img src="/assets/motion/activity-gloria-selected-20261108.jpg" alt="I AM GLORIA 演出拼贴" width="2400" height="1350" loading="lazy" decoding="async" style="display:block;width:100%;height:100%;object-fit:contain"></div></figure>';
 return `<figure class="chapter-video" data-chapter-video data-video-id="${id}" data-video-state="poster" data-video-mode="${config.behavior}" data-video-time="0.00" data-video-duration="0.00">
  <div class="chapter-video-stage" data-chapter-video-stage style="aspect-ratio:1280/${config.height}">
   ${id==='activity'?`<img class="chapter-video-fallback" data-chapter-video-fallback src="/assets/motion/${config.file}.jpg" alt="" loading="lazy" decoding="async">`: ''}
   <video data-chapter-video-media muted playsinline webkit-playsinline preload="none" width="1280" height="${config.height}" poster="/assets/motion/${config.file}.jpg" data-src="/assets/motion/${config.file}.mp4" tabindex="0" role="button" aria-pressed="false" aria-label="播放 ${config.title}" aria-describedby="chapter-video-status-${id}" style="display:block;width:100%;height:100%;object-fit:contain"></video>
  </div>
  <figcaption class="chapter-video-status" id="chapter-video-status-${id}" data-chapter-video-status role="status" hidden></figcaption>
 </figure>`;
}

export function mountChapterVideos(root,{warmAsset=warmVisualAsset}={}) {
 if (!root || typeof window === 'undefined') return () => {};
 mounts.get(root)?.();
 const figures = [...root.querySelectorAll('[data-chapter-video]')];
 if (root.matches?.('[data-chapter-video]')) figures.unshift(root);
 const entries = figures.map(figure => {
  const id = canonicalId(figure.dataset.videoId);
  const video = figure.querySelector('[data-chapter-video-media]');
  const stage = figure.querySelector('[data-chapter-video-stage]');
  if (!id || !video || !stage) return null;
  return {id, figure, video, stage, config: CHAPTER_VIDEOS[id], state: sessionFor(id),
   status: figure.querySelector('[data-chapter-video-status]'), loaded: false, ready: false,
   error: '', autoplayBlocked: false, pendingPlay: false, serial: 0, manualIntent: false};
 }).filter(Boolean);
 if (!entries.length) return () => {};
 const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
 const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
 const restricted = () => Boolean(motion?.matches || connection?.saveData
  || document.documentElement.dataset.reducedMotion === 'true');
 let preferences = readChapterVideoPreferences();
 let disposed = false, frame = 0, active = null, manualFocus = null;
 let warmedFrom=null,warmController=null;
 const removeListeners = [];
 const listen = (target, type, handler, options) => {
  target.addEventListener(type, handler, options);
  removeListeners.push(() => target.removeEventListener(type, handler, options));
 };
 // Modal backgrounds can still have onscreen geometry. Their films become
 // ineligible while hidden/inert, without unloading their native buffers.
 const eligible = entry => entry.figure.isConnected !== false
  && !entry.figure.closest?.('[hidden],[inert]')
  && !entry.stage.closest?.('[hidden],[inert]');
 const recordTime = entry => {
  if (entry.ready && Number.isFinite(entry.video.currentTime)) entry.state.time = entry.video.currentTime;
 };
 const renderSettings = error => {
  for (const button of root.querySelectorAll('[data-chapter-videos-pause]')) {
   button.textContent = preferences.paused ? '恢复自动播放' : '暂停全部影像';
   button.setAttribute('aria-pressed', String(preferences.paused));
  }
  for (const status of root.querySelectorAll('[data-chapter-videos-status]')) {
   status.hidden = !error;
   status.textContent = error || '';
  }
 };
 const render = entry => {
  const {video, state} = entry;
  const playing = !video.paused || entry.pendingPlay;
  const label = entry.error ? '重试播放' : playing ? '暂停' : state.ended ? '重播' : '播放';
  entry.figure.dataset.videoState = entry.error ? 'error' : preferences.paused ? 'paused'
   : state.ended ? 'ended' : !video.paused ? 'playing' : entry.pendingPlay ? 'loading'
    : state.userPaused || entry.loaded ? 'paused' : 'poster';
  entry.figure.dataset.videoMode = preferences.paused || state.userPaused ? 'paused' : entry.manualIntent ? 'manual' : 'auto';
  entry.figure.dataset.videoActive = String(active === entry);
  entry.figure.dataset.videoTime = state.time.toFixed(3);
  entry.figure.dataset.videoCurrent = state.time.toFixed(3);
  entry.figure.dataset.videoActual = Number.isFinite(video.currentTime) ? video.currentTime.toFixed(3) : '';
  entry.figure.dataset.videoDuration = state.duration.toFixed(3);
  entry.figure.dataset.videoTarget = '';
  entry.figure.dataset.videoSeeking = String(video.seeking);
  entry.figure.dataset.videoReadyState = String(video.readyState);
  entry.figure.dataset.videoSeekable = mediaRanges(video.seekable).map(range => range.map(time => time.toFixed(3)).join('-')).join(',');
  entry.figure.dataset.videoSeekStatus = 'inactive';
  entry.figure.dataset.videoSource = 'native';
  entry.figure.dataset.videoFallback = 'inactive';
  video.setAttribute('aria-label', `${label} ${entry.config.title}`);
  video.setAttribute('aria-pressed', String(playing));
  if (entry.status) {
   entry.status.hidden = !entry.error;
   entry.status.textContent = entry.error;
  }
 };
 const pause = entry => {
  entry.serial += 1;
  entry.pendingPlay = false;
  entry.manualIntent = false;
  entry.video.pause();
  recordTime(entry);
  render(entry);
 };
 const release = entry => {
  if (!entry.loaded) return;
  pause(entry);
  entry.loaded = false;
  entry.ready = false;
  entry.video.removeAttribute('src');
  entry.video.preload = 'none';
  entry.video.load();
  render(entry);
 };
 const load = entry => {
  if (entry.loaded || disposed) return;
  entry.loaded = true;
  entry.video.defaultMuted = true;
  entry.video.muted = true;
  entry.video.volume = 0;
  entry.video.preload = 'auto';
  entry.video.src = `/assets/motion/${entry.config.file}.mp4`;
  entry.video.load();
 };
 const play = (entry, manual = false) => {
  if (disposed || document.hidden || preferences.paused || active !== entry || !eligible(entry) || !manual && restricted()) return;
  load(entry);
  entry.video.defaultMuted = true;
  entry.video.muted = true;
  entry.video.volume = 0;
  entry.autoplayBlocked = false;
  entry.manualIntent = manual;
  entry.error = '';
  entry.pendingPlay = true;
  const serial = ++entry.serial;
  render(entry);
  let promise;
  try { promise = entry.video.play(); }
  catch { promise = Promise.reject(new Error('Playback unavailable')); }
  Promise.resolve(promise).then(() => {
   if (serial !== entry.serial) return;
   if (disposed || document.hidden || preferences.paused || active !== entry || !eligible(entry) || !manual && restricted()) {
    pause(entry);
    return;
   }
   entry.pendingPlay = false;
   render(entry);
  }).catch(() => {
   if (disposed || serial !== entry.serial) return;
   entry.pendingPlay = false;
   // A browser autoplay refusal is not the user's pause preference. Keep the
   // poster silent and allow the first gesture to retry only the visible clip.
   entry.autoplayBlocked = !manual;
   entry.error = manual ? '暂时无法播放，点击画面重试。' : '';
   render(entry);
  });
 };
 const reconcile = () => {
  frame = 0;
  if (disposed) return;
  const viewport = window.innerHeight || document.documentElement.clientHeight;
  const bounds = entries.map(entry => eligible(entry)
   ? entry.stage.getBoundingClientRect() : {top:0, bottom:0, height:0});
  const focused = entries.indexOf(manualFocus);
  if (focused < 0 || bounds[focused].top >= viewport || bounds[focused].bottom <= 0) manualFocus = null;
  const intro = !restricted() ? entries.find((entry, index) => entry.config.behavior === 'once'
   && !entry.state.ended && !entry.state.userPaused && bounds[index].top < viewport && bounds[index].bottom > 0) : null;
  active = document.hidden || preferences.paused ? null
   : manualFocus || intro || entries[activeChapterIndex(bounds, viewport)] || null;
  entries.forEach(entry => {
   if (entry !== active) {
    if (!entry.video.paused || entry.pendingPlay) pause(entry);
    // Retain the paused frame and native position until cleanup or explicit retry.
   } else if (!restricted() && !entry.state.userPaused && !entry.state.ended
    && !entry.error && !entry.autoplayBlocked && entry.video.paused && !entry.pendingPlay) play(entry);
   render(entry);
  });
  prepareNext();
 };
 // Once the visible clip is fully buffered, prepare at most its next scene.
 // This is not a second fetch of the visible movie and never cascades through
 // all chapters. Changing chapter/hiding the tab cancels pending preparation.
 const prepareNext = () => {
  if(warmedFrom&&warmedFrom!==active){warmController?.abort();warmController=null;warmedFrom=null;}
  if(!active||!eligible(active)||document.hidden||preferences.paused||restricted()||warmedFrom===active)return;
  const video=active.video,ranges=mediaRanges(video.buffered),duration=video.duration;
  if(!Number.isFinite(duration)||duration<=0||!ranges.some(([start,end])=>start<=.05&&end>=duration-.1))return;
  const next=entries[entries.indexOf(active)+1];
  if(!next||next.loaded||!eligible(next))return;
  warmedFrom=active;warmController=new AbortController();
  void Promise.resolve(warmAsset(`/assets/motion/${next.config.file}.mp4`,{signal:warmController.signal})).catch(()=>{});
 };
 const schedule = () => {
  if (!frame && !disposed) frame = window.requestAnimationFrame(reconcile);
 };
 const applyPreferences = next => {
  preferences = next;
  if (preferences.paused) {
   active = null;
   manualFocus = null;
   entries.forEach(pause);
  }
  entries.forEach(render);
  renderSettings();
  schedule();
 };
 const savePaused = value => {
  try { applyPreferences(writeChapterVideoPreferences({paused: value})); return true; }
  catch { renderSettings('无法保存本浏览器偏好，请重试。'); return false; }
 };
 const preferencesChanged = () => {
  if (restricted()) {
   manualFocus = null;
   entries.forEach(pause);
  }
  entries.forEach(render);
  schedule();
 };
 entries.forEach(entry => {
  const {video, state} = entry;
  if(entry.id==='activity')removeListeners.push(mountVideoFrameCover(video,entry.figure));
  video.defaultMuted = true;
  video.muted = true;
  video.volume = 0;
  video.playsInline = true;
  // The original films play once per session. Inline playback does not require
  // native autoplay or looping; visibility and explicit gestures drive play().
  video.autoplay = false;
  video.loop = false;
  video.removeAttribute('autoplay');
  video.removeAttribute('loop');
  for (const attribute of ['muted', 'playsinline', 'webkit-playsinline']) video.setAttribute(attribute, '');
  video.controls = false;
  const toggle = () => {
   if (!eligible(entry)) return;
   if (preferences.paused && !savePaused(false)) {
    entry.error = '无法恢复影像，请在设置中重试。';
    render(entry);
    return;
   }
   if (entry.pendingPlay || !video.paused) {
    state.userPaused = true;
    if (manualFocus === entry) manualFocus = null;
    pause(entry);
    schedule();
    return;
   }
   if (entry.error) { release(entry); entry.error = ''; }
   entries.forEach(other => { if (other !== entry) pause(other); });
   active = entry;
   manualFocus = entry;
   state.userPaused = false;
   state.ended = false;
   play(entry, true);
  };
  listen(video, 'click', toggle);
  listen(video, 'keydown', event => {
   if ((event.key === 'Enter' || event.key === ' ') && !event.repeat) {
    event.preventDefault();
    toggle();
   }
  });
  const updateTime = () => { if (!disposed) { recordTime(entry); render(entry);prepareNext(); } };
  listen(video, 'loadedmetadata', () => {
   if (!entry.loaded || disposed) return;
   entry.ready = Number.isFinite(video.duration) && video.duration > 0;
   if (entry.ready) state.duration = video.duration;
   updateTime();
  });
  listen(video, 'timeupdate', updateTime);
  listen(video, 'progress', prepareNext);
  listen(video, 'pause', updateTime);
  listen(video, 'playing', () => {
   if (disposed || active !== entry || !eligible(entry) || document.hidden || preferences.paused || state.userPaused
    || restricted() && !entry.manualIntent) video.pause();
   else {
    entry.error = '';
    if (entry.config.behavior === 'once') state.creditStarted = true;
   }
   updateTime();
  });
  listen(video, 'ended', () => {
   state.ended = true;
   entry.pendingPlay = false;
   if (manualFocus === entry) manualFocus = null;
   updateTime();
   schedule();
  });
  listen(video, 'error', () => {
   if (!entry.loaded || disposed) return;
   state.userPaused = true;
   entry.error = '暂时无法播放，点击画面重试。';
   pause(entry);
  });
  listen(video, 'volumechange', () => {
   if (!video.muted) video.muted = true;
   if (video.volume !== 0) video.volume = 0;
  });
 });
 listen(root, 'click', event => {
  if (event.target.closest?.('[data-chapter-videos-pause]')) savePaused(!preferences.paused);
 });
 listen(root,'noor:content-update',()=>{renderSettings();schedule();});
 // These events bracket inert/hidden changes without reconstructing media.
 for(const type of ['noor:settings-opening','noor:settings-opened','noor:settings-closed'])listen(root,type,schedule);
 listen(window, 'storage', event => {
  if (event.key === CHAPTER_VIDEO_PREFERENCE_KEY || event.key === null) applyPreferences(readChapterVideoPreferences());
 });
 // Retry synchronously inside each first gesture, not in requestAnimationFrame.
 // Do not load every chapter or override pause / reduced-motion preferences.
 const retryVisiblePlayback = event => {
  // A tap on the film is handled by its own click toggle. Retrying on the
  // preceding touchstart would start it and immediately pause it on click.
  if (event?.target?.closest?.('[data-chapter-video-media]')) return;
  if (disposed || document.hidden || preferences.paused || restricted()) return;
  entries.forEach(entry => { entry.autoplayBlocked = false; });
  window.cancelAnimationFrame(frame);
  reconcile();
 };
 listen(window, 'touchstart', retryVisiblePlayback, {passive: true, once: true});
 listen(window, 'scroll', retryVisiblePlayback, {passive: true, once: true});
 listen(window, 'scroll', schedule, {passive: true});
 listen(window, 'resize', schedule, {passive: true});
 listen(document, 'visibilitychange', () => {
  if (document.hidden) {
   warmController?.abort();warmController=null;warmedFrom=null;
   active = null;
   manualFocus = null;
   entries.forEach(pause);
  }
  schedule();
 });
 if (motion?.addEventListener) listen(motion, 'change', preferencesChanged);
 else if (motion?.addListener) {
  motion.addListener(preferencesChanged);
  removeListeners.push(() => motion.removeListener(preferencesChanged));
 }
 if (connection?.addEventListener) listen(connection, 'change', preferencesChanged);
 const preferenceObserver = typeof MutationObserver === 'undefined' ? null : new MutationObserver(preferencesChanged);
 preferenceObserver?.observe(document.documentElement, {attributes: true, attributeFilter: ['data-reduced-motion']});
 const resizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule);
 entries.forEach(entry => resizeObserver?.observe(entry.stage));
 renderSettings();
 preferencesChanged();
 const cleanup = () => {
  if (disposed) return;
  disposed = true;
  warmController?.abort();
  window.cancelAnimationFrame(frame);
  removeListeners.forEach(remove => remove());
  preferenceObserver?.disconnect();
  resizeObserver?.disconnect();
  entries.forEach(release);
  mounts.delete(root);
 };
 mounts.set(root, cleanup);
 return cleanup;
}
