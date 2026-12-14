// Archive source is preserved in vendor/. The workflow shader variant removes
// hover deformation and shimmer. The native dialog uses the shared curtain.
// No framework or scrolling library is bundled.
import fs from 'node:fs';
import path from 'node:path';
import {build} from 'esbuild';
import sharp from 'sharp';
import {WORKFLOW_BG_POOL,WORKFLOW_GLASS_SHEET} from '../public/js/workflow-backgrounds.js';
const dir=path.resolve('vendor/case-transitions');
let source=fs.readFileSync(path.join(dir,'engine.ts'),'utf8');
function inject(from,to){if(!source.includes(from))throw Error('Upstream bridge anchor missing: '+from);source=source.replace(from,to);}
inject('  onReady: () => void;',`  onReady: () => void;
  nativeTrack?: boolean;
  mountGlass?: (gl: WebGLRenderingContext, program: WebGLProgram) => {resize: Function, bind: Function, dispose: Function};
  initialProgress?: number;
  planeHeight?: () => number;
  planeWidth?: () => number;
  skipEntry?: boolean;
  onSnap?: (index: number) => void;
  onMotion?: (state: unknown) => void;
  onError?: (error: unknown) => void;`);
inject('{ projects, onFrame, onReady, onOpenChange, onCaseFrame }: Options,','{ projects, onFrame, onReady, onOpenChange, onCaseFrame, nativeTrack, mountGlass, initialProgress = 0, planeHeight, planeWidth, skipEntry, onSnap, onMotion, onError }: Options,');
inject('  const gl =',`  const PROJECT_COUNT = projects.length;
  const PROJECTS = projects;
  const gl =`);
// Accumulate straight source RGB into the premultiplied transparent framebuffer.
inject('  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);', '  if (nativeTrack) gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);\n  else gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);');
inject('  const program = createProgram(gl, vertexShader, fragmentShader);', '  const program = createProgram(gl, vertexShader, fragmentShader);\n  const glass = mountGlass?.(gl, program);');
inject('    rebuildGrid();', '    rebuildGrid();\n    glass?.resize(vw, vh);');
// Upload native card canvases directly. URL-backed gallery images keep their loader.
inject('function loadTexture(gl: WebGLRenderingContext, src: string)', 'function loadTexture(gl: WebGLRenderingContext, src: string | HTMLCanvasElement)');
inject('    const image = new Image();\n    image.crossOrigin = "anonymous";\n    image.onload = () => {', `    const image = typeof src === "string" ? new Image() : src;
    const upload = () => {`);
inject('    image.onerror = () => reject(new Error(src));\n    image.src = src;', `    if (typeof src === "string" && image instanceof HTMLImageElement) {
      image.crossOrigin = "anonymous"; image.onload = upload;
      image.onerror = () => reject(new Error(src)); image.src = src;
    } else upload();`);
// The host supplies portrait dimensions; upstream timing remains unchanged. Scroll events update a target, never the interpolated output.
inject('  let planePx = 1;', '  let planePx = 1;\n  let planeWide = 1;');
inject('    planePx = vh * SLIDER.planeHeightRatio;', '    planePx = planeHeight?.() || vh * SLIDER.planeHeightRatio;\n    planeWide = planeWidth?.() || planePx;');
inject('  let virtualY = 0;', `  let navigationHeld = false;
  let navigationHeldAt = 0;
  let targetProgress = initialProgress;
  let progressSnapAt = 0;
  let velocity = 0;
  let virtualY = 0;`);
source = source.replaceAll('clipW(planePx)', 'clipW(planeWide)');
source = source.replaceAll('vw * 0.5 - planePx * 0.5', 'vw * 0.5 - planeWide * 0.5');
source = source.replaceAll('mesh.offsetPos.x = planePx *', 'mesh.offsetPos.x = planeWide *');
// Render at device resolution. All projection and motion remain in CSS pixels.
inject('    canvas.width = vw * SLIDER.pixelRatio;',`    const resolution = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.width = Math.round(vw * SLIDER.pixelRatio * resolution);`);
inject('    canvas.height = vh * SLIDER.pixelRatio;','    canvas.height = Math.round(vh * SLIDER.pixelRatio * resolution);');
inject('    gl.viewport(0, 0, vw, vh);','    gl.viewport(0, 0, canvas.width, canvas.height);');
inject('      const y = wrap(origin - outputY + step * i, loop) - step;',`      const y = (nativeTrack ? origin - outputY + step * i : wrap(origin - outputY + step * i, loop)) - step;`);
inject('      const progress = mapRange(y, vh, -step + spacing, -1, 1);', `      let progress = mapRange(y, vh, -step + spacing, -1, 1);
      if (nativeTrack && Math.abs(progress) < 1e-12) progress = 0;`);
