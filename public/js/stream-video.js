import {readDisplayMode} from './display-mode.js';

// Keep only the explicitly selected File across an application redraw. No storage,
// upload, remote player, or network source is used by this preview.
let selectedFile = null;
let savedTime = 0;

export function streamVideoMarkup() {
 return `<section class="stream-video" data-stream-video aria-labelledby="stream-video-title">
  <div class="stream-video-intro"><span class="stream-kicker">MOTION / LOCAL PREVIEW</span><h3 id="stream-video-title">本地视频预览</h3><p>尚未配置可发布的视频片段。可选择自己的真实视频，在此浏览器预览；不会上传，刷新页面后需重新选择。</p></div>
  <label class="stream-video-picker">选择本地视频<input type="file" accept="video/*,.mp4,.webm,.mov,.m4v" data-stream-video-file></label>
  <p class="stream-video-status" data-stream-video-status role="status">未选择视频。</p>
  <div class="stream-video-stage" data-stream-video-stage hidden><video data-stream-video-media controls muted playsinline webkit-playsinline autoplay loop preload="metadata" aria-label="所选本地视频"></video></div>
  <div class="stream-video-controls" data-stream-video-controls hidden>
   <button type="button" class="outline-button" data-stream-video-play disabled>播放</button>
   <label class="stream-video-sync"><input type="checkbox" data-stream-video-sync disabled>随滚动浏览画面</label>
   <button type="button" class="outline-button" data-stream-video-clear>移除视频</button>
   <p class="subtle" data-stream-video-note>默认使用播放器。开启滚动联动后，视频暂停并按本节滚动位置定位。</p>
  </div>
 </section>`;
}

