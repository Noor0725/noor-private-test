import type { CaseLayout, Project } from "./data";
import { CASE, casePageLayout, caseTeaserRect, nxtProgress, OPEN, PROJECT_COUNT, PROJECTS, SLIDER } from "./data";
import { fragmentShader, galleryFragmentShader, galleryVertexShader, vertexShader } from "./shaders";

export type ItemFrame = {
  progress: number;
  x: number;
  y: number;
  hidden: boolean;
  opened: boolean;
};

export type OpenPhase = "idle" | "opening" | "open" | "closing";

export type CloseKind = "header" | "content";

export type OpenMeta = {
  closeKind?: CloseKind;
};

export type CaseFrame = {
  y: number;
  max: number;
  nxt: number;
  nextIndex: number;
  gallery: { x: number; y: number; width: number; height: number }[];
  nxtY: number;
  nxtH: number;
  nextHeroY: number;
  nextHeroH: number;
};

export type SliderHandle = {
  addDelta: (x: number, y: number) => void;
  setMouse: (x: number, y: number) => void;
  playEntry: () => void;
  goBy: (dir: number) => void;
  openItem: (index: number) => void;
  closeItem: () => void;
  resize: (width: number, height: number) => void;
  destroy: () => void;
};

type Mesh = {
  backFace: boolean;
  hide: number;
  progress: number;
  transition: number;
  curviness: number;
  ripple: number;
  fadeOut: number;
  fadeOutDir: number;
  scaleProgress: number;
  grayscale: number;
  offsetScale: { x: number; y: number };
  offsetPos: { x: number; y: number };
  model: Float32Array;
  imageSizePx: { width: number; height: number };
};

type Options = {
  projects: Project[];
  onFrame: (items: ItemFrame[], dial: number) => void;
  onReady: () => void;
  onOpenChange?: (phase: OpenPhase, index: number, meta?: OpenMeta) => void;
  onCaseFrame?: (frame: CaseFrame | null) => void;
};

type GalleryDraw = {
  texture: WebGLTexture;
  imageSize: { width: number; height: number };
  rect: { x: number; y: number; width: number; height: number };
  curl: { x: number; y: number };
  curlTarget: { x: number; y: number };
  fadeOut: number;
  fadeOutDir: number;
  model: Float32Array;
  video?: HTMLVideoElement;
};

type Track = {
  t0: number;
  dur: number;
  ease: (t: number) => number;
  apply: (k: number) => void;
};

function wrap(n: number, m: number) {
  if (m === 0) return 0;
  return ((n % m) + m) % m;
}

function lerp(a: number, b: number, t: number) {
  return a * (1 - t) + b * t;
}

function mapRange(i: number, e: number, t: number, r: number, o: number) {
  return r + ((o - r) / (t - e)) * (i - e);
}

function easeInOutExpo(i: number) {
  if (i === 0) return 0;
  if (i === 1) return 1;
  return i < 0.5 ? Math.pow(2, 20 * i - 10) / 2 : (2 - Math.pow(2, -20 * i + 10)) / 2;
}

function easeOutSine(i: number) {
  return Math.sin((Math.PI / 2) * i);
}

function easeOutQuart(i: number) {
  return 1 - Math.pow(1 - i, 4);
}

function easeOutExpo(i: number) {
  return i === 1 ? 1 : 1 - Math.pow(2, -10 * i);
}

function clamp(i: number, a: number, b: number) {
  return Math.min(Math.max(i, a), b);
}

function nextStart(prevT0: number, prevDur: number, offset: number) {
  return prevT0 + prevDur + prevDur * offset;
}

function identity() {
  return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}

function perspective(fovDeg: number, aspect: number, near: number, far: number, posZ: number) {
  const out = identity();
  const fov = (fovDeg * Math.PI) / 180;
  const s = 1 / Math.tan(fov / 2);
  out[0] = s / aspect;
  out[5] = s;
  out[11] = -1;
  out[1] = out[2] = out[3] = out[4] = out[6] = 0;
  out[7] = out[8] = out[9] = out[15] = 0;
  const n = 1 / (near - far);
  out[10] = (far + near) * n;
  out[14] = 2 * far * near * n;

  out[12] += out[8] * posZ;
  out[13] += out[9] * posZ;
  out[14] += out[10] * posZ;
  out[15] += out[11] * posZ;
  return out;
}

function viewSize(fovDeg: number, aspect: number, posZ: number) {
  const t = 2 * Math.tan((fovDeg * Math.PI) / 180 / 2) * Math.abs(posZ);
  return { width: t * aspect, height: t };
}

function buildGrid(amount: number, sizeW: number, sizeH: number, posX: number, posY: number) {
  const sX = sizeW / amount;
  const sY = sizeH / amount;
  const vertices = new Float32Array(12 * amount * amount);
  let index = 0;
  for (let iY = 0; iY < amount; iY++) {
    const y = posY + sY * iY;
    for (let iX = 0; iX < amount; iX++) {
      const x = posX + sX * iX;
      vertices.set([x, y + sY, x, y, x + sX, y + sY, x + sX, y, x + sX, y + sY, x, y], index);
      index += 12;
    }
  }
  return vertices;
}

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("shader");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(String(log));
  }
  return shader;
}

function createProgram(gl: WebGLRenderingContext, vs: string, fs: string) {
  const program = gl.createProgram();
  if (!program) throw new Error("program");
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(String(gl.getProgramInfoLog(program)));
  }
  return program;
}

function loc(gl: WebGLRenderingContext, program: WebGLProgram, name: string) {
  return gl.getUniformLocation(program, name);
}

function loadTexture(gl: WebGLRenderingContext, src: string) {
  return new Promise<WebGLTexture>((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => {
      const texture = gl.createTexture();
      if (!texture) {
        reject(new Error("texture"));
        return;
      }
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      gl.bindTexture(gl.TEXTURE_2D, null);
      resolve(texture);
    };
    image.onerror = () => reject(new Error(src));
    image.src = src;
  });
}