inject('        placeMesh(x, y, mesh);',`        if (nativeTrack) mesh.grayscale = 0;
        placeMesh(x, y, mesh);
        // Fit the complete fold inside the sticky viewport. Only the host
        // model matrix contains the fold; the workflow shader removes Z rotation.
        if (nativeTrack && entry >= 1 && openPhase === "idle") {
          const distance = Math.abs(progress);
          const phaseStep = 2 * step / (vh + planePx);
          const t = clamp(distance / phaseStep, 0, 1);
          const scale = Math.pow(1 - t * t, 2);
          const centerX = vw / 2;
          const centerY = vh / 2 - Math.sign(progress) * (planePx * 0.7 + Math.min(spacing, 16)) * t;
          mesh.model[0] = scale; mesh.model[5] = scale;
          // Each front mesh occupies a disjoint depth band. The shader bounds
          // its local curve to ±0.2; neighboring bands stay 0.55 apart.
          mesh.model[14] = -(i - outputY / step) * 0.55;
          mesh.model[12] = clipX(centerX - planeWide * scale / 2);
          mesh.model[13] = clipY(centerY - planePx * scale / 2);
          if (t >= 0.99999) mesh.hide = 1;
        }`);
inject('    locked = true;\n    renderingLocked = true;\n    entryFrom =', '    if (nativeTrack) outputY = virtualY = 0;\n    locked = true;\n    renderingLocked = true;\n    entryFrom =');
inject('    const dt = Math.min(now - last, 48);\n    last = now;\n    const hz = (dt * SLIDER.deltaBaseHz) / 1000;',`    // A resumed RAF can carry an earlier timestamp than the wakeup timer.
    const dt = Math.max(0, Math.min(now - last, 48));
    last = Math.max(last, now);
    // Keep drawing the exact last meshes while navigation owns input. The
    // animation clock resumes from the same entry/lerp/snap state on close.
    if (navigationHeld) {
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      items.flatMap(item=>item.sides.map(mesh=>({mesh,texture:item.textures[0]})))
        .sort((a,b)=>b.mesh.model[14]-a.mesh.model[14])
        .forEach(({mesh,texture})=>drawMesh(mesh,texture,now/1000));
      stopFrame(); sleeping = true;
      return;
    }
    const previousOutput = outputY;
    const hz = (dt * SLIDER.deltaBaseHz) / 1000;`);
// Use elapsed time for the native fold; finish once its remaining travel
// is below a device pixel instead of leaving a visibly parked card unclickable.
inject('    const damp = SLIDER.lerpDamping * hz;', '    const damp = nativeTrack ? 1 - Math.exp(-dt / 82) : SLIDER.lerpDamping * hz;');
inject('if (Math.abs(virtualY - outputY) < SLIDER.lerpPrecision)', 'if (Math.abs(virtualY - outputY) < (nativeTrack ? 0.3 : SLIDER.lerpPrecision))');
inject('        locked = false;\n        renderingLocked = false;',`        locked = false;
        renderingLocked = false;
        if (nativeTrack) virtualY = targetProgress * (planePx + vh * SLIDER.spacingRatio);`);
inject('    const frames = layout();', `    if (nativeTrack && progressSnapAt && now >= progressSnapAt && !locked) {
      progressSnapAt = 0;
      targetProgress = clamp(Math.round(targetProgress), 0, PROJECT_COUNT - 1);
      virtualY = targetProgress * (planePx + vh * SLIDER.spacingRatio);
      velX = velY = 0;
      onSnap?.(targetProgress);
    }
    velocity = (outputY - previousOutput) / Math.max(hz, 0.001);
    const frames = layout();
    onMotion?.({openPhase, openIndex, targetProgress, outputProgress: outputY / (planePx + vh * SLIDER.spacingRatio), velocity, entry, locked, width: planeWide, height: planePx, frames: frames.map((f,i)=>({...f, grayscale:items[i].sides[0].grayscale, depth:items[i].sides[0].model[14], meshCount:items[i].sides.length}))});`);
