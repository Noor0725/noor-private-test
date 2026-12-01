// Reproducible port of the supplied source. Originals remain unchanged in vendor/.
import fs from 'node:fs';
import {build} from 'esbuild';
const dir='vendor/magazine-timeline/';
let source=fs.readFileSync(dir+'engine.ts','utf8');
const data=fs.readFileSync(dir+'data.ts','utf8');
const shell=fs.readFileSync(dir+'TimelineShell.tsx','utf8');
function adapt(from,to){if(!source.includes(from))throw Error('Missing magazine source anchor: '+from);source=source.replace(from,to);}
adapt('import gsap from "gsap";','');
adapt('import { MT_FX, MT_PHYSICS, MT_SLIDES, timelineStickLabels } from "./data";',data.match(/export const MT_PHYSICS = \{[\s\S]*?\} as const;/)[0]);
// The only GSAP use in engine.ts is its numeric wrap helper (same modulo formula).
adapt('return gsap.utils.wrap(min, max, value);','const range = max - min; return ((range + (value - min) % range) % range) + min;');
adapt('options: { onYear?: (year: number) => void } = {},','options: { onYear?: (year: number) => void; count: number; labels: {index: number; text: string}[]; quiet?: boolean; initial?: number; initialIndex?: number; onSelect?: (index:number)=>void } ,');
source=source.replaceAll('MT_SLIDES.length','options.count').replace('timelineStickLabels()','options.labels');
adapt('const stage = carousel;','const stage = root;');
adapt('  let year = -1;', '  let year = -1;\n  let moved = false;\n  let activePointer: number | null = null;\n  let downTarget: Element | null = null;');
adapt('stick.ctx.strokeStyle = "#000";','stick.ctx.strokeStyle = getComputedStyle(root).color;');
// Index zero shares the center of the card track and the ruler's first major tick.
adapt('  function apply(dt: number)', `  function centerOffset(){
    const first=recs[0], bounds=root.getBoundingClientRect();
    return first?(first.left+first.end)/2-bounds.left-bounds.width/2:0;
  }
  let activeIndex=-1, center=0;
  function apply(dt: number)`);
adapt('    resizeSticks();','    center=centerOffset();\n    resizeSticks();');
adapt('stick.U = sx * scale;',`stick.U = (sx-center)*scale-stick.w/2;
    const index=wrap(0,setCount,Math.round((sx-center)*setCount/total));
    if(index!==activeIndex){activeIndex=index;options.onSelect?.(index);}`);
adapt('sx = damp(sx, x, p.lerp, dt);','sx = options.quiet ? x : damp(sx, x, p.lerp, dt);');
adapt('if (rec.content && window.innerWidth >= 650)', 'if (rec.content && window.innerWidth >= 650 && !options.quiet)');
// Keep movement equations; pointer events support both touch and mouse at any width.
const begin=source.indexOf('  function point('), end=source.indexOf('  function onWheel(',begin);
source=source.slice(0,begin)+`  function onDown(e: PointerEvent) {
    if (!enabled || !e.isPrimary || e.button !== 0 || (e.target as Element).closest('.night-tools')) return;
    dragging = true; moved = false; activePointer = e.pointerId; downTarget = e.target as Element;
    downX = originX = e.clientX; downY = e.clientY; startX = x + e.clientX * gain;
    stage.classList.add('is-grabbing');
  }
  function onMove(e: PointerEvent) {
    if (!dragging || !enabled || e.pointerId !== activePointer) return;
    const dx = e.clientX - downX, dy = e.clientY - downY;
    if (!moved && Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > p.clickSlop) { onUp(e); return; }
    if (Math.abs(dx) > p.clickSlop) { moved = true; stage.setPointerCapture?.(e.pointerId); }
    if (!moved) return;
    if (e.cancelable) e.preventDefault();
    x = startX - e.clientX * gain;
  }
  function onUp(e: PointerEvent) {
    if (e.pointerId !== activePointer) return;
    dragging = false; stage.classList.remove('is-grabbing');
    if (stage.hasPointerCapture?.(e.pointerId)) stage.releasePointerCapture(e.pointerId);
    activePointer = null;
  }
  function onClick(e: MouseEvent) {
    if (moved && stage.contains(e.target as Node)) { e.preventDefault(); e.stopImmediatePropagation(); }
    moved = false;
  }
`+source.slice(end);
adapt('if (!enabled) return;\n    e.preventDefault();\n    x += e.deltaY + e.deltaX;',`if (!enabled || e.ctrlKey || (e.target as Element).closest('.night-tools')) return;
    e.preventDefault(); e.stopPropagation();
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? root.clientWidth : 1;
    x += (e.deltaY + e.deltaX) * unit;`);
adapt('if (!enabled || (e.key', 'if (!root.contains(document.activeElement) || (e.target as Element).matches("input,select,textarea") || !enabled || (e.key');
const bindStart=source.indexOf('  const small ='), bindEnd=source.indexOf('  measure();\n  x = 0;',bindStart);
source=source.slice(0,bindStart)+`  const listeners: (() => void)[] = [];
  function listen(el: EventTarget, type: string, fn: any, options?: any) {
    el.addEventListener(type, fn, options); listeners.push(() => el.removeEventListener(type, fn, options));
  }
  listen(stage, 'pointerdown', onDown);
  listen(window, 'pointermove', onMove, {passive:false});
  listen(window, 'pointerup', onUp); listen(window, 'pointercancel', onUp);
  listen(window, 'click', onClick, true);
  listen(stage, 'wheel', onWheel, {passive:false});
  listen(stage, 'keydown', onKey);
  listen(cv, 'mouseenter', () => {stick.hover=true;});
  listen(cv, 'mouseleave', () => {stick.hover=false;stick.mx=-1;});
  listen(cv, 'mousemove', (e: MouseEvent) => {stick.mx=e.offsetX;});
  listen(window, 'resize', onResize);
  const observer = new ResizeObserver(onResize); observer.observe(root);
`+source.slice(bindEnd);
adapt('  x = 0;\n  sx = 0;', '  x = options.initialIndex == null ? options.initial || 0 : center + total * options.initialIndex / setCount;\n  sx = x;');
adapt('      unbind();','      observer.disconnect();\n      listeners.forEach(stop => stop());');
adapt('  destroy: () => void;', '  destroy: () => void;\n  position?: () => number;');
adapt('  return {\n    destroy() {', '  return {\n    position: () => sx,\n    select(index:number){const target=center+total*index/setCount;x=target+Math.round((sx-target)/total)*total;},\n    destroy() {');
// The original scramble function, unchanged except its export.
source+='\nconst CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";\nexport '+shell.slice(shell.indexOf('function scrambleTo('),shell.indexOf('\nfunction PlayIcon'));
await build({stdin:{contents:source,loader:'ts',sourcefile:'magazine-timeline/engine.ts'},outfile:'public/js/activity-timeline-engine.js',format:'esm',target:'safari15',banner:{js:'// Generated from vendor/magazine-timeline by scripts/build-activity-timeline.mjs. Do not hand-edit.'}});
