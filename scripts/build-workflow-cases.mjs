// Archive source is preserved in vendor/. The workflow shader variant removes
// hover deformation and shimmer; native open/close uses original Track/easing.
// No framework or scrolling library is bundled.
import fs from 'node:fs';
import path from 'node:path';
import {build} from 'esbuild';
const dir=path.resolve('vendor/case-transitions');
let source=fs.readFileSync(path.join(dir,'engine.ts'),'utf8');
function inject(from,to){if(!source.includes(from))throw Error('Upstream bridge anchor missing: '+from);source=source.replace(from,to);}
inject('  onReady: () => void;',`  onReady: () => void;
  nativeTrack?: boolean;
  openRect?: () => {x:number;y:number;width:number;height:number};
  initialProgress?: number;
  planeHeight?: () => number;
  planeWidth?: () => number;
  skipEntry?: boolean;
  onSnap?: (index: number) => void;
  onMotion?: (state: unknown) => void;
  onError?: (error: unknown) => void;
  pickImages?: string[];`);
inject('{ projects, onFrame, onReady, onOpenChange, onCaseFrame }: Options,','{ projects, onFrame, onReady, onOpenChange, onCaseFrame, nativeTrack, openRect, initialProgress = 0, planeHeight, planeWidth, skipEntry, onSnap, onMotion, onError, pickImages }: Options,');
inject('  const gl =',`  const PROJECT_COUNT = projects.length;
  const PROJECTS = projects;
  let pickTextures: WebGLTexture[] = [];
  let liftTextures: WebGLTexture[] = [];
  const gl =`);
// The host supplies portrait dimensions; upstream timing remains unchanged. Scroll events update a target, never the interpolated output.
inject('  let planePx = 1;', '  let planePx = 1;\n  let planeWide = 1;');
inject('    planePx = vh * SLIDER.planeHeightRatio;', '    planePx = planeHeight?.() || vh * SLIDER.planeHeightRatio;\n    planeWide = planeWidth?.() || planePx;');
inject('  let virtualY = 0;', `  let navigationHeld = false;
  let navigationHeldAt = 0;
  let targetProgress = initialProgress;
  let progressSnapAt = 0;
  let velocity = 0;
  let surfaceMix = 0;
  let virtualY = 0;`);
source = source.replaceAll('clipW(planePx)', 'clipW(planeWide)');
source = source.replaceAll('vw * 0.5 - planePx * 0.5', 'vw * 0.5 - planeWide * 0.5');
source = source.replaceAll('mesh.offsetPos.x = planePx *', 'mesh.offsetPos.x = planeWide *');
// Render at device resolution. All projection and motion remain in CSS pixels.
inject('    canvas.width = vw * SLIDER.pixelRatio;',`    const resolution = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(vw * SLIDER.pixelRatio * resolution);`);
inject('    canvas.height = vh * SLIDER.pixelRatio;','    canvas.height = Math.round(vh * SLIDER.pixelRatio * resolution);');
inject('    gl.viewport(0, 0, vw, vh);','    gl.viewport(0, 0, canvas.width, canvas.height);');
inject('      const y = wrap(origin - outputY + step * i, loop) - step;',`      const y = (nativeTrack ? origin - outputY + step * i : wrap(origin - outputY + step * i, loop)) - step;`);
inject('      const progress = mapRange(y, vh, -step + spacing, -1, 1);', `      let progress = mapRange(y, vh, -step + spacing, -1, 1);
      if (nativeTrack && Math.abs(progress) < 1e-12) progress = 0;`);