inject('    if (snapAt && now >= snapAt', '    if (!nativeTrack && snapAt && now >= snapAt');
inject('    gl.uniform2f(u.mousePos, mouseClip.x, mouseClip.y);', '    gl.uniform2f(u.mousePos, nativeTrack && Math.abs(mesh.progress) > 0.01 ? -10000 : mouseClip.x, mouseClip.y);');
// Follow display refreshes. A timer and an 8ms threshold compete with a 120Hz
// display (8.33ms), dropping valid frames when their timestamps jitter.
inject('  let timer = 0;\n  let lastTickAt = 0;\n','');
inject(`  const schedule = () => {
    cancelAnimationFrame(raf);
    window.clearTimeout(timer);
    raf = requestAnimationFrame(tick);
    timer = window.setTimeout(() => tick(performance.now()), 24);
  };`, `  let sleeping = false;
  const stopFrame = () => {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  };
  const schedule = () => {
    sleeping = false;
    if (!raf) raf = requestAnimationFrame(now => {
      raf = 0;
      tick(now);
    });
  };`);
inject(`    if (now - lastTickAt < 8) {
      schedule();
      return;
    }
    lastTickAt = now;
`,'');
inject('      cancelAnimationFrame(raf);\n      window.clearTimeout(timer);','      stopFrame();');
// The compositor retains the last full-resolution frame while the rail rests.
inject('    schedule();\n  };\n\n  const startEntry',`    const moving = (entry > 0 && entry < 1) || progressSnapAt || outputY !== virtualY || openPhase !== "idle";
    if (inView && !document.hidden && (!nativeTrack || moving)) schedule();
    else {
      stopFrame();
      sleeping = true;
    }
  };

  const startEntry`);
inject('    entry = 0.001;', '    entry = 0.001;\n    if (sleeping) { last = performance.now(); schedule(); }');
inject('      applySize(width, height);', '      applySize(width, height);\n      if (sleeping) schedule();');
inject('      ready = true;\n      layout();', `      ready = true;\n      if (skipEntry) {\n        entry = 1; locked = false; renderingLocked = false;\n        outputY = virtualY = targetProgress * (planePx + vh * SLIDER.spacingRatio);\n        items.forEach(item => item.sides.forEach(mesh => { mesh.hide = 0; }));\n      }\n      layout();`);
// Present the first complete layout in the same paint that reveals the canvas.
inject('      onReady();', `      onReady();
      if (nativeTrack && !disposed) tick(performance.now());`);
inject('\n      console.warn(err);','\n      onError?.(err);');
inject('    inView = entry?.isIntersecting ?? true;',`    if (!navigationHeld) inView = entry?.isIntersecting ?? true;
    if (inView || navigationHeld) { last = performance.now(); schedule(); }`);
inject('  io.observe(canvas);',`  io.observe(canvas);
  const wake = () => { if (!document.hidden && inView) { last = performance.now(); schedule(); } };
  document.addEventListener('visibilitychange', wake);`);
// Pin a selected project before painting the dialog or restoring its native card.
inject('  return {\n    addDelta:',`  return {
    setNavigationHold: (held: boolean) => {
      if (held === navigationHeld) return;
      const now = performance.now();
      if (held) navigationHeldAt = now;
      else if (progressSnapAt) progressSnapAt += now-navigationHeldAt;
      navigationHeld = held; last = now;
      if (held || inView) schedule();
    },
    setProgress: (value: number, snap = true) => {
      if (navigationHeld) return;
      targetProgress = clamp(value, 0, PROJECT_COUNT - 1);
      if (!locked) virtualY = targetProgress * (planePx + vh * SLIDER.spacingRatio);
      progressSnapAt = snap ? performance.now() + 180 : 0;
      if (sleeping) { last = performance.now(); schedule(); }
    },
    settleAt: (index: number) => {
      targetProgress = clamp(index, 0, PROJECT_COUNT - 1);
      progressSnapAt = snapAt = 0;
      velX = velY = 0;
      entry = 1;
      locked = renderingLocked = false;
      outputY = virtualY = targetProgress * (planePx + vh * SLIDER.spacingRatio);
      for (const item of items) for (const mesh of item.sides) {
        mesh.transition = 0; mesh.curviness = 1;
        mesh.offsetScale.x = mesh.offsetScale.y = 0;
        mesh.offsetPos.x = mesh.offsetPos.y = 0;
      }
      layout();
      schedule();
    },
    addDelta:`);
