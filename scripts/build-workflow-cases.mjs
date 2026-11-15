// The supplied source stays byte-for-byte in vendor/case-transitions.
// Only host integration is injected here; shader text, easing, entry and curl
// timelines are compiled verbatim. No framework or scrolling library is bundled.
import fs from 'node:fs';
import path from 'node:path';
import {build} from 'esbuild';
const dir=path.resolve('vendor/case-transitions');
let source=fs.readFileSync(path.join(dir,'engine.ts'),'utf8');
function inject(from,to){if(!source.includes(from))throw Error('Upstream bridge anchor missing: '+from);source=source.replace(from,to);}
inject('  onReady: () => void;',`  onReady: () => void;
  nativePage?: () => number;
  planeWidth?: () => number;
  skipEntry?: boolean;
  onError?: (error: unknown) => void;
  pickImages?: string[];`);
inject('{ projects, onFrame, onReady, onOpenChange, onCaseFrame }: Options,','{ projects, onFrame, onReady, onOpenChange, onCaseFrame, nativePage, planeWidth, skipEntry, onError, pickImages }: Options,');
inject('  const gl =',`  const PROJECT_COUNT = projects.length;
  const PROJECTS = projects;
  let pickTextures: WebGLTexture[] = [];
  const gl =`);
// The host supplies the unchanged panel's measured aspect ratio. Motion uses
// the original vertical size and all original curve/timing parameters.
inject('  let planePx = 1;', '  let planePx = 1;\n  let planeWide = 1;');
inject('    planePx = vh * SLIDER.planeHeightRatio;', '    planePx = vh * SLIDER.planeHeightRatio;\n    planeWide = planeWidth?.() || planePx;');
source = source.replaceAll('clipW(planePx)', 'clipW(planeWide)');
source = source.replaceAll('vw * 0.5 - planePx * 0.5', 'vw * 0.5 - planeWide * 0.5');
source = source.replaceAll('mesh.offsetPos.x = planePx *', 'mesh.offsetPos.x = planeWide *');
// Render at device resolution. All projection and motion remain in CSS pixels.
inject('    canvas.width = vw * SLIDER.pixelRatio;',`    const resolution = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(vw * SLIDER.pixelRatio * resolution);`);
inject('    canvas.height = vh * SLIDER.pixelRatio;','    canvas.height = Math.round(vh * SLIDER.pixelRatio * resolution);');
inject('    gl.viewport(0, 0, vw, vh);','    gl.viewport(0, 0, canvas.width, canvas.height);');
inject('      const y = wrap(origin - outputY + step * i, loop) - step;',`      const y = (nativePage ? origin - outputY + step * i : wrap(origin - outputY + step * i, loop)) - step;`);
inject('        placeMesh(x, y, mesh);',`        if (nativePage) mesh.grayscale = clamp((Math.abs(progress) - SLIDER.focusWindow) / (1 - SLIDER.focusWindow), 0, 1);
        placeMesh(x, y, mesh);`);
inject('    locked = true;\n    renderingLocked = true;\n    entryFrom =', '    if (nativePage) outputY = virtualY = nativePage();\n    locked = true;\n    renderingLocked = true;\n    entryFrom =');
inject('    const hz = (dt * SLIDER.deltaBaseHz) / 1000;\n    const damp =',`    if (nativePage) virtualY = nativePage();
    const hz = (dt * SLIDER.deltaBaseHz) / 1000;
    const damp =`);
inject('    if (snapAt && now >= snapAt', '    if (!nativePage && snapAt && now >= snapAt');
inject('    schedule();\n  };\n\n  const startEntry',`    if (inView && !document.hidden) schedule();
  };

  const startEntry`);
inject('  Promise.all(projects.map((p) => loadTexture(gl, p.image)))',`  Promise.all([
    Promise.all(projects.map((p) => loadTexture(gl, p.image))),
    Promise.all((pickImages || []).map((src) => loadTexture(gl, src))),
  ])`);
inject('    .then((textures) => {',`    .then(([textures, picking]) => {
      pickTextures = picking;`);
inject('        textures.forEach((t) => gl.deleteTexture(t));',`        textures.forEach((t) => gl.deleteTexture(t));
        picking.forEach((t) => gl.deleteTexture(t));`);
inject('      ready = true;\n      layout();', `      ready = true;\n      if (skipEntry) {\n        entry = 1; locked = false; renderingLocked = false;\n        outputY = virtualY = nativePage?.() || 0;\n        items.forEach(item => item.sides.forEach(mesh => { mesh.hide = 0; }));\n      }\n      layout();`);
inject('      console.warn(err);','      onError?.(err);');
inject('    inView = entry?.isIntersecting ?? true;',`    inView = entry?.isIntersecting ?? true;
    if (inView) { last = performance.now(); schedule(); }`);
inject('  io.observe(canvas);',`  io.observe(canvas);
  const wake = () => { if (!document.hidden && inView) { last = performance.now(); schedule(); } };
  document.addEventListener('visibilitychange', wake);`);
// Picking uses the very same vertex/fragment shaders and deformed meshes.
// Link IDs are stored in texture alpha, which the original fragment shader
// preserves. Blending is disabled only for this immediate offscreen readback.
inject('  return {\n    addDelta:',`  return {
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
      return pixel[3];
    },
    addDelta:`);
inject('      io.disconnect();',`      io.disconnect();
      document.removeEventListener('visibilitychange', wake);
      pickTextures.forEach(texture => gl.deleteTexture(texture));`);
source += '\nexport { SLIDER } from "./data";\n';
await build({stdin:{contents:source,resolveDir:dir,sourcefile:'engine-native.ts',loader:'ts'},bundle:true,format:'esm',target:'es2020',outfile:'public/js/workflow-case-engine.js',legalComments:'inline'});
console.log('Built original Case Transitions with native page / texture picking bridge.');