inject('        placeMesh(x, y, mesh);',`        if (nativeTrack) mesh.grayscale = clamp(Math.abs(progress) / 0.65, 0, 1);
        placeMesh(x, y, mesh);
        // Fit the complete fold inside the sticky viewport. Only the host
        // model matrix contains the fold; the workflow shader removes Z rotation.
        if (nativeTrack && entry >= 1 && openPhase === "idle") {
          const distance = Math.abs(progress);
          const phaseStep = 2 * step / (vh + planePx);
          const t = clamp(distance / phaseStep, 0, 1);
          const scale = Math.pow(1 - t * t, 2);
          const centerX = vw / 2 - Math.sign(progress) * Math.min(vw * 0.09, 90) * t;
          const centerY = vh / 2 - Math.sign(progress) * vh * 0.22 * t;
          mesh.model[0] = scale; mesh.model[5] = scale;
          // Each front mesh occupies a disjoint depth band. The shader bounds
          // its local curve to ±0.2; neighboring bands stay 0.55 apart.
          mesh.model[14] = -(i - outputY / step) * 0.55;
          mesh.model[12] = clipX(centerX - planeWide * scale / 2);
          mesh.model[13] = clipY(centerY - planePx * scale / 2);
          if (t >= 0.99999) mesh.hide = 1;
        }`);