inject('textureCache.forEach((t, src) => {','textureCache.forEach((t) => {');
inject('      io.disconnect();',`      io.disconnect();
      document.removeEventListener('visibilitychange', wake);`);

inject('  const drawMesh = (mesh: Mesh, texture: WebGLTexture, time: number, extra?: { grayscale?: number }) => {',`  const drawMesh = (mesh: Mesh, texture: WebGLTexture, time: number, extra?: { grayscale?: number }) => {
    if (nativeTrack && openPhase !== "idle") return;`);

inject('    sides: [Mesh, Mesh];', '    sides: Mesh[];');
inject('          sides: [makeMesh(false, project.imageSize), makeMesh(true, project.imageSize)],', '          sides: nativeTrack ? [makeMesh(false, project.imageSize)] : [makeMesh(false, project.imageSize), makeMesh(true, project.imageSize)],');
inject('    gl.uniform1f(u.scaleProgress, mesh.scaleProgress);','    gl.uniform1f(u.scaleProgress, nativeTrack ? 0 : mesh.scaleProgress);');
inject('    gl.uniform1f(u.ripple, mesh.ripple);','    gl.uniform1f(u.ripple, nativeTrack ? 0 : mesh.ripple);');
inject('    gl.uniform1f(u.transition, mesh.transition);','    gl.uniform1f(u.transition, nativeTrack ? 0 : mesh.transition);');
inject('    gl.uniform1f(u.curviness, mesh.curviness);','    gl.uniform1f(u.curviness, nativeTrack && entry >= 1 ? mesh.curviness * 0.65 : mesh.curviness);');
source=source.replaceAll('gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);','glass?.bind();\n      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);');
inject('      io.disconnect();','      glass?.dispose();\n      io.disconnect();');
source += '\nexport { SLIDER, OPEN } from "./data";\n';
await build({stdin:{contents:source,resolveDir:dir,sourcefile:'engine-native.ts',loader:'ts'},bundle:true,format:'esm',target:'es2020',outfile:'public/js/workflow-case-engine.js',legalComments:'inline',plugins:[{
 name:'workflow-real-projects-only',setup(bundler){bundler.onLoad({filter:/\/shaders\.ts$/},()=>({contents:fs.readFileSync('src/workflow/shaders.ts','utf8'),loader:'ts'}));bundler.onLoad({filter:/\/data\.ts$/},args=>({
  // Keep the supplied data.ts on disk, including all animation parameters.
  // Exclude its unrelated demo-project factory from the shipped application.
  contents:fs.readFileSync(args.path,'utf8').replace('export const PROJECT_COUNT = PROJECTS.length;', 'export const PROJECT_COUNT = 0;').replace('export const PROJECTS: Project[] = [1, 2, 3, 4, 5, 6, 7].map(look);','export const PROJECTS: Project[] = [];').replace('const LOOK_VIDEOS = Array.from({ length: 7 }, (_, i) => `/video/h-${i + 1}.mp4`);','const LOOK_VIDEOS: string[] = [];'),loader:'ts',
 }));},
}]});
// Small photographic inputs for the blur, in the same order as the stage pool.
const {tileWidth,tileHeight,columns}=WORKFLOW_GLASS_SHEET;
const tiles=await Promise.all(WORKFLOW_BG_POOL.map(async(photo,index)=>({
 input:await sharp(path.join('public',photo.src)).resize(tileWidth,tileHeight,{fit:'fill'}).png().toBuffer(),
 left:index%columns*tileWidth,top:Math.floor(index/columns)*tileHeight
})));
await sharp({create:{width:columns*tileWidth,height:Math.ceil(tiles.length/columns)*tileHeight,channels:3,background:'#100e0c'}})
 .composite(tiles).webp({quality:84}).toFile(path.join('public',WORKFLOW_GLASS_SHEET.src));
console.log('Built Case Transitions with the native workflow track.');