function loadVideoTexture(gl: WebGLRenderingContext, src: string) {
  return new Promise<{ texture: WebGLTexture; video: HTMLVideoElement }>((resolve, reject) => {
    const video = document.createElement("video");
    video.crossOrigin = "anonymous";
    video.muted = true;
    video.defaultMuted = true;
    video.loop = true;
    video.playsInline = true;
    video.preload = "auto";
    video.setAttribute("playsinline", "");
    video.setAttribute("webkit-playsinline", "");
    video.setAttribute("muted", "");

    const texture = gl.createTexture();
    if (!texture) {
      reject(new Error("texture"));
      return;
    }

    let settled = false;
    const fail = () => {
      if (settled) return;
      settled = true;
      gl.deleteTexture(texture);
      reject(new Error(src));
    };

    const ready = () => {
      if (settled) return;
      settled = true;
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      try {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
      } catch {
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          1,
          1,
          0,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          new Uint8Array([0, 0, 0, 255]),
        );
      }
      gl.bindTexture(gl.TEXTURE_2D, null);
      resolve({ texture, video });
    };

    video.addEventListener("loadeddata", ready, { once: true });
    video.addEventListener("error", fail, { once: true });
    video.src = src;
    void video.load();
  });
}

function updateVideoTexture(gl: WebGLRenderingContext, texture: WebGLTexture, video: HTMLVideoElement) {
  if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
  gl.bindTexture(gl.TEXTURE_2D, null);
}

function releaseGalleryVideo(draw: GalleryDraw) {
  const video = draw.video;
  if (!video) return;
  video.pause();
  video.removeAttribute("src");
  video.load();
  draw.video = undefined;
}