export function mountStreamVideo(root) {
 const section = root.querySelector('[data-stream-video]');
 if (!section) return () => {};
 const input = section.querySelector('[data-stream-video-file]');
 const video = section.querySelector('[data-stream-video-media]');
 const stage = section.querySelector('[data-stream-video-stage]');
 const controls = section.querySelector('[data-stream-video-controls]');
 const status = section.querySelector('[data-stream-video-status]');
 const note = section.querySelector('[data-stream-video-note]');
 const play = section.querySelector('[data-stream-video-play]');
 const sync = section.querySelector('[data-stream-video-sync]');
 const clear = section.querySelector('[data-stream-video-clear]');
 const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
 let objectURL = '', frame = 0, disposed = false, ready = false, desiredTime = null;
 let userPaused = false, policyPaused = false, manualIntent = false;
 const silence = () => {
  video.defaultMuted = true;
  if (!video.muted) video.muted = true;
  if (video.volume !== 0) video.volume = 0;
 };
 silence();
 video.playsInline = true;
 video.autoplay = true;
 video.loop = true;
 for (const attribute of ['muted', 'playsinline', 'webkit-playsinline', 'autoplay', 'loop']) video.setAttribute(attribute, '');
 const visible = () => {
  const bounds = section.getBoundingClientRect();
  return !stage.hidden && bounds.top < window.innerHeight && bounds.bottom > 0;
 };
 const pauseByPolicy = () => { policyPaused = true; video.pause(); };
 const reduced = () => motion.matches || document.documentElement.dataset.reducedMotion === 'true';
 const resetSource = () => {
  ready = false;
  desiredTime = null;
  sync.checked = false;
  pauseByPolicy();
  video.removeAttribute('src');
  video.load();
  if (objectURL) URL.revokeObjectURL(objectURL);
  objectURL = '';
 };
 const updateMotion = () => {
  if (reduced() && !manualIntent) pauseByPolicy();
  if (!ready || reduced()) sync.checked = false;
  sync.disabled = !ready || reduced();
  note.textContent = reduced()
   ? '已开启减少动态效果。滚动联动已停用，可使用播放器手动播放。'
   : sync.checked
    ? '滚动联动已开启。视频保持暂停，随本节滚动位置定位；点击播放即可回到播放器。'
    : '默认使用播放器。开启滚动联动后，视频暂停并随本节滚动位置定位。';
 };
 const applySeek = () => {
  if (disposed || !sync.checked || !ready || reduced() || desiredTime === null || video.seeking) return;
  if (Math.abs(video.currentTime - desiredTime) < .08) return;
  try { video.currentTime = desiredTime; } catch { /* Metadata may change while switching files. */ }
 };
 const updateScroll = () => {
  frame = 0;
  if (disposed || document.hidden || !sync.checked || !ready || reduced()) return;
  const bounds = section.getBoundingClientRect(), viewport = window.innerHeight;
  const progress = Math.max(0, Math.min(1, (viewport * .75 - bounds.top) / (bounds.height + viewport * .55)));
  desiredTime = progress * Math.max(0, video.duration - .05);
  applySeek();
 };
 const queueScroll = () => {
  if (document.hidden || !visible()) pauseByPolicy();
  if (!frame && !document.hidden && sync.checked && ready && !reduced()) frame = requestAnimationFrame(updateScroll);
 };
 const setFile = file => {
  resetSource();
  selectedFile = file;
  userPaused = false;
  manualIntent = false;
  play.disabled = true;
  stage.hidden = !file;
  controls.hidden = !file;
  section.classList.toggle('has-video', Boolean(file));
  updateMotion();
  if (!file) {
   savedTime = 0;
   input.value = '';
   status.textContent = '未选择视频。';
   return;
  }
  objectURL = URL.createObjectURL(file);
  video.src = objectURL;
  status.textContent = `正在读取本地视频：${file.name}。文件仅留在本浏览器。`;
 };
 const choose = () => {
  const file = input.files?.[0];
  if (!file) return;
  if (!file.type.startsWith('video/') && !/\.(mp4|webm|mov|m4v|ogv)$/i.test(file.name)) {
   status.textContent = '请选择视频文件；当前预览未更改。';
   input.value = '';
   return;
  }
  savedTime = 0;
  setFile(file);
 };
 const metadata = () => {
  if (!objectURL || disposed) return;
  ready = Number.isFinite(video.duration) && video.duration > 0;
  play.disabled = false;
  if (savedTime > 0 && ready) video.currentTime = Math.min(savedTime, video.duration);
  status.textContent = `本地预览：${selectedFile.name} · 不会上传。${ready ? '' : '此文件暂不支持滚动定位。'}`;
  updateMotion();
 };
 const playback = () => {
  if (!video.paused && (document.hidden || !visible() || sync.checked || userPaused || reduced() && !manualIntent)) {
   pauseByPolicy();
   return;
  }
  if (video.paused && ready && !policyPaused && !sync.checked) userPaused = true;
  if (!video.paused) {
   policyPaused = false;
   sync.checked = false;
   desiredTime = null;
   updateMotion();
  }
  play.textContent = video.paused ? '播放' : '暂停';
 };
 const togglePlay = async () => {
  if (!video.paused) { userPaused = true; video.pause(); return; }
  userPaused = false;
  manualIntent = true;
  policyPaused = false;
  silence();
  sync.checked = false;
  updateMotion();
  try { await video.play(); }
  catch { if (!disposed) status.textContent = '暂时无法播放。请使用播放器重试，或选择浏览器支持的视频文件。'; }
 };
 const toggleSync = () => {
  if (sync.checked && !reduced()) pauseByPolicy();
  updateMotion();
  queueScroll();
 };
 const remove = () => setFile(null);
 const error = () => {
  if (!objectURL || disposed) return;
  ready = false;
  play.disabled = true;
  updateMotion();
  status.textContent = '浏览器无法读取此视频。可换用支持的视频文件；文件未上传。';
 };
 // Gesture fallback stays local to the selected, visible file and is silent.
 const retryVisiblePlayback = () => {
  if (disposed || !objectURL || document.hidden || !visible() || reduced() || sync.checked || userPaused) return;
  silence();
  policyPaused = false;
  try { Promise.resolve(video.play()).catch(() => {}); } catch { /* Keep the poster. */ }
 };
 const nativeIntent = () => { manualIntent = true; userPaused = false; };
 const preferenceObserver = new MutationObserver(updateMotion);
 preferenceObserver.observe(document.documentElement, {attributes: true, attributeFilter: ['data-reduced-motion']});
 input.addEventListener('change', choose);
 video.addEventListener('loadedmetadata', metadata);
 video.addEventListener('pointerdown', nativeIntent);
 video.addEventListener('keydown', nativeIntent);
 video.addEventListener('volumechange', silence);
 document.addEventListener('visibilitychange', queueScroll);
 window.addEventListener('touchstart', retryVisiblePlayback, {passive: true, once: true});
 window.addEventListener('scroll', retryVisiblePlayback, {passive: true, once: true});
 video.addEventListener('error', error);
 video.addEventListener('play', playback);
 video.addEventListener('pause', playback);
 video.addEventListener('ended', playback);
 video.addEventListener('seeked', applySeek);
 play.addEventListener('click', togglePlay);
 sync.addEventListener('change', toggleSync);
 clear.addEventListener('click', remove);
 motion.addEventListener('change', updateMotion);
 window.addEventListener('scroll', queueScroll, {passive: true});
 window.addEventListener('resize', queueScroll, {passive: true});
 setFile(selectedFile);
 return () => {
  disposed = true;
  savedTime = video.currentTime || 0;
  cancelAnimationFrame(frame);
  preferenceObserver.disconnect();
  input.removeEventListener('change', choose);
  video.removeEventListener('loadedmetadata', metadata);
  video.removeEventListener('pointerdown', nativeIntent);
  video.removeEventListener('keydown', nativeIntent);
  video.removeEventListener('volumechange', silence);
  document.removeEventListener('visibilitychange', queueScroll);
  window.removeEventListener('touchstart', retryVisiblePlayback);
  window.removeEventListener('scroll', retryVisiblePlayback);
  video.removeEventListener('error', error);
  video.removeEventListener('play', playback);
  video.removeEventListener('pause', playback);
  video.removeEventListener('ended', playback);
  video.removeEventListener('seeked', applySeek);
  play.removeEventListener('click', togglePlay);
  sync.removeEventListener('change', toggleSync);
  clear.removeEventListener('click', remove);
  motion.removeEventListener('change', updateMotion);
  window.removeEventListener('scroll', queueScroll);
  window.removeEventListener('resize', queueScroll);
  resetSource();
  if (readDisplayMode() !== 'dynamic') { selectedFile = null; savedTime = 0; }
 };
}