inject('    locked = true;\n    renderingLocked = true;\n    entryFrom =', '    if (nativeTrack) outputY = virtualY = 0;\n    locked = true;\n    renderingLocked = true;\n    entryFrom =');
inject('    const dt = Math.min(now - last, 48);\n    last = now;\n    const hz = (dt * SLIDER.deltaBaseHz) / 1000;',`    const dt = Math.min(now - last, 48);
    last = now;
    // Keep drawing the exact last meshes while navigation owns input. The
    // animation clock resumes from the same entry/lerp/snap state on close.
    if (navigationHeld) {
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      items.flatMap(item=>item.sides.map(mesh=>({mesh,texture:item.textures[0]})))
        .sort((a,b)=>b.mesh.model[14]-a.mesh.model[14])
        .forEach(({mesh,texture})=>drawMesh(mesh,texture,now/1000));
      schedule();
      return;
    }
    const previousOutput = outputY;
    const hz = (dt * SLIDER.deltaBaseHz) / 1000;`);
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
    onMotion?.({openPhase, openIndex, surfaceMix, targetProgress, outputProgress: outputY / (planePx + vh * SLIDER.spacingRatio), velocity, entry, locked, width: planeWide, height: planePx, frames: frames.map((f,i)=>({...f, grayscale:items[i].sides[0].grayscale, depth:items[i].sides[0].model[14], meshCount:items[i].sides.length}))});`);
inject('    if (snapAt && now >= snapAt', '    if (!nativeTrack && snapAt && now >= snapAt');
inject('    gl.uniform2f(u.mousePos, mouseClip.x, mouseClip.y);', '    gl.uniform2f(u.mousePos, nativeTrack && Math.abs(mesh.progress) > 0.01 ? -10000 : mouseClip.x, mouseClip.y);');
inject('    schedule();\n  };\n\n  const startEntry',`    if (inView && !document.hidden) schedule();
  };

  const startEntry`);
inject('  Promise.all(projects.map((p) => loadTexture(gl, p.image)))',`  Promise.all([
    Promise.all(projects.map((p) => loadTexture(gl, p.image))),
    Promise.all((pickImages || []).map((src) => loadTexture(gl, src))),
    Promise.all(projects.map(p => loadTexture(gl, p.liftImage || p.image))),
  ])`);
inject('    .then((textures) => {',`    .then(([textures, picking, lifted]) => {
      pickTextures = picking;
      liftTextures = lifted;`);
inject('        textures.forEach((t) => gl.deleteTexture(t));',`        textures.forEach((t) => gl.deleteTexture(t));
        picking.forEach((t) => gl.deleteTexture(t));
        lifted.forEach((t) => gl.deleteTexture(t));`);
inject('      ready = true;\n      layout();', `      ready = true;\n      if (skipEntry) {\n        entry = 1; locked = false; renderingLocked = false;\n        outputY = virtualY = targetProgress * (planePx + vh * SLIDER.spacingRatio);\n        items.forEach(item => item.sides.forEach(mesh => { mesh.hide = 0; }));\n      }\n      layout();`);
inject('      console.warn(err);','      onError?.(err);');
inject('    inView = entry?.isIntersecting ?? true;',`    if (!navigationHeld) inView = entry?.isIntersecting ?? true;
    if (inView || navigationHeld) { last = performance.now(); schedule(); }`);
inject('  io.observe(canvas);',`  io.observe(canvas);
  const wake = () => { if (!document.hidden && inView) { last = performance.now(); schedule(); } };
  document.addEventListener('visibilitychange', wake);`);
// Picking uses the very same vertex/fragment shaders and deformed meshes.
// Link IDs are stored in texture alpha, which the original fragment shader
// preserves. Blending is disabled only for this immediate offscreen readback.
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
      progressSnapAt = snap ? performance.now() + 100 : 0;
    },
    hitTest: (x: number, y: number) => {
      if (!ready || locked || !pickTextures.length) return 0;
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.BLEND);
      items.forEach((item, i) => item.sides.forEach(mesh => drawMesh(mesh, pickTextures[i], performance.now() / 1000, {grayscale: 0})));
      const pixel = new Uint8Array(4);
      gl.readPixels(Math.round(x * canvas.width / vw), Math.round((vh - y) * canvas.height / vh), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      gl.enable(gl.BLEND);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      items.forEach(item => item.sides.forEach(mesh => drawMesh(mesh, item.textures[0], performance.now() / 1000)));
      // WebKit may quantize a sampled alpha one unit below the PNG byte.
      // Spaced codes keep every real link distinct through that conversion.
      return Math.round(pixel[3] / Math.max(1,Math.floor(240/(PROJECT_COUNT*8))));
    },
    addDelta:`);
inject('      io.disconnect();',`      io.disconnect();
      document.removeEventListener('visibilitychange', wake);
      pickTextures.forEach(texture => gl.deleteTexture(texture));
      liftTextures.forEach(texture => gl.deleteTexture(texture));`);

inject('  const drawMesh = (mesh: Mesh, texture: WebGLTexture, time: number, extra?: { grayscale?: number }) => {',`  const drawMesh = (mesh: Mesh, texture: WebGLTexture, time: number, extra?: { grayscale?: number }) => {
    if (nativeTrack && openIndex !== null && openPhase !== "idle" && !extra && liftTextures[openIndex]) texture = liftTextures[openIndex];`);

// Rigid UI panels share the original open/close timing functions and easing.
// Native DOM scroll owns the expanded content; no gallery/second scroll engine.
inject('const isolateOpen = openIndex !== null && openPhase !== "closing";', 'const isolateOpen = openIndex !== null && (nativeTrack || openPhase !== "closing");');
inject('    const target = caseTeaserRect(vw, vh);','    const target = nativeTrack && openRect ? openRect() : caseTeaserRect(vw, vh);');
inject('        x: target.width / Math.max(planePx, 1) - 1,','        x: target.width / Math.max(planeWide, 1) - 1,');
inject('    const zoom = zoomTarget(index);\n    applyItem(index, (mesh) => {',`    const zoom = zoomTarget(index);
    if (nativeTrack) {
      const t0 = performance.now();
      progressSnapAt = 0;
      animEndsAt = t0 + OPEN.zoomMs;
      surfaceMix = 0;
      tracks = [{t0, dur:OPEN.zoomMs, ease:easeInOutExpo, apply:(k)=>{
        surfaceMix = k;
        applyItem(index,mesh=>{mesh.progress=0;mesh.hide=0;mesh.transition=0;mesh.curviness=0;mesh.ripple=0;mesh.scaleProgress=0;mesh.offsetScale.x=zoom.scale.x*k;mesh.offsetScale.y=zoom.scale.y*k;mesh.offsetPos.x=zoom.position.x*k;mesh.offsetPos.y=zoom.position.y*k;});
      }}];
      setOpenPhase("opening",index);
      return;
    }
    applyItem(index, (mesh) => {`);
inject('  const beginHeaderClose = (index: number) => {',`  const beginHeaderClose = (index: number) => {
    if (nativeTrack) {
      const first=items[index].sides[0];
      const scale={...first.offsetScale},pos={...first.offsetPos};
      const t0=performance.now();animEndsAt=t0+OPEN.closeMs;
      tracks=[{t0,dur:OPEN.closeMs,ease:easeOutExpo,apply:(k)=>{
        surfaceMix=1-k;
        applyItem(index,mesh=>{mesh.progress=0;mesh.hide=0;mesh.transition=0;mesh.curviness=0;mesh.ripple=0;mesh.scaleProgress=0;mesh.offsetScale.x=scale.x*(1-k);mesh.offsetScale.y=scale.y*(1-k);mesh.offsetPos.x=pos.x*(1-k);mesh.offsetPos.y=pos.y*(1-k);});
      }}];return;
    }`);
inject('  const startCase = (index: number) => {','  const startCase = (index: number) => {\n    if (nativeTrack) {surfaceMix=1;return;}');
inject('  const finishClose = () => {','  const finishClose = () => {\n    surfaceMix=0;');
inject('    sides: [Mesh, Mesh];', '    sides: Mesh[];');
inject('          sides: [makeMesh(false, project.imageSize), makeMesh(true, project.imageSize)],', '          sides: nativeTrack ? [makeMesh(false, project.imageSize)] : [makeMesh(false, project.imageSize), makeMesh(true, project.imageSize)],');
inject('    grayscale: loc(gl, program, "grayscale"),','    surfaceMix: loc(gl, program, "surfaceMix"),\n    grayscale: loc(gl, program, "grayscale"),');
inject('    gl.uniform1f(u.scaleProgress, mesh.scaleProgress);','    gl.uniform1f(u.surfaceMix, nativeTrack ? Math.min(surfaceMix * 5,1) : 0);\n    gl.uniform1f(u.scaleProgress, nativeTrack ? 0 : mesh.scaleProgress);');
inject('    gl.uniform1f(u.ripple, mesh.ripple);','    gl.uniform1f(u.ripple, nativeTrack ? 0 : mesh.ripple);');
inject('    gl.uniform1f(u.transition, mesh.transition);','    gl.uniform1f(u.transition, nativeTrack ? 0 : mesh.transition);');
inject('    gl.uniform1f(u.curviness, mesh.curviness);','    gl.uniform1f(u.curviness, nativeTrack && entry >= 1 ? mesh.curviness * 0.65 : mesh.curviness);');
source += '\nexport { SLIDER, OPEN } from "./data";\n';
await build({stdin:{contents:source,resolveDir:dir,sourcefile:'engine-native.ts',loader:'ts'},bundle:true,format:'esm',target:'es2020',outfile:'public/js/workflow-case-engine.js',legalComments:'inline',plugins:[{
 name:'workflow-real-projects-only',setup(bundler){bundler.onLoad({filter:/\/shaders\.ts$/},()=>({contents:fs.readFileSync('src/workflow/shaders.ts','utf8'),loader:'ts'}));bundler.onLoad({filter:/\/data\.ts$/},args=>({
  // Keep the supplied data.ts on disk, including all animation parameters.
  // Exclude its unrelated demo-project factory from the shipped application.
  contents:fs.readFileSync(args.path,'utf8').replace('export const PROJECTS: Project[] = [1, 2, 3, 4, 5, 6, 7].map(look);','export const PROJECTS: Project[] = [];').replace('const LOOK_VIDEOS = Array.from({ length: 7 }, (_, i) => `/video/h-${i + 1}.mp4`);','const LOOK_VIDEOS: string[] = [];'),loader:'ts',
 }));},
}]});
console.log('Built original Case Transitions with native sticky track / texture picking bridge.');