export function createSlider(
  canvas: HTMLCanvasElement,
  { projects, onFrame, onReady, onOpenChange, onCaseFrame }: Options,
): SliderHandle {
  const gl =
    canvas.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true, depth: true }) ||
    canvas.getContext("webgl", { alpha: true, antialias: true, premultipliedAlpha: true, depth: true });
  if (!gl) throw new Error("WebGL not supported");

  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.enable(gl.DEPTH_TEST);
  gl.disable(gl.CULL_FACE);
  gl.clearColor(0, 0, 0, 0);

  const program = createProgram(gl, vertexShader, fragmentShader);
  const galleryProgram = createProgram(gl, galleryVertexShader, galleryFragmentShader);
  const aVert = gl.getAttribLocation(program, "vertCoord");
  const aTex = gl.getAttribLocation(program, "texCoord");
  const u = {
    model: loc(gl, program, "modelViewMatrix"),
    proj: loc(gl, program, "projectionMatrix"),
    time: loc(gl, program, "time"),
    scaleProgress: loc(gl, program, "scaleProgress"),
    ripple: loc(gl, program, "ripple"),
    fadeOut: loc(gl, program, "fadeOut"),
    fadeOutDir: loc(gl, program, "fadeOutDir"),
    progress: loc(gl, program, "progress"),
    curviness: loc(gl, program, "curviness"),
    transition: loc(gl, program, "transition"),
    planeSize: loc(gl, program, "planeSize"),
    planeCenter: loc(gl, program, "planeCenter"),
    imageSize: loc(gl, program, "imageSize"),
    mousePos: loc(gl, program, "mousePos"),
    screenSize: loc(gl, program, "screenSize"),
    backFace: loc(gl, program, "backFace"),
    scrolling: loc(gl, program, "scrolling"),
    bendMult: loc(gl, program, "bendMult"),
    hide: loc(gl, program, "hide"),
    offsetScale: loc(gl, program, "offsetScale"),
    grayscale: loc(gl, program, "grayscale"),
    image: loc(gl, program, "image"),
  };
  const gAVert = gl.getAttribLocation(galleryProgram, "vertCoord");
  const gATex = gl.getAttribLocation(galleryProgram, "texCoord");
  const gU = {
    model: loc(gl, galleryProgram, "modelViewMatrix"),
    proj: loc(gl, galleryProgram, "projectionMatrix"),
    fadeOut: loc(gl, galleryProgram, "fadeOut"),
    fadeOutDir: loc(gl, galleryProgram, "fadeOutDir"),
    planeSize: loc(gl, galleryProgram, "planeSize"),
    imageCurl: loc(gl, galleryProgram, "imageCurl"),
    imageSize: loc(gl, galleryProgram, "imageSize"),
    image: loc(gl, galleryProgram, "image"),
  };

  const texCoord = buildGrid(SLIDER.segments, 1, 1, 0, 0);
  const texBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, texBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, texCoord, gl.STATIC_DRAW);

  const vertBuffer = gl.createBuffer();
  const vertexCount = (texCoord.length / 2) | 0;
  const galleryTex = buildGrid(CASE.gallerySegments, 1, 1, 0, 0);
  const galleryTexBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, galleryTexBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, galleryTex, gl.STATIC_DRAW);
  const galleryVertBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, galleryVertBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, buildGrid(CASE.gallerySegments, 1, 1, 0, -1), gl.STATIC_DRAW);
  const galleryVertexCount = (galleryTex.length / 2) | 0;

  const items: {
    textures: WebGLTexture[];
    sides: [Mesh, Mesh];
    imageSize: { width: number; height: number };
  }[] = [];

  let vw = 1;
  let vh = 1;
  let planePx = 1;
  let proj = identity();
  let vs = { width: 1, height: 1 };
  let virtualY = 0;
  let outputY = 0;
  let velX = 0;
  let velY = 0;
  let dragging = false;
  let mouseIn = { x: 0, y: 0 };
  let mouseOut = { x: 0, y: 0 };
  let mouseClip = { x: 0, y: 0 };
  let last = performance.now();
  let snapAt = 0;
  let locked = true;
  let entryQueued = false;
  let renderingLocked = true;
  let entry = 0;
  let entryFrom = 0;
  let focused = 0;
  let raf = 0;
  let timer = 0;
  let lastTickAt = 0;
  let disposed = false;
  let ready = false;
  let inView = true;
  let openIndex: number | null = null;
  let openPhase: OpenPhase = "idle";
  let tracks: Track[] = [];
  let centerAnim: { from: number; to: number; t0: number; dur: number } | null = null;
  let pendingOpen = -1;
  let closeAfterOpen = false;
  let animEndsAt = 0;
  let caseActive = false;
  let caseLeaving = false;
  let caseVirtualY = 0;
  let caseOutputY = 0;
  let caseLayoutCache: CaseLayout | null = null;
  let galleryDraws: GalleryDraw[] = [];
  let galleryToken = 0;
  const textureCache = new Map<string, WebGLTexture>();
  let committingNext = false;

  const clipX = (px: number) => mapRange((px / vw) * 2 - 1, -1, 1, -vs.width * 0.5, vs.width * 0.5);
  const clipY = (px: number) =>
    mapRange((px / vh) * -1 * 2 + 1, -1, 1, -vs.height * 0.5, vs.height * 0.5);
  const clipW = (px: number) => (px / vw) * vs.width;
  const clipH = (px: number) => (px / vh) * vs.height;

  const maxScroll = () => PROJECT_COUNT * (planePx + vh * SLIDER.spacingRatio);

  const rebuildGrid = () => {
    const cw = clipW(planePx);
    const ch = clipH(planePx);
    const verts = buildGrid(SLIDER.segments, cw, ch, 0, -ch);
    gl.bindBuffer(gl.ARRAY_BUFFER, vertBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
  };

  const applySize = (width: number, height: number) => {
    vw = Math.max(width, 1);
    vh = Math.max(height, 1);
    canvas.width = vw * SLIDER.pixelRatio;
    canvas.height = vh * SLIDER.pixelRatio;
    canvas.style.width = `${vw}px`;
    canvas.style.height = `${vh}px`;
    gl.viewport(0, 0, vw, vh);
    vs = viewSize(SLIDER.fov, vw / vh, SLIDER.posZ);
    proj = perspective(SLIDER.fov, vw / vh, SLIDER.near, SLIDER.far, SLIDER.posZ);
    planePx = vh * SLIDER.planeHeightRatio;
    rebuildGrid();
  };

  const makeMesh = (backFace: boolean, imageSize: { width: number; height: number }): Mesh => ({
    backFace,
    hide: 1,
    progress: 0,
    transition: 0,
    curviness: 1,
    ripple: 0,
    fadeOut: 0,
    fadeOutDir: 1,
    scaleProgress: 0,
    grayscale: 0,
    offsetScale: { x: 0, y: 0 },
    offsetPos: { x: 0, y: 0 },
    model: identity(),
    imageSizePx: imageSize,
  });

  const placeMesh = (x: number, y: number, mesh: Mesh) => {
    const scaleX = 1 + mesh.offsetScale.x;
    const scaleY = 1 + mesh.offsetScale.y;
    mesh.model = identity();
    mesh.model[0] = scaleX;
    mesh.model[5] = scaleY;
    const px = x + mesh.offsetPos.x;
    const py = y + mesh.offsetPos.y;
    mesh.model[12] = clipX(px);
    mesh.model[13] = clipY(py);
  };

  const layout = (notify = true) => {
    const spacing = vh * SLIDER.spacingRatio;
    const step = planePx + spacing;
    const loop = PROJECT_COUNT * step;
    const x = vw * 0.5 - planePx * 0.5;
    const origin = vh * 0.5 + step * 0.5 + spacing * 0.5;
    const frames: ItemFrame[] = [];
    items.forEach((item, i) => {
      const y = wrap(origin - outputY + step * i, loop) - step;
      const progress = mapRange(y, vh, -step + spacing, -1, 1);
      const isolateOpen = openIndex !== null && openPhase !== "closing";
      const hidden = isolateOpen
        ? i !== openIndex
        : renderingLocked
          ? item.sides[0].hide === 1
          : y < -step || y > vh + step;
      if (!renderingLocked && openIndex === null && Math.abs(progress) < SLIDER.focusWindow) focused = i;
      item.sides.forEach((mesh) => {
        if (caseActive) return;
        mesh.progress = openPhase === "closing" && i === openIndex ? 0 : progress;
        if (isolateOpen) {
          mesh.hide = i === openIndex ? 0 : 1;
        } else if (!renderingLocked) {
          mesh.hide = hidden ? 1 : 0;
        }
        placeMesh(x, y, mesh);
      });
      frames.push({
        progress,
        x,
        y,
        hidden: item.sides[0].hide === 1,
        opened: openIndex === i,
      });
    });
    if (notify) {
      const dial = maxScroll() > 0 ? wrap(outputY, maxScroll()) / maxScroll() : 0;
      onFrame(frames, caseActive && caseLayoutCache ? caseOutputY / Math.max(caseLayoutCache.maxY, 1) : dial);
    }
    return frames;
  };

  const drawMesh = (mesh: Mesh, texture: WebGLTexture, time: number, extra?: { grayscale?: number }) => {
    if (mesh.hide) return;
    gl.enable(gl.CULL_FACE);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, vertBuffer);
    gl.enableVertexAttribArray(aVert);
    gl.vertexAttribPointer(aVert, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, texBuffer);
    gl.enableVertexAttribArray(aTex);
    gl.vertexAttribPointer(aTex, 2, gl.FLOAT, false, 0, 0);

    gl.uniformMatrix4fv(u.model, false, mesh.model);
    gl.uniformMatrix4fv(u.proj, false, proj);
    gl.uniform1f(u.time, time);
    gl.uniform1f(u.scaleProgress, mesh.scaleProgress);
    gl.uniform1f(u.ripple, mesh.ripple);
    gl.uniform1f(u.fadeOut, mesh.fadeOut);
    gl.uniform1i(u.fadeOutDir, mesh.fadeOutDir);
    gl.uniform1f(u.progress, mesh.progress);
    gl.uniform1f(u.curviness, mesh.curviness);
    gl.uniform1f(u.transition, mesh.transition);
    gl.uniform2f(u.planeSize, clipW(planePx), clipH(planePx));
    gl.uniform2f(u.planeCenter, clipX(vw * 0.5), clipY(vh * 0.5));
    gl.uniform2f(u.imageSize, clipW(mesh.imageSizePx.width), clipH(mesh.imageSizePx.height));
    gl.uniform2f(u.mousePos, mouseClip.x, mouseClip.y);
    gl.uniform2f(u.screenSize, vw, vh);
    gl.uniform1i(u.backFace, mesh.backFace ? 1 : 0);
    gl.uniform1i(u.scrolling, 0);
    gl.uniform1f(u.bendMult, 1);
    gl.uniform1i(u.hide, 0);
    gl.uniform2f(u.offsetScale, mesh.offsetScale.x, mesh.offsetScale.y);
    gl.uniform1f(u.grayscale, extra?.grayscale ?? mesh.grayscale ?? 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(u.image, 0);
    gl.drawArrays(gl.TRIANGLES, 0, vertexCount);
    gl.disable(gl.CULL_FACE);
    gl.bindTexture(gl.TEXTURE_2D, null);
  };

  const setOpenPhase = (phase: OpenPhase, index: number, meta?: OpenMeta) => {
    openPhase = phase;
    onOpenChange?.(phase, index, meta);
  };

  const applyItem = (index: number, patch: (mesh: Mesh) => void) => {
    items[index]?.sides.forEach(patch);
  };

  const sliderSlot = (index: number) => {
    const spacing = vh * SLIDER.spacingRatio;
    const step = planePx + spacing;
    const origin = vh * 0.5 + step * 0.5 + spacing * 0.5;
    const loop = PROJECT_COUNT * step;
    return {
      x: vw * 0.5 - planePx * 0.5,
      y: wrap(origin - outputY + step * index, loop) - step,
    };
  };

  const itemScrollY = (index: number) => {
    const slot = sliderSlot(index);
    return outputY + slot.y - vh * 0.5 + planePx * 0.5;
  };

  const zoomTarget = (index: number) => {
    const slot = sliderSlot(index);
    const target = caseTeaserRect(vw, vh);
    return {
      scale: {
        x: target.width / Math.max(planePx, 1) - 1,
        y: target.height / Math.max(planePx, 1) - 1,
      },
      position: {
        x: target.x - slot.x,
        y: target.y - slot.y,
      },
    };
  };

  const resetMesh = (mesh: Mesh) => {
    mesh.hide = 1;
    mesh.ripple = 0;
    mesh.scaleProgress = 0;
    mesh.transition = 0;
    mesh.curviness = 1;
    mesh.fadeOut = 0;
    mesh.fadeOutDir = 1;
    mesh.grayscale = 0;
    mesh.offsetScale.x = 0;
    mesh.offsetScale.y = 0;
    mesh.offsetPos.x = 0;
    mesh.offsetPos.y = 0;
  };

  const runTracks = (now: number) => {
    if (tracks.length === 0) return false;
    let alive = false;
    for (const track of tracks) {
      if (now < track.t0) {
        alive = true;
        continue;
      }
      const u = clamp((now - track.t0) / Math.max(track.dur, 1), 0, 1);
      track.apply(track.ease(u));
      if (u < 1) alive = true;
    }
    if (!alive) tracks = [];
    return alive || tracks.length > 0;
  };

  const startOpenTimeline = (index: number) => {
    const item = items[index];
    if (!item) return;
    const zoom = zoomTarget(index);
    applyItem(index, (mesh) => {
      mesh.hide = 0;
      mesh.ripple = 0;
      mesh.scaleProgress = 0;
      mesh.fadeOut = 0;
    });
    items.forEach((entry, i) => {
      if (i === index) return;
      entry.sides.forEach((mesh) => {
        resetMesh(mesh);
      });
    });
    const t0 = performance.now();
    const rippleT0 = t0;
    const flipT0 = nextStart(rippleT0, OPEN.rippleMs, OPEN.flipOffset);
    const fadeT0 = nextStart(flipT0, OPEN.flipMs, OPEN.fadeOutOffset);
    const bulgeT0 = nextStart(fadeT0, OPEN.fadeOutMs, OPEN.scaleProgressOffset);
    const zoomT0 = nextStart(bulgeT0, OPEN.scaleProgressMs, OPEN.zoomOffset);
    animEndsAt = zoomT0 + OPEN.zoomMs;
    const fromScale = { x: item.sides[0].offsetScale.x, y: item.sides[0].offsetScale.y };
    const fromPos = { x: item.sides[0].offsetPos.x, y: item.sides[0].offsetPos.y };
    tracks = [
      {
        t0: rippleT0,
        dur: OPEN.rippleMs,
        ease: easeOutQuart,
        apply: (k) => applyItem(index, (mesh) => {
          mesh.ripple = k;
        }),
      },
      {
        t0: flipT0,
        dur: OPEN.flipMs,
        ease: easeOutSine,
        apply: (k) => applyItem(index, (mesh) => {
          mesh.transition = k;
          mesh.curviness = 1 - k;
        }),
      },
      {
        t0: bulgeT0,
        dur: OPEN.scaleProgressMs,
        ease: easeInOutExpo,
        apply: (k) => applyItem(index, (mesh) => {
          mesh.scaleProgress = k;
        }),
      },
      {
        t0: zoomT0,
        dur: OPEN.zoomMs,
        ease: easeInOutExpo,
        apply: (k) => applyItem(index, (mesh) => {
          mesh.offsetScale.x = lerp(fromScale.x, zoom.scale.x, k);
          mesh.offsetScale.y = lerp(fromScale.y, zoom.scale.y, k);
          mesh.offsetPos.x = lerp(fromPos.x, zoom.position.x, k);
          mesh.offsetPos.y = lerp(fromPos.y, zoom.position.y, k);
        }),
      },
    ];
    setOpenPhase("opening", index);
  };

  const finishOpen = (index: number) => {
    tracks = [];
    const zoom = zoomTarget(index);
    applyItem(index, (mesh) => {
      mesh.ripple = 1;
      mesh.transition = 1;
      mesh.curviness = 0;
      mesh.scaleProgress = 1;
      mesh.offsetScale.x = zoom.scale.x;
      mesh.offsetScale.y = zoom.scale.y;
      mesh.offsetPos.x = zoom.position.x;
      mesh.offsetPos.y = zoom.position.y;
      mesh.hide = 0;
      mesh.fadeOut = 0;
    });
    if (closeAfterOpen) {
      closeAfterOpen = false;
      beginClose();
      return;
    }
    setOpenPhase("open", index);
    startCase(index);
  };

  const pauseCaseLayout = () => {
    caseActive = false;
    caseLeaving = galleryDraws.length > 0;
    committingNext = false;
  };

  const prepareGalleryLeave = () => {
    const mid = caseOutputY + vh * 0.5;
    galleryDraws.forEach((draw) => {
      const center = draw.rect.y + draw.rect.height * 0.5;
      draw.fadeOutDir = center < mid ? 1 : -1;
    });
  };

  const galleryLeaveTrack = (t0: number): Track => {
    const from = galleryDraws.map((draw) => draw.fadeOut);
    return {
      t0,
      dur: CASE.leaveMs,
      ease: easeOutExpo,
      apply: (k) => {
        galleryDraws.forEach((draw, i) => {
          draw.fadeOut = lerp(from[i] ?? 0, 1, k);
        });
      },
    };
  };

  const beginHeaderClose = (index: number) => {
    const hero = caseTeaserRect(vw, vh);
    const screenY = hero.y - caseOutputY;
    const slot = sliderSlot(index);

    const square = hero.width / Math.max(planePx, 1) - 1;
    applyItem(index, (mesh) => {
      mesh.hide = 0;
      mesh.scaleProgress = 0;
      mesh.ripple = 0;
      mesh.fadeOut = 0;
      mesh.fadeOutDir = 1;
      mesh.progress = 0;
      mesh.transition = 1;
      mesh.curviness = 0;
      mesh.offsetScale.x = square;
      mesh.offsetScale.y = square;
      mesh.offsetPos.x = hero.x - slot.x;
      mesh.offsetPos.y = screenY - slot.y;
    });
    items.forEach((entry, i) => {
      if (i === index) return;
      entry.sides.forEach(resetMesh);
    });
    const item = items[index];
    const fromMesh = item?.sides[0];
    if (!fromMesh) return;
    const fromScale = { x: fromMesh.offsetScale.x, y: fromMesh.offsetScale.y };
    const fromPos = { x: fromMesh.offsetPos.x, y: fromMesh.offsetPos.y };
    const t0 = performance.now();
    animEndsAt = t0 + OPEN.closeMs;
    tracks = [
      {
        t0,
        dur: OPEN.closeMs,
        ease: easeOutExpo,
        apply: (k) => applyItem(index, (mesh) => {
          mesh.progress = 0;
          mesh.transition = lerp(1, 0, k);
          mesh.curviness = lerp(0, 1, k);
          mesh.offsetScale.x = lerp(fromScale.x, 0, k);
          mesh.offsetScale.y = lerp(fromScale.y, 0, k);
          mesh.offsetPos.x = lerp(fromPos.x, 0, k);
          mesh.offsetPos.y = lerp(fromPos.y, 0, k);
        }),
      },
    ];
    if (galleryDraws.length) tracks.push(galleryLeaveTrack(t0));
  };

  const beginContentClose = (index: number) => {

    applyItem(index, (mesh) => {
      mesh.hide = 0;
      mesh.scaleProgress = 0;
      mesh.ripple = 0;
      mesh.progress = 0;
      mesh.transition = 0;
      mesh.curviness = 1;
      mesh.offsetScale.x = 0;
      mesh.offsetScale.y = 0;
      mesh.offsetPos.x = 0;
      mesh.offsetPos.y = 0;
      mesh.fadeOut = 1;
      mesh.fadeOutDir = 1;
    });
    items.forEach((entry, i) => {
      if (i === index) return;
      entry.sides.forEach(resetMesh);
    });
    const t0 = performance.now();
    animEndsAt = t0 + OPEN.closeMs;
    tracks = [
      {
        t0,
        dur: OPEN.closeMs,
        ease: easeOutExpo,
        apply: (k) => applyItem(index, (mesh) => {
          mesh.progress = 0;
          mesh.fadeOut = lerp(1, 0, k);
        }),
      },
    ];
    if (galleryDraws.length) tracks.push(galleryLeaveTrack(t0));
  };

  const beginClose = () => {
    if (openIndex === null) return;
    const index = openIndex;
    if (!items[index]) return;
    const headerVisible = !caseActive || caseOutputY < vh;
    locked = true;
    prepareGalleryLeave();
    pauseCaseLayout();
    const targetY = itemScrollY(index);
    virtualY = targetY;
    outputY = targetY;
    if (headerVisible) beginHeaderClose(index);
    else beginContentClose(index);
    setOpenPhase("closing", index, { closeKind: headerVisible ? "header" : "content" });
  };

  const finishClose = () => {
    tracks = [];
    items.forEach((item) => {
      item.sides.forEach((mesh) => {
        resetMesh(mesh);
        mesh.hide = 0;
      });
    });
    stopCase();
    const index = openIndex ?? focused;
    openIndex = null;
    locked = false;
    setOpenPhase("idle", index);
  };

  const startOpen = (index: number) => {
    if (!ready || openPhase !== "idle" || locked) return;
    if (entry > 0 && entry < 1) return;
    const item = items[index];
    if (!item) return;
    locked = true;
    snapAt = 0;
    velX = 0;
    velY = 0;
    openIndex = index;
    focused = index;
    const targetY = itemScrollY(index);
    const dist = Math.abs(virtualY - targetY);
    const dur =
      OPEN.centerMaxMs *
      clamp(mapRange(dist, 0, OPEN.centerDistPx, 0, 1), OPEN.centerMinFactor, 1);
    if (dist < 1.5) {
      virtualY = targetY;
      outputY = targetY;
      startOpenTimeline(index);
      return;
    }
    centerAnim = { from: virtualY, to: targetY, t0: performance.now(), dur };
    pendingOpen = index;
    setOpenPhase("opening", index);
  };

  const ensureTexture = (src: string) => {
    const hit = textureCache.get(src);
    if (hit) return Promise.resolve(hit);
    return loadTexture(gl, src).then((texture) => {
      textureCache.set(src, texture);
      return texture;
    });
  };

  const releaseGalleryDraws = () => {
    galleryDraws.forEach((draw) => {
      releaseGalleryVideo(draw);
      if (!textureCacheHas(draw.texture)) gl.deleteTexture(draw.texture);
    });
    galleryDraws = [];
  };

  const textureCacheHas = (texture: WebGLTexture) => {
    for (const value of textureCache.values()) {
      if (value === texture) return true;
    }
    return false;
  };

  const stopCase = () => {
    caseActive = false;
    caseLeaving = false;
    caseVirtualY = 0;
    caseOutputY = 0;
    caseLayoutCache = null;
    releaseGalleryDraws();
    galleryToken += 1;
    committingNext = false;
    onCaseFrame?.(null);
  };

  const startCase = (index: number) => {
    caseActive = true;
    caseVirtualY = 0;
    caseOutputY = 0;
    committingNext = false;
    snapAt = 0;
    velX = 0;
    velY = 0;
    releaseGalleryDraws();
    caseLayoutCache = casePageLayout(vw, vh, PROJECTS[index]?.gallery ?? []);
    const token = ++galleryToken;
    const gallery = PROJECTS[index]?.gallery ?? [];
    Promise.all(
      gallery.map((image) =>
        image.kind === "video"
          ? loadVideoTexture(gl, image.src).then(({ texture, video }) => ({ texture, video, image }))
          : ensureTexture(image.src).then((texture) => ({
              texture,
              video: undefined as HTMLVideoElement | undefined,
              image,
            })),
      ),
    )
      .then((results) => {
        if (disposed || token !== galleryToken || openIndex !== index) {
          results.forEach(({ texture, video }) => {
            if (video) {
              video.pause();
              video.removeAttribute("src");
              video.load();
              gl.deleteTexture(texture);
            }
          });
          return;
        }
        galleryDraws = results.map(({ texture, video, image }, i) => {
          const size =
            video && video.videoWidth > 0 && video.videoHeight > 0
              ? { width: video.videoWidth, height: video.videoHeight }
              : image.imageSize;
          if (video) void video.play().catch(() => {});
          return {
            texture,
            video,
            imageSize: size,
            rect: caseLayoutCache?.gallery[i] ?? { x: 0, y: 0, width: 1, height: 1 },
            curl: { x: 0, y: 0 },
            curlTarget: { x: 0, y: 0 },
            fadeOut: 0,
            fadeOutDir: 1,
            model: identity(),
          };
        });
      })
      .catch((err) => {
        console.warn(err);
      });
  };

  const placeRect = (rect: { x: number; y: number; width: number; height: number }, mesh: Mesh) => {
    mesh.offsetScale.x = rect.width / Math.max(planePx, 1) - 1;
    mesh.offsetScale.y = rect.height / Math.max(planePx, 1) - 1;
    mesh.offsetPos.x = 0;
    mesh.offsetPos.y = 0;
    placeMesh(rect.x, rect.y, mesh);
  };

  const placeGallery = (draw: GalleryDraw, x: number, y: number) => {
    draw.model = identity();
    draw.model[12] = clipX(x);
    draw.model[13] = clipY(y);
  };

  const drawGallery = (draw: GalleryDraw) => {
    const screenY = draw.rect.y - caseOutputY;
    if (screenY > vh + draw.rect.height || screenY + draw.rect.height < -draw.rect.height) return;
    if (draw.video) updateVideoTexture(gl, draw.texture, draw.video);
    gl.disable(gl.CULL_FACE);
    gl.useProgram(galleryProgram);
    gl.bindBuffer(gl.ARRAY_BUFFER, galleryVertBuffer);
    gl.enableVertexAttribArray(gAVert);
    gl.vertexAttribPointer(gAVert, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, galleryTexBuffer);
    gl.enableVertexAttribArray(gATex);
    gl.vertexAttribPointer(gATex, 2, gl.FLOAT, false, 0, 0);
    gl.uniformMatrix4fv(gU.model, false, draw.model);
    gl.uniformMatrix4fv(gU.proj, false, proj);
    gl.uniform1f(gU.fadeOut, draw.fadeOut);
    gl.uniform1i(gU.fadeOutDir, draw.fadeOutDir);
    gl.uniform2f(gU.planeSize, clipW(draw.rect.width), clipH(draw.rect.height));
    gl.uniform2f(gU.imageCurl, draw.curl.x, draw.curl.y);
    gl.uniform2f(gU.imageSize, clipW(draw.imageSize.width), clipH(draw.imageSize.height));
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, draw.texture);
    gl.uniform1i(gU.image, 0);
    gl.drawArrays(gl.TRIANGLES, 0, galleryVertexCount);
    gl.bindTexture(gl.TEXTURE_2D, null);
  };

  const layoutCase = (dt: number) => {
    if (!caseActive || openIndex === null) return;
    const project = PROJECTS[openIndex];
    const page = casePageLayout(vw, vh, project?.gallery ?? []);
    caseLayoutCache = page;
    const maxY = Math.max(page.maxY, 1);
    caseVirtualY = clamp(caseVirtualY, 0, maxY);
    const hz = (dt * SLIDER.deltaBaseHz) / 1000;
    caseOutputY = lerp(caseOutputY, caseVirtualY, Math.min(CASE.lerpDamping * hz, 1));
    if (Math.abs(caseVirtualY - caseOutputY) < SLIDER.lerpPrecision) caseOutputY = caseVirtualY;
    const y = caseOutputY;
    const nxt = nxtProgress(y, page.nextY, vh);
    const nextIndex = wrap(openIndex + 1, PROJECT_COUNT);
    const curlK = CASE.curlDamping * Math.min(dt * CASE.curlDt, 1);

    applyItem(openIndex, (mesh) => {
      mesh.hide = y > vh * 1.2 ? 1 : 0;
      mesh.ripple = 1;
      mesh.transition = 1;
      mesh.curviness = 0;
      mesh.scaleProgress = 1;
      mesh.fadeOut = 0;
      mesh.progress = 0;
      placeRect({ ...page.hero, y: page.hero.y - y }, mesh);
    });

    galleryDraws.forEach((draw, i) => {
      const rect = page.gallery[i];
      if (!rect) return;
      draw.rect = rect;
      const screenY = rect.y - y;
      draw.curlTarget.x = clamp((y - rect.y + vh * CASE.curlTopVh) / Math.max(rect.height * CASE.curlTopH, 1), 0, 1);
      draw.curlTarget.y = clamp((y - rect.y - rect.height * CASE.curlBotOffsetH) / Math.max(rect.height * CASE.curlBotH, 1), 0, 1);
      draw.curl.x = lerp(draw.curl.x, draw.curlTarget.x, curlK);
      draw.curl.y = lerp(draw.curl.y, draw.curlTarget.y, curlK);
      const leaving = screenY + rect.height * 0.5 < vh * 0.5;
      draw.fadeOutDir = leaving ? 1 : -1;
      placeGallery(draw, rect.x, screenY);
    });

    const sectionY = page.nextY - y;
    const sectionVisible = sectionY < vh && sectionY + page.nxtH > 0;
    const from = page.nextSquare;
    const growX = page.nextWrapper.width / Math.max(from.width, 1) - 1;
    const growY = vh / Math.max(from.height, 1) - 1;
    const nextRect = {
      x: from.x - from.width * growX * nxt * 0.5,
      y: sectionY,
      width: from.width * (1 + growX * nxt),
      height: from.height * (1 + growY * nxt),
    };
    if (sectionVisible) {
      const gray = clamp(mapRange(y + vh, page.nextY, page.nextY + page.nxtH * 0.5, 1, 0), 0, 1);
      applyItem(nextIndex, (mesh) => {
        mesh.hide = 0;
        mesh.ripple = 0;
        mesh.fadeOut = 0;
        mesh.progress = 0;
        mesh.curviness = 0;
        mesh.transition = nxt;
        mesh.scaleProgress = 0;
        mesh.grayscale = gray;
        placeRect(nextRect, mesh);
      });
    } else {
      applyItem(nextIndex, (mesh) => {
        if (nextIndex !== openIndex) mesh.hide = 1;
      });
    }

    items.forEach((_, i) => {
      if (i === openIndex || i === nextIndex) return;
      applyItem(i, (mesh) => {
        mesh.hide = 1;
      });
    });

    onCaseFrame?.({
      y,
      max: maxY,
      nxt,
      nextIndex,
      gallery: page.gallery.map((rect) => ({ ...rect, y: rect.y - y })),
      nxtY: page.nxtCopyY - y,
      nxtH: page.nxtCopyH,
      nextHeroY: sectionY,
      nextHeroH: page.nxtH,
    });

    if (nxt >= 1 && !committingNext) {
      committingNext = true;
      commitNextCase(nextIndex);
    }
  };

  const commitNextCase = (nextIndex: number) => {
    const from = openIndex;
    if (from !== null && from !== nextIndex) applyItem(from, resetMesh);
    const step = planePx + vh * SLIDER.spacingRatio;
    virtualY += step;
    outputY = virtualY;
    openIndex = nextIndex;
    focused = nextIndex;
    settleOpenItem(nextIndex);
    setOpenPhase("open", nextIndex);
    startCase(nextIndex);
    if (closeAfterOpen) {
      closeAfterOpen = false;
      beginClose();
    }
  };

  const settleOpenItem = (index: number) => {
    const zoom = zoomTarget(index);
    applyItem(index, (mesh) => {
      mesh.hide = 0;
      mesh.ripple = 1;
      mesh.transition = 1;
      mesh.curviness = 0;
      mesh.scaleProgress = 1;
      mesh.fadeOut = 0;
      mesh.offsetScale.x = zoom.scale.x;
      mesh.offsetScale.y = zoom.scale.y;
      mesh.offsetPos.x = zoom.position.x;
      mesh.offsetPos.y = zoom.position.y;
    });
  };

  const scrubCase = (deltaY: number) => {
    if (!caseActive || openIndex === null || openPhase !== "open") return;
    const maxY = Math.max(caseLayoutCache?.maxY ?? 1, 1);
    caseVirtualY = clamp(caseVirtualY - deltaY, 0, maxY);
  };

  const schedule = () => {
    cancelAnimationFrame(raf);
    window.clearTimeout(timer);
    raf = requestAnimationFrame(tick);
    timer = window.setTimeout(() => tick(performance.now()), 24);
  };

  const tick = (now: number) => {
    if (disposed) return;
    if (now - lastTickAt < 8) {
      schedule();
      return;
    }
    lastTickAt = now;
    const dt = Math.min(now - last, 48);
    last = now;
    const hz = (dt * SLIDER.deltaBaseHz) / 1000;
    const damp = SLIDER.lerpDamping * hz;

    if (!dragging && (velX || velY) && openPhase === "idle") {
      velX = lerp(velX, 0, SLIDER.touchVelocityDamping);
      velY = lerp(velY, 0, SLIDER.touchVelocityDamping);
      if (Math.abs(velX) < 0.02) velX = 0;
      if (Math.abs(velY) < 0.02) velY = 0;
      if (!locked) {
        virtualY -= velY;
      }
    }

    if (entry > 0 && entry < 1) {
      entry = Math.min(1, entry + dt / SLIDER.entryMs);
      const k = easeInOutExpo(entry);
      const item = items[0];
      if (item) {
        const r = entryFrom * (1 - k);
        item.sides.forEach((mesh) => {
          mesh.transition = k;
          mesh.curviness = k;
          mesh.offsetScale.x = -r;
          mesh.offsetScale.y = -r;
          mesh.offsetPos.x = planePx * r * 0.5;
          mesh.offsetPos.y = planePx * r * 0.5;
        });
      }
      if (entry >= 1) {
        items.forEach((item) => {
          item.sides.forEach((mesh) => {
            mesh.transition = 0;
            mesh.curviness = 1;
            mesh.offsetScale.x = 0;
            mesh.offsetScale.y = 0;
            mesh.offsetPos.x = 0;
            mesh.offsetPos.y = 0;
            mesh.hide = 0;
          });
        });
        locked = false;
        renderingLocked = false;
      }
    }

    if (centerAnim) {
      const u = clamp((now - centerAnim.t0) / Math.max(centerAnim.dur, 1), 0, 1);
      virtualY = lerp(centerAnim.from, centerAnim.to, easeOutSine(u));
      outputY = virtualY;
      if (u >= 1) {
        virtualY = centerAnim.to;
        outputY = centerAnim.to;
        centerAnim = null;
        if (pendingOpen >= 0) {
          const index = pendingOpen;
          pendingOpen = -1;
          startOpenTimeline(index);
        }
      }
    } else if (openPhase === "idle") {
      outputY = lerp(outputY, virtualY, Math.min(damp, 1));
      if (Math.abs(virtualY - outputY) < SLIDER.lerpPrecision) outputY = virtualY;
    }

    if (caseActive && openPhase === "open") layoutCase(dt);

    const opening = runTracks(now);
    if (now >= animEndsAt && !opening && !centerAnim && pendingOpen < 0) {
      if (openPhase === "opening" && openIndex !== null) finishOpen(openIndex);
      else if (openPhase === "closing") finishClose();
    }

    mouseOut.x = lerp(mouseOut.x, mouseIn.x, SLIDER.mouseDamping);
    mouseOut.y = lerp(mouseOut.y, mouseIn.y, SLIDER.mouseDamping);
    mouseClip.x = clipX(mouseOut.x);
    mouseClip.y = clipY(mouseOut.y);

    const frames = layout();
    if (snapAt && now >= snapAt && !locked && !dragging && openPhase === "idle") {
      snapAt = 0;
      const current = frames[focused];
      if (current) {
        virtualY = outputY + current.y - vh * 0.5 + planePx * 0.5;
      }
    }
    if (inView) {
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const drawCase = caseActive || (caseLeaving && openPhase === "closing");
      if (drawCase) gl.disable(gl.DEPTH_TEST);
      const time = now / 1000;
      const nextIndex = openIndex !== null ? wrap(openIndex + 1, PROJECT_COUNT) : -1;
      const drawList = items.flatMap((item, i) =>
        item.sides.map((mesh) => ({ mesh, texture: item.textures[0], z: mesh.model[14], i })),
      );
      drawList.sort((a, b) => b.z - a.z);
      if (openPhase === "closing" && galleryDraws.length) {
        galleryDraws.forEach((draw) => drawGallery(draw));
      }
      drawList.forEach(({ mesh, texture, i }) => {
        if (caseActive && i === nextIndex) return;
        drawMesh(mesh, texture, time);
      });
      if (caseActive) galleryDraws.forEach((draw) => drawGallery(draw));
      if (caseActive) {
        drawList.forEach(({ mesh, texture, i }) => {
          if (i === nextIndex) drawMesh(mesh, texture, time);
        });
      }
      if (drawCase) gl.enable(gl.DEPTH_TEST);
    }
    schedule();
  };

  const startEntry = () => {
    if (!ready || items.length === 0 || entry > 0) return;
    locked = true;
    renderingLocked = true;
    entryFrom = 1 - SLIDER.entryStartPx / Math.max(planePx, 1);
    items.forEach((item, i) => {
      item.sides.forEach((mesh) => {
        mesh.hide = i === 0 ? 0 : 1;
        mesh.curviness = 0;
        mesh.transition = 0;
        if (i === 0) {
          mesh.offsetScale.x = -entryFrom;
          mesh.offsetScale.y = -entryFrom;
          mesh.offsetPos.x = planePx * entryFrom * 0.5;
          mesh.offsetPos.y = planePx * entryFrom * 0.5;
        }
      });
    });
    entry = 0.001;
  };

  applySize(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight);
  last = performance.now();
  schedule();

  Promise.all(projects.map((p) => loadTexture(gl, p.image)))
    .then((textures) => {
      if (disposed) {
        textures.forEach((t) => gl.deleteTexture(t));
        return;
      }
      projects.forEach((project, i) => {
        textureCache.set(project.image, textures[i]);
        items.push({
          textures: [textures[i]],
          imageSize: project.imageSize,
          sides: [makeMesh(false, project.imageSize), makeMesh(true, project.imageSize)],
        });
      });
      ready = true;
      layout();
      if (entryQueued) startEntry();
      onReady();
    })
    .catch((err) => {
      console.warn(err);
    });

  const io = new IntersectionObserver(([entry]) => {
    inView = entry?.isIntersecting ?? true;
  });
  io.observe(canvas);

  return {
    addDelta: (x, y) => {
      if (openPhase === "open") {
        scrubCase(y);
        return;
      }
      if (locked || openPhase !== "idle") return;
      virtualY -= y;
      snapAt = performance.now() + SLIDER.snapMs;
    },
    setMouse: (x, y) => {
      mouseIn.x = x;
      mouseIn.y = y;
    },
    playEntry: () => {
      if (!ready || items.length === 0) {
        entryQueued = true;
        return;
      }
      startEntry();
    },
    goBy: (dir) => {
      if (openPhase === "open") {
        scrubCase(dir > 0 ? -vh * 0.45 : vh * 0.45);
        return;
      }
      if (locked || openPhase !== "idle") return;
      const next = wrap(focused + dir, PROJECT_COUNT);
      const spacing = vh * SLIDER.spacingRatio;
      const step = planePx + spacing;
      virtualY += dir * step;
      focused = next;
      snapAt = 0;
    },
    openItem: (index) => {
      startOpen(index);
    },
    closeItem: () => {
      if (openPhase === "opening") closeAfterOpen = true;
      else if (openPhase === "open") beginClose();
    },
    resize: (width, height) => {
      applySize(width, height);
      if (openIndex !== null && openPhase === "open" && caseActive) {
        caseLayoutCache = casePageLayout(vw, vh, PROJECTS[openIndex]?.gallery ?? []);
      } else if (openIndex !== null && (openPhase === "open" || openPhase === "opening")) {
        const zoom = zoomTarget(openIndex);
        applyItem(openIndex, (mesh) => {
          if (openPhase === "open") {
            mesh.offsetScale.x = zoom.scale.x;
            mesh.offsetScale.y = zoom.scale.y;
            mesh.offsetPos.x = zoom.position.x;
            mesh.offsetPos.y = zoom.position.y;
          }
        });
      }
      layout();
    },
    destroy: () => {
      disposed = true;
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      io.disconnect();
      releaseGalleryDraws();
      items.forEach((item) => item.textures.forEach((t) => gl.deleteTexture(t)));
      textureCache.forEach((t, src) => {
        if (items.some((item) => item.textures.includes(t))) return;
        gl.deleteTexture(t);
      });
      textureCache.clear();
      gl.deleteBuffer(vertBuffer);
      gl.deleteBuffer(texBuffer);
      gl.deleteBuffer(galleryVertBuffer);
      gl.deleteBuffer(galleryTexBuffer);
      gl.deleteProgram(program);
      gl.deleteProgram(galleryProgram);
    },
  };
}
