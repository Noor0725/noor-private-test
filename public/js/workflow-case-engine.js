// vendor/case-transitions/data.ts
var PROJECTS = [];
var PROJECT_COUNT = PROJECTS.length;
var SLIDER = {
  fov: 35,
  posZ: -3,
  near: 0.1,
  far: 100,
  pixelRatio: 1,
  segments: 30,
  planeHeightRatio: 0.539772,
  spacingRatio: 0.15,
  lerpDamping: 0.1,
  lerpPrecision: 9e-3,
  deltaBaseHz: 60,
  wheelMacMultiplier: 0.4,
  wheelFirefoxMultiplier: 25,
  touchVelocityDamping: 0.08,
  touchVelocityMultiplier: 20,
  mouseDamping: 0.2,
  snapMs: 600,
  entryMs: 1800,
  entryStartPx: 129,
  focusWindow: 0.3,
  clickSlop: 8
};
var OPEN = {
  centerMaxMs: 300,
  centerMinFactor: 0.01,
  centerDistPx: 200,
  rippleMs: 800,
  flipMs: 800,
  flipOffset: -0.6,
  fadeOutMs: 1e3,
  fadeOutOffset: -1,
  scaleProgressMs: 900,
  scaleProgressOffset: -0.7,
  zoomMs: 1e3,
  zoomOffset: -1,
  closeMs: 1500,
  desktopCols: 8,
  desktopColStart: 3,
  desktopColSpan: 4,
  mobileHeightRatio: 0.6,
  maxContainer: 2160,
  gap: 20,
  textFlipMs: 1e3,
  textFlipDelayMs: 650,
  textFlipTitleDelayMs: 100,
  textFlipCloseMs: 1500,
  textSlideMs: 1200,
  textSlideMetaDelayMs: 400,
  pageScrollRangeRatio: 0.5,
  pageCurlStart: 0.5
};
var CASE = {
  lerpDamping: 0.08,
  mouseMultiplier: 1.8,
  curlDamping: 0.03,
  curlDt: 0.06,
  curlTopVh: 0.8,
  curlTopH: 0.5,
  curlBotOffsetH: 0.3,
  curlBotH: 0.5,
  nxtFrom: 0.5,
  nextTitleShift: 0.3,
  nextSquareRatio: 0.5,
  nxtHeightRatio: 1.01,
  nxtCopyH: 100,
  galleryColStart: 2,
  galleryColSpan: 6,
  gallerySegments: 50,
  leaveMs: 1300
};
function spaceXl2(vw) {
  if (vw >= 1680) return 200;
  if (vw >= 320) return 29.5294 + 0.101471 * vw;
  return 62;
}
function gridMetrics(vw) {
  const desktop = vw >= 1024;
  const pad = vw >= 1680 ? 30 : vw >= 320 ? 17.64706 + 73529e-7 * vw : 20;
  const { gap, maxContainer } = OPEN;
  const cols = desktop ? OPEN.desktopCols : 4;
  const maxW = Math.min(vw, maxContainer);
  const originX = (vw - maxW) * 0.5;
  const inner = Math.max(maxW - pad * 2, 0);
  const colW = (inner - gap * (cols - 1)) / cols;
  return { desktop, pad, gap, cols, originX, colW };
}
function colRect(metrics, start, span, y, height) {
  const { originX, pad, colW, gap } = metrics;
  return {
    x: originX + pad + start * (colW + gap),
    y,
    width: span * colW + (span - 1) * gap,
    height
  };
}
function caseTeaserRect(vw, vh) {
  const desktop = vw >= 1024;
  const pad = vw >= 1680 ? 30 : vw >= 320 ? 17.64706 + 73529e-7 * vw : 20;
  const { gap, maxContainer } = OPEN;
  const cols = desktop ? OPEN.desktopCols : 4;
  const maxW = Math.min(vw, maxContainer);
  const originX = (vw - maxW) * 0.5;
  const inner = Math.max(maxW - pad * 2, 0);
  const colW = (inner - gap * (cols - 1)) / cols;
  if (desktop) {
    const start = OPEN.desktopColStart - 1;
    const span = OPEN.desktopColSpan;
    return {
      x: originX + pad + start * (colW + gap),
      y: 0,
      width: span * colW + (span - 1) * gap,
      height: vh
    };
  }
  return { x: 0, y: 0, width: vw, height: vh * OPEN.mobileHeightRatio };
}
function casePageLayout(vw, vh, gallery) {
  const metrics = gridMetrics(vw);
  const hero = caseTeaserRect(vw, vh);
  const gap = spaceXl2(vw);
  const colStart = metrics.desktop ? CASE.galleryColStart - 1 : 0;
  const colSpan = metrics.desktop ? CASE.galleryColSpan : 4;
  const galleryCol = colRect(metrics, colStart, colSpan, 0, 0);
  const items = [];
  let y = hero.height + gap;
  gallery.forEach((image) => {
    const maxW = Math.min(image.maxW, galleryCol.width);
    const aspect = image.imageSize.height / Math.max(image.imageSize.width, 1);
    const width = maxW;
    const height = width * aspect;
    let x = galleryCol.x;
    if (image.align === "center") x += (galleryCol.width - width) * 0.5;
    else if (image.align === "right") x += galleryCol.width - width;
    items.push({ x, y, width, height });
    y += height + gap;
  });
  const nxtCopyH = CASE.nxtCopyH;
  const nxtCopyY = y;
  y += nxtCopyH + gap;
  const nextY = y;
  const nxtH = vh * CASE.nxtHeightRatio;
  const nextWrapper = {
    ...hero,
    y: nextY,
    height: nxtH
  };
  const square = nextWrapper.width * CASE.nextSquareRatio;
  const nextSquare = {
    x: nextWrapper.x + (nextWrapper.width - square) * 0.5,
    y: nextY,
    width: square,
    height: square
  };
  return {
    hero,
    galleryCol,
    gallery: items,
    nxtCopyY,
    nxtCopyH,
    nextY,
    nxtH,
    nextSquare,
    nextWrapper,
    maxY: nextY
  };
}
function nxtProgress(scrollY, nextY, vh) {
  const from = nextY - vh * CASE.nxtFrom;
  const span = Math.max(nextY - from, 1);
  return clamp01((scrollY - from) / span);
}
function clamp01(i) {
  return Math.min(Math.max(i, 0), 1);
}

// vendor/case-transitions/shaders.ts
var vertexShader = `precision highp float;
#define GLSLIFY 1
attribute vec4 vertCoord;attribute vec2 texCoord;uniform mat4 modelViewMatrix;uniform mat4 projectionMatrix;uniform float time;uniform float scaleProgress;uniform float ripple;uniform float fadeOut;uniform int fadeOutDir;uniform float progress;uniform float curviness;uniform float transition;uniform vec2 planeSize;uniform vec2 planeCenter;uniform vec2 imageSize;uniform vec2 mousePos;uniform vec2 screenSize;uniform int scrolling;uniform float bendMult;varying vec2 vTexCoord;varying float fragDisplacement;varying float occlusion;vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}float snoise(vec3 v){const vec2 C=vec2(1.0/6.0,1.0/3.0);const vec4 D=vec4(0.0,0.5,1.0,2.0);vec3 i=floor(v+dot(v,C.yyy));vec3 x0=v-i+dot(i,C.xxx);vec3 g=step(x0.yzx,x0.xyz);vec3 l=1.0-g;vec3 i1=min(g.xyz,l.zxy);vec3 i2=max(g.xyz,l.zxy);vec3 x1=x0-i1+C.xxx;vec3 x2=x0-i2+C.yyy;vec3 x3=x0-D.yyy;i=mod289(i);vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));float n_=0.142857142857;vec3 ns=n_*D.wyz-D.xzx;vec4 j=p-49.0*floor(p*ns.z*ns.z);vec4 x_=floor(j*ns.z);vec4 y_=floor(j-7.0*x_);vec4 x=x_*ns.x+ns.yyyy;vec4 y=y_*ns.x+ns.yyyy;vec4 h=1.0-abs(x)-abs(y);vec4 b0=vec4(x.xy,y.xy);vec4 b1=vec4(x.zw,y.zw);vec4 s0=floor(b0)*2.0+1.0;vec4 s1=floor(b1)*2.0+1.0;vec4 sh=-step(h,vec4(0.0));vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;vec3 p0=vec3(a0.xy,h.x);vec3 p1=vec3(a0.zw,h.y);vec3 p2=vec3(a1.xy,h.z);vec3 p3=vec3(a1.zw,h.w);vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0);m=m*m;return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));}mat4 rotateMatrix_1(float angle,vec3 axis,vec3 origin){float c=cos(angle);float s=sin(angle);float t=1.0-c;vec3 normalizedAxis=normalize(axis);float x=normalizedAxis.x;float y=normalizedAxis.y;float z=normalizedAxis.z;mat4 translateToOrigin=mat4(1.0,0.0,0.0,-origin.x,0.0,1.0,0.0,-origin.y,0.0,0.0,1.0,-origin.z,0.0,0.0,0.0,1.0);mat4 rotationMatrix=mat4(t*x*x+c,t*x*y-s*z,t*x*z+s*y,0.0,t*x*y+s*z,t*y*y+c,t*y*z-s*x,0.0,t*x*z-s*y,t*y*z+s*x,t*z*z+c,0.0,0.0,0.0,0.0,1.0);mat4 translateBack=mat4(1.0,0.0,0.0,origin.x,0.0,1.0,0.0,origin.y,0.0,0.0,1.0,origin.z,0.0,0.0,0.0,1.0);return translateBack*rotationMatrix*translateToOrigin;}mat4 rotateMatrix_0(float angle,vec3 axis,vec3 origin){float c=cos(angle);float s=sin(angle);float t=1.0-c;vec3 normalizedAxis=normalize(axis);float x=normalizedAxis.x;float y=normalizedAxis.y;float z=normalizedAxis.z;mat4 translateToOrigin=mat4(1.0,0.0,0.0,-origin.x,0.0,1.0,0.0,-origin.y,0.0,0.0,1.0,-origin.z,0.0,0.0,0.0,1.0);mat4 rotationMatrix=mat4(t*x*x+c,t*x*y-s*z,t*x*z+s*y,0.0,t*x*y+s*z,t*y*y+c,t*y*z-s*x,0.0,t*x*z-s*y,t*y*z+s*x,t*z*z+c,0.0,0.0,0.0,0.0,1.0);mat4 translateBack=mat4(1.0,0.0,0.0,origin.x,0.0,1.0,0.0,origin.y,0.0,0.0,1.0,origin.z,0.0,0.0,0.0,1.0);return translateBack*rotationMatrix*translateToOrigin;}
#define M_PI 3.141592653589;
vec3 center_0(vec2 size){return vec3(-size.x*.5,size.y*.5,0.0);}vec4 bentPlane(vec4 coords,vec2 planeSize,float radius,float mixAmount,float rotation){vec4 bentCoords=coords;float angle=-planeSize.y*1.5+bentCoords.y*-M_PI;bentCoords.y=sin(angle)*radius-planeSize.y*.5;bentCoords.z=cos(angle)*radius;vec4 mixedCoords=mix(coords,bentCoords,mixAmount);mixedCoords*=rotateMatrix_0(radians(180.*rotation),vec3(1.0,0.0,0.0),center_0(planeSize));return mixedCoords;}float easeInExpo(float x){return x==0. ? 0. : pow(2.,10.*x-10.);}float parabola(float x){return-4.*pow(x-0.5,2.)+1.;}vec3 center(vec2 size){return vec3(-size.x*.5,size.y*.5,0.0);}vec3 bottomLeft(vec2 size){return vec3(0,size.y,0.0);}void main(){vTexCoord=texCoord;vec4 coords=vertCoord;float relProgress=progress;float absProgress=abs(progress);float curveAmount=curviness;float transitionAmount=transition;float anim=sin(time-1.5)*.5+.5;float fadeDirMod=fadeOutDir>=0 ? 1.0 :-1.0;curveAmount*=(1.0-fadeOut);coords=bentPlane(coords,planeSize,-0.4,fadeOut,-fadeOut*.5);coords.y+=fadeOut*1.5*fadeDirMod;coords.z+=fadeOut*.2;coords.x-=fadeOut*.1;coords*=rotateMatrix_1(radians(-25.*fadeOut*0.5*fadeDirMod),vec3(0.0,1.0,0.0),vec3(0.0));coords=bentPlane(coords,planeSize,-0.4,parabola(transitionAmount),transitionAmount);if(relProgress<0.0){coords=bentPlane(coords,planeSize,-planeSize.y*.3,absProgress*0.7*curveAmount,0.0);coords.x-=absProgress*.4*curveAmount;coords.y+=absProgress*.4*curveAmount;coords*=rotateMatrix_1(radians(-50.*relProgress*curveAmount*1.1),vec3(1.0,0.0,0.0),bottomLeft(planeSize));coords*=rotateMatrix_1(radians(25.*relProgress*curveAmount),vec3(0.0,1.0,0.0),bottomLeft(planeSize));}else if(relProgress>0.0){coords=bentPlane(coords,planeSize,-planeSize.y*.3,absProgress*0.75*curveAmount,0.0);coords.x-=absProgress*.4*curveAmount;coords.y-=absProgress*.25*curveAmount;coords*=rotateMatrix_1(radians(-50.*relProgress*curveAmount*1.2),vec3(1.0,0.0,0.0),vec3(0.0));coords*=rotateMatrix_1(radians(-20.*relProgress*curveAmount*.8),vec3(0.0,1.0,0.0),vec3(0.0));}coords.z=0.2*coords.z/sqrt(coords.z*coords.z+0.04);vec4 position=modelViewMatrix*coords;float dist=length(mousePos.xy-position.xy);float bulgeAmount=0.0;float bulgeRadius=0.9;float falloff=1.0-smoothstep(0.0,bulgeRadius,dist);float displacement=falloff*bulgeAmount*curviness;position.z+=displacement;fragDisplacement=displacement;float cent=length(position.xy-mousePos.xy);float amp=1.0-smoothstep(ripple,ripple*1.5,cent);float freq=7.0;float rip=sin(cent*freq+parabola(ripple))*amp*.25*parabola(ripple);float buld=(1.0-smoothstep(0.0,0.75,length(position.xy)))*1.5*parabola(scaleProgress);position.z-=rip;position.z-=buld;fragDisplacement+=rip*2.-buld*.5;mat4 projection=projectionMatrix;if(scrolling==0){projection[3].y=0.0;}gl_Position=projection*position;}`;
var fragmentShader = `precision highp float;
#define GLSLIFY 1
uniform sampler2D image;uniform float time;uniform float fadeOut;uniform int hide;uniform vec2 planeSize;uniform vec2 offsetScale;uniform vec2 imageSize;uniform float grayscale;uniform float surfaceMix;varying vec2 vTexCoord;varying float fragDisplacement;varying float occlusion;float rand2(vec2 seed){return fract(sin(dot(seed.xy,vec2(12.9898,78.233)))*43758.5453);}vec2 coverTexture(vec2 uv,vec2 imageSize,vec2 planeSize,bool fitHeight){float imgAsp=imageSize.x/imageSize.y;float plnAsp=planeSize.x/planeSize.y;bool match=imgAsp>plnAsp;if(fitHeight){match=imgAsp<plnAsp;}if(match){uv.x=uv.x*plnAsp/imgAsp+(1.-plnAsp/imgAsp)*0.5;}else{uv.y=uv.y*imgAsp/plnAsp+(1.-imgAsp/plnAsp)*0.5;}return uv;}vec2 scaleTexture(vec2 uv,vec2 factor){vec2 scale=2.0-factor;return vec2(uv.x*scale.x+(1.-scale.x)*0.5,uv.y*scale.y+(1.-scale.y)*0.5);}void main(){if(hide==1){discard;}vec2 texCoord=coverTexture(vTexCoord,imageSize,planeSize+planeSize*offsetScale,false);vec4 color=texture2D(image,texCoord);float gray=dot(color.rgb,vec3(0.299,0.587,0.114));float brightness=fragDisplacement;color=mix(color,vec4(gray,gray,gray,1.0),grayscale);float dither=rand2(vec2(vTexCoord.x,vTexCoord.y)+sin(time))*.25;vec4 texture=vec4(color.rgb+0.0*brightness,color.a);gl_FragColor=mix(texture,vec4(0.090196,0.074510,0.058824,texture.a),surfaceMix);}`;
var galleryVertexShader = `precision mediump float;
precision mediump int;
#define GLSLIFY 1
attribute vec4 vertCoord;
attribute vec2 texCoord;
uniform float fadeOut;
uniform vec2 planeSize;
uniform vec2 imageCurl;
uniform mat4 modelViewMatrix;
uniform int fadeOutDir;
uniform mat4 projectionMatrix;
varying vec2 vTexCoord;

mat4 rotateMatrix_0(float angle, vec3 axis, vec3 origin) {
  float c = cos(angle);
  float s = sin(angle);
  float t = 1.0 - c;
  vec3 normalizedAxis = normalize(axis);
  float x = normalizedAxis.x;
  float y = normalizedAxis.y;
  float z = normalizedAxis.z;
  mat4 translateToOrigin = mat4(1.0, 0.0, 0.0, -origin.x, 0.0, 1.0, 0.0, -origin.y, 0.0, 0.0, 1.0, -origin.z, 0.0, 0.0, 0.0, 1.0);
  mat4 rotationMatrix = mat4(
    t * x * x + c, t * x * y - s * z, t * x * z + s * y, 0.0,
    t * x * y + s * z, t * y * y + c, t * y * z - s * x, 0.0,
    t * x * z - s * y, t * y * z + s * x, t * z * z + c, 0.0,
    0.0, 0.0, 0.0, 1.0
  );
  mat4 translateBack = mat4(1.0, 0.0, 0.0, origin.x, 0.0, 1.0, 0.0, origin.y, 0.0, 0.0, 1.0, origin.z, 0.0, 0.0, 0.0, 1.0);
  return translateBack * rotationMatrix * translateToOrigin;
}

vec2 curlPlane(float x, float s, float r, float k, bool flip) {
  float v1 = flip ? s * k : s - s * k;
  float n1 = s > 0.0 ? 1.0 : -1.0;
  float t1 = 0.01;
  float e1 = flip ? n1 * v1 : n1 * x;
  float e2 = flip ? n1 * x : n1 * v1;
  if (r <= t1) { return vec2(x, 0.0); }
  if (e1 <= e2) { return vec2(x, 0.0); }
  float r2 = abs(s) / r;
  float hp = 1.5707963;
  return vec2(v1 / r2 + cos(x / r2 - hp - v1 / r2), -sin(x / r2 + hp - v1 / r2) + 1.0) * r2;
}

void main() {
  vTexCoord = texCoord;
  vec4 coords = vertCoord;
  coords.x *= planeSize.x;
  coords.y *= planeSize.y;
  vec2 curlTop = curlPlane(coords.y, -planeSize.y, 5. - 5. * imageCurl.x, 1.0 - imageCurl.x, true);
  coords.y = curlTop.x;
  coords.z += curlTop.y;
  vec2 curlBot = curlPlane(coords.y, -planeSize.y, 10. * imageCurl.y, 1.0 * imageCurl.y, false);
  coords.y = curlBot.x;
  coords.z += curlBot.y;
  float fadeDirMod = fadeOutDir >= 1 ? 1.0 : -1.0;
  vec2 fadeOutCurl = curlPlane(coords.y, -planeSize.y, 5.0, 1.0 * fadeOut, fadeOutDir <= 0 ? true : false);
  coords.y = fadeOutCurl.x;
  coords.z += fadeOutCurl.y;
  coords *= rotateMatrix_0(
    radians(-120. * fadeDirMod * fadeOut * .2),
    vec3(1.0, 0.0, 0.0),
    vec3(-planeSize.x * .5, fadeOutDir <= 0 ? planeSize.y : 0.0, 0.0)
  );
  coords.y += fadeOut * abs(planeSize.y * .8) * fadeDirMod;
  gl_Position = projectionMatrix * modelViewMatrix * coords;
}`;
var galleryFragmentShader = `precision mediump float;
precision mediump int;
#define GLSLIFY 1
uniform sampler2D image;
uniform vec2 planeSize;
uniform vec2 imageSize;
varying vec2 vTexCoord;

vec2 coverTexture(vec2 uv, vec2 imageSize, vec2 planeSize, bool fitHeight) {
  float imgAsp = imageSize.x / imageSize.y;
  float plnAsp = planeSize.x / planeSize.y;
  bool match = imgAsp > plnAsp;
  if (fitHeight) { match = imgAsp < plnAsp; }
  if (match) {
    uv.x = uv.x * plnAsp / imgAsp + (1. - plnAsp / imgAsp) * 0.5;
  } else {
    uv.y = uv.y * imgAsp / plnAsp + (1. - imgAsp / plnAsp) * 0.5;
  }
  return uv;
}

void main() {
  vec2 texCoord = coverTexture(vTexCoord, imageSize, planeSize, false);
  vec4 color = texture2D(image, texCoord);
  gl_FragColor = color;
}`;

// vendor/case-transitions/engine-native.ts
function wrap(n, m) {
  if (m === 0) return 0;
  return (n % m + m) % m;
}
function lerp(a, b, t) {
  return a * (1 - t) + b * t;
}
function mapRange(i, e, t, r, o) {
  return r + (o - r) / (t - e) * (i - e);
}
function easeInOutExpo(i) {
  if (i === 0) return 0;
  if (i === 1) return 1;
  return i < 0.5 ? Math.pow(2, 20 * i - 10) / 2 : (2 - Math.pow(2, -20 * i + 10)) / 2;
}
function easeOutSine(i) {
  return Math.sin(Math.PI / 2 * i);
}
function easeOutQuart(i) {
  return 1 - Math.pow(1 - i, 4);
}
function easeOutExpo(i) {
  return i === 1 ? 1 : 1 - Math.pow(2, -10 * i);
}
function clamp(i, a, b) {
  return Math.min(Math.max(i, a), b);
}
function nextStart(prevT0, prevDur, offset) {
  return prevT0 + prevDur + prevDur * offset;
}
function identity() {
  return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}
function perspective(fovDeg, aspect, near, far, posZ) {
  const out = identity();
  const fov = fovDeg * Math.PI / 180;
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
function viewSize(fovDeg, aspect, posZ) {
  const t = 2 * Math.tan(fovDeg * Math.PI / 180 / 2) * Math.abs(posZ);
  return { width: t * aspect, height: t };
}
function buildGrid(amount, sizeW, sizeH, posX, posY) {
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
function compile(gl, type, source) {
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
function createProgram(gl, vs, fs) {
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
function loc(gl, program, name) {
  return gl.getUniformLocation(program, name);
}
function loadTexture(gl, src) {
  return new Promise((resolve, reject) => {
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
function loadVideoTexture(gl, src) {
  return new Promise((resolve, reject) => {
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
          new Uint8Array([0, 0, 0, 255])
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
function updateVideoTexture(gl, texture, video) {
  if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
  gl.bindTexture(gl.TEXTURE_2D, null);
}
function releaseGalleryVideo(draw) {
  const video = draw.video;
  if (!video) return;
  video.pause();
  video.removeAttribute("src");
  video.load();
  draw.video = void 0;
}
function createSlider(canvas, { projects, onFrame, onReady, onOpenChange, onCaseFrame, nativeTrack, openRect, initialProgress = 0, planeHeight, planeWidth, skipEntry, onSnap, onMotion, onError, pickImages }) {
  const PROJECT_COUNT3 = projects.length;
  const PROJECTS3 = projects;
  let pickTextures = [];
  let liftTextures = [];
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true, depth: true }) || canvas.getContext("webgl", { alpha: true, antialias: true, premultipliedAlpha: true, depth: true });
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
    surfaceMix: loc(gl, program, "surfaceMix"),
    grayscale: loc(gl, program, "grayscale"),
    image: loc(gl, program, "image")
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
    image: loc(gl, galleryProgram, "image")
  };
  const texCoord = buildGrid(SLIDER.segments, 1, 1, 0, 0);
  const texBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, texBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, texCoord, gl.STATIC_DRAW);
  const vertBuffer = gl.createBuffer();
  const vertexCount = texCoord.length / 2 | 0;
  const galleryTex = buildGrid(CASE.gallerySegments, 1, 1, 0, 0);
  const galleryTexBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, galleryTexBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, galleryTex, gl.STATIC_DRAW);
  const galleryVertBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, galleryVertBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, buildGrid(CASE.gallerySegments, 1, 1, 0, -1), gl.STATIC_DRAW);
  const galleryVertexCount = galleryTex.length / 2 | 0;
  const items = [];
  let vw = 1;
  let vh = 1;
  let planePx = 1;
  let planeWide = 1;
  let proj = identity();
  let vs = { width: 1, height: 1 };
  let navigationHeld = false;
  let navigationHeldAt = 0;
  let targetProgress = initialProgress;
  let progressSnapAt = 0;
  let velocity = 0;
  let surfaceMix = 0;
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
  let openIndex = null;
  let openPhase = "idle";
  let tracks = [];
  let centerAnim = null;
  let pendingOpen = -1;
  let closeAfterOpen = false;
  let animEndsAt = 0;
  let caseActive = false;
  let caseLeaving = false;
  let caseVirtualY = 0;
  let caseOutputY = 0;
  let caseLayoutCache = null;
  let galleryDraws = [];
  let galleryToken = 0;
  const textureCache = /* @__PURE__ */ new Map();
  let committingNext = false;
  const clipX = (px) => mapRange(px / vw * 2 - 1, -1, 1, -vs.width * 0.5, vs.width * 0.5);
  const clipY = (px) => mapRange(px / vh * -1 * 2 + 1, -1, 1, -vs.height * 0.5, vs.height * 0.5);
  const clipW = (px) => px / vw * vs.width;
  const clipH = (px) => px / vh * vs.height;
  const maxScroll = () => PROJECT_COUNT3 * (planePx + vh * SLIDER.spacingRatio);
  const rebuildGrid = () => {
    const cw = clipW(planeWide);
    const ch = clipH(planePx);
    const verts = buildGrid(SLIDER.segments, cw, ch, 0, -ch);
    gl.bindBuffer(gl.ARRAY_BUFFER, vertBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
  };
  const applySize = (width, height) => {
    vw = Math.max(width, 1);
    vh = Math.max(height, 1);
    const resolution = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(vw * SLIDER.pixelRatio * resolution);
    canvas.height = Math.round(vh * SLIDER.pixelRatio * resolution);
    canvas.style.width = `${vw}px`;
    canvas.style.height = `${vh}px`;
    gl.viewport(0, 0, canvas.width, canvas.height);
    vs = viewSize(SLIDER.fov, vw / vh, SLIDER.posZ);
    proj = perspective(SLIDER.fov, vw / vh, SLIDER.near, SLIDER.far, SLIDER.posZ);
    planePx = planeHeight?.() || vh * SLIDER.planeHeightRatio;
    planeWide = planeWidth?.() || planePx;
    rebuildGrid();
  };
  const makeMesh = (backFace, imageSize) => ({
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
    imageSizePx: imageSize
  });
  const placeMesh = (x, y, mesh) => {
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
    const loop = PROJECT_COUNT3 * step;
    const x = vw * 0.5 - planeWide * 0.5;
    const origin = vh * 0.5 + step * 0.5 + spacing * 0.5;
    const frames = [];
    items.forEach((item, i) => {
      const y = (nativeTrack ? origin - outputY + step * i : wrap(origin - outputY + step * i, loop)) - step;
      let progress = mapRange(y, vh, -step + spacing, -1, 1);
      if (nativeTrack && Math.abs(progress) < 1e-12) progress = 0;
      const isolateOpen = openIndex !== null && (nativeTrack || openPhase !== "closing");
      const hidden = isolateOpen ? i !== openIndex : renderingLocked ? item.sides[0].hide === 1 : y < -step || y > vh + step;
      if (!renderingLocked && openIndex === null && Math.abs(progress) < SLIDER.focusWindow) focused = i;
      item.sides.forEach((mesh) => {
        if (caseActive) return;
        mesh.progress = openPhase === "closing" && i === openIndex ? 0 : progress;
        if (isolateOpen) {
          mesh.hide = i === openIndex ? 0 : 1;
        } else if (!renderingLocked) {
          mesh.hide = hidden ? 1 : 0;
        }
        if (nativeTrack) mesh.grayscale = clamp(Math.abs(progress) / 0.65, 0, 1);
        placeMesh(x, y, mesh);
        if (nativeTrack && entry >= 1 && openPhase === "idle") {
          const distance = Math.abs(progress);
          const phaseStep = 2 * step / (vh + planePx);
          const t = clamp(distance / phaseStep, 0, 1);
          const scale = Math.pow(1 - t * t, 2);
          const centerX = vw / 2 - Math.sign(progress) * Math.min(vw * 0.09, 90) * t;
          const centerY = vh / 2 - Math.sign(progress) * vh * 0.22 * t;
          mesh.model[0] = scale;
          mesh.model[5] = scale;
          mesh.model[14] = -(i - outputY / step) * 0.55;
          mesh.model[12] = clipX(centerX - planeWide * scale / 2);
          mesh.model[13] = clipY(centerY - planePx * scale / 2);
          if (t >= 0.99999) mesh.hide = 1;
        }
      });
      frames.push({
        progress,
        x,
        y,
        hidden: item.sides[0].hide === 1,
        opened: openIndex === i
      });
    });
    if (notify) {
      const dial = maxScroll() > 0 ? wrap(outputY, maxScroll()) / maxScroll() : 0;
      onFrame(frames, caseActive && caseLayoutCache ? caseOutputY / Math.max(caseLayoutCache.maxY, 1) : dial);
    }
    return frames;
  };
  const drawMesh = (mesh, texture, time, extra) => {
    if (nativeTrack && openIndex !== null && openPhase !== "idle" && !extra && liftTextures[openIndex]) texture = liftTextures[openIndex];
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
    gl.uniform1f(u.surfaceMix, nativeTrack ? Math.min(surfaceMix * 5, 1) : 0);
    gl.uniform1f(u.scaleProgress, nativeTrack ? 0 : mesh.scaleProgress);
    gl.uniform1f(u.ripple, nativeTrack ? 0 : mesh.ripple);
    gl.uniform1f(u.fadeOut, mesh.fadeOut);
    gl.uniform1i(u.fadeOutDir, mesh.fadeOutDir);
    gl.uniform1f(u.progress, mesh.progress);
    gl.uniform1f(u.curviness, nativeTrack && entry >= 1 ? mesh.curviness * 0.65 : mesh.curviness);
    gl.uniform1f(u.transition, nativeTrack ? 0 : mesh.transition);
    gl.uniform2f(u.planeSize, clipW(planeWide), clipH(planePx));
    gl.uniform2f(u.planeCenter, clipX(vw * 0.5), clipY(vh * 0.5));
    gl.uniform2f(u.imageSize, clipW(mesh.imageSizePx.width), clipH(mesh.imageSizePx.height));
    gl.uniform2f(u.mousePos, nativeTrack && Math.abs(mesh.progress) > 0.01 ? -1e4 : mouseClip.x, mouseClip.y);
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
  const setOpenPhase = (phase, index, meta) => {
    openPhase = phase;
    onOpenChange?.(phase, index, meta);
  };
  const applyItem = (index, patch) => {
    items[index]?.sides.forEach(patch);
  };
  const sliderSlot = (index) => {
    const spacing = vh * SLIDER.spacingRatio;
    const step = planePx + spacing;
    const origin = vh * 0.5 + step * 0.5 + spacing * 0.5;
    const loop = PROJECT_COUNT3 * step;
    return {
      x: vw * 0.5 - planeWide * 0.5,
      y: wrap(origin - outputY + step * index, loop) - step
    };
  };
  const itemScrollY = (index) => {
    const slot = sliderSlot(index);
    return outputY + slot.y - vh * 0.5 + planePx * 0.5;
  };
  const zoomTarget = (index) => {
    const slot = sliderSlot(index);
    const target = nativeTrack && openRect ? openRect() : caseTeaserRect(vw, vh);
    return {
      scale: {
        x: target.width / Math.max(planeWide, 1) - 1,
        y: target.height / Math.max(planePx, 1) - 1
      },
      position: {
        x: target.x - slot.x,
        y: target.y - slot.y
      }
    };
  };
  const resetMesh = (mesh) => {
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
  const runTracks = (now) => {
    if (tracks.length === 0) return false;
    let alive = false;
    for (const track of tracks) {
      if (now < track.t0) {
        alive = true;
        continue;
      }
      const u2 = clamp((now - track.t0) / Math.max(track.dur, 1), 0, 1);
      track.apply(track.ease(u2));
      if (u2 < 1) alive = true;
    }
    if (!alive) tracks = [];
    return alive || tracks.length > 0;
  };
  const startOpenTimeline = (index) => {
    const item = items[index];
    if (!item) return;
    const zoom = zoomTarget(index);
    if (nativeTrack) {
      const t02 = performance.now();
      progressSnapAt = 0;
      animEndsAt = t02 + OPEN.zoomMs;
      surfaceMix = 0;
      tracks = [{ t0: t02, dur: OPEN.zoomMs, ease: easeInOutExpo, apply: (k) => {
        surfaceMix = k;
        applyItem(index, (mesh) => {
          mesh.progress = 0;
          mesh.hide = 0;
          mesh.transition = 0;
          mesh.curviness = 0;
          mesh.ripple = 0;
          mesh.scaleProgress = 0;
          mesh.offsetScale.x = zoom.scale.x * k;
          mesh.offsetScale.y = zoom.scale.y * k;
          mesh.offsetPos.x = zoom.position.x * k;
          mesh.offsetPos.y = zoom.position.y * k;
        });
      } }];
      setOpenPhase("opening", index);
      return;
    }
    applyItem(index, (mesh) => {
      mesh.hide = 0;
      mesh.ripple = 0;
      mesh.scaleProgress = 0;
      mesh.fadeOut = 0;
    });
    items.forEach((entry2, i) => {
      if (i === index) return;
      entry2.sides.forEach((mesh) => {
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
        })
      },
      {
        t0: flipT0,
        dur: OPEN.flipMs,
        ease: easeOutSine,
        apply: (k) => applyItem(index, (mesh) => {
          mesh.transition = k;
          mesh.curviness = 1 - k;
        })
      },
      {
        t0: bulgeT0,
        dur: OPEN.scaleProgressMs,
        ease: easeInOutExpo,
        apply: (k) => applyItem(index, (mesh) => {
          mesh.scaleProgress = k;
        })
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
        })
      }
    ];
    setOpenPhase("opening", index);
  };
  const finishOpen = (index) => {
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
  const galleryLeaveTrack = (t0) => {
    const from = galleryDraws.map((draw) => draw.fadeOut);
    return {
      t0,
      dur: CASE.leaveMs,
      ease: easeOutExpo,
      apply: (k) => {
        galleryDraws.forEach((draw, i) => {
          draw.fadeOut = lerp(from[i] ?? 0, 1, k);
        });
      }
    };
  };
  const beginHeaderClose = (index) => {
    if (nativeTrack) {
      const first = items[index].sides[0];
      const scale = { ...first.offsetScale }, pos = { ...first.offsetPos };
      const t02 = performance.now();
      animEndsAt = t02 + OPEN.closeMs;
      tracks = [{ t0: t02, dur: OPEN.closeMs, ease: easeOutExpo, apply: (k) => {
        surfaceMix = 1 - k;
        applyItem(index, (mesh) => {
          mesh.progress = 0;
          mesh.hide = 0;
          mesh.transition = 0;
          mesh.curviness = 0;
          mesh.ripple = 0;
          mesh.scaleProgress = 0;
          mesh.offsetScale.x = scale.x * (1 - k);
          mesh.offsetScale.y = scale.y * (1 - k);
          mesh.offsetPos.x = pos.x * (1 - k);
          mesh.offsetPos.y = pos.y * (1 - k);
        });
      } }];
      return;
    }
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
    items.forEach((entry2, i) => {
      if (i === index) return;
      entry2.sides.forEach(resetMesh);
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
        })
      }
    ];
    if (galleryDraws.length) tracks.push(galleryLeaveTrack(t0));
  };
  const beginContentClose = (index) => {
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
    items.forEach((entry2, i) => {
      if (i === index) return;
      entry2.sides.forEach(resetMesh);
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
        })
      }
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
    surfaceMix = 0;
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
  const startOpen = (index) => {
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
    const dur = OPEN.centerMaxMs * clamp(mapRange(dist, 0, OPEN.centerDistPx, 0, 1), OPEN.centerMinFactor, 1);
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
  const ensureTexture = (src) => {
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
  const textureCacheHas = (texture) => {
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
  const startCase = (index) => {
    if (nativeTrack) {
      surfaceMix = 1;
      return;
    }
    caseActive = true;
    caseVirtualY = 0;
    caseOutputY = 0;
    committingNext = false;
    snapAt = 0;
    velX = 0;
    velY = 0;
    releaseGalleryDraws();
    caseLayoutCache = casePageLayout(vw, vh, PROJECTS3[index]?.gallery ?? []);
    const token = ++galleryToken;
    const gallery = PROJECTS3[index]?.gallery ?? [];
    Promise.all(
      gallery.map(
        (image) => image.kind === "video" ? loadVideoTexture(gl, image.src).then(({ texture, video }) => ({ texture, video, image })) : ensureTexture(image.src).then((texture) => ({
          texture,
          video: void 0,
          image
        }))
      )
    ).then((results) => {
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
        const size = video && video.videoWidth > 0 && video.videoHeight > 0 ? { width: video.videoWidth, height: video.videoHeight } : image.imageSize;
        if (video) void video.play().catch(() => {
        });
        return {
          texture,
          video,
          imageSize: size,
          rect: caseLayoutCache?.gallery[i] ?? { x: 0, y: 0, width: 1, height: 1 },
          curl: { x: 0, y: 0 },
          curlTarget: { x: 0, y: 0 },
          fadeOut: 0,
          fadeOutDir: 1,
          model: identity()
        };
      });
    }).catch((err) => {
      onError?.(err);
    });
  };
  const placeRect = (rect, mesh) => {
    mesh.offsetScale.x = rect.width / Math.max(planePx, 1) - 1;
    mesh.offsetScale.y = rect.height / Math.max(planePx, 1) - 1;
    mesh.offsetPos.x = 0;
    mesh.offsetPos.y = 0;
    placeMesh(rect.x, rect.y, mesh);
  };
  const placeGallery = (draw, x, y) => {
    draw.model = identity();
    draw.model[12] = clipX(x);
    draw.model[13] = clipY(y);
  };
  const drawGallery = (draw) => {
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
  const layoutCase = (dt) => {
    if (!caseActive || openIndex === null) return;
    const project = PROJECTS3[openIndex];
    const page = casePageLayout(vw, vh, project?.gallery ?? []);
    caseLayoutCache = page;
    const maxY = Math.max(page.maxY, 1);
    caseVirtualY = clamp(caseVirtualY, 0, maxY);
    const hz = dt * SLIDER.deltaBaseHz / 1e3;
    caseOutputY = lerp(caseOutputY, caseVirtualY, Math.min(CASE.lerpDamping * hz, 1));
    if (Math.abs(caseVirtualY - caseOutputY) < SLIDER.lerpPrecision) caseOutputY = caseVirtualY;
    const y = caseOutputY;
    const nxt = nxtProgress(y, page.nextY, vh);
    const nextIndex = wrap(openIndex + 1, PROJECT_COUNT3);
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
      height: from.height * (1 + growY * nxt)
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
      nextHeroH: page.nxtH
    });
    if (nxt >= 1 && !committingNext) {
      committingNext = true;
      commitNextCase(nextIndex);
    }
  };
  const commitNextCase = (nextIndex) => {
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
  const settleOpenItem = (index) => {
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
  const scrubCase = (deltaY) => {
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
  const tick = (now) => {
    if (disposed) return;
    if (now - lastTickAt < 8) {
      schedule();
      return;
    }
    lastTickAt = now;
    const dt = Math.min(now - last, 48);
    last = now;
    if (navigationHeld) {
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      items.flatMap((item) => item.sides.map((mesh) => ({ mesh, texture: item.textures[0] }))).sort((a, b) => b.mesh.model[14] - a.mesh.model[14]).forEach(({ mesh, texture }) => drawMesh(mesh, texture, now / 1e3));
      schedule();
      return;
    }
    const previousOutput = outputY;
    const hz = dt * SLIDER.deltaBaseHz / 1e3;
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
          mesh.offsetPos.x = planeWide * r * 0.5;
          mesh.offsetPos.y = planePx * r * 0.5;
        });
      }
      if (entry >= 1) {
        items.forEach((item2) => {
          item2.sides.forEach((mesh) => {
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
        if (nativeTrack) virtualY = targetProgress * (planePx + vh * SLIDER.spacingRatio);
      }
    }
    if (centerAnim) {
      const u2 = clamp((now - centerAnim.t0) / Math.max(centerAnim.dur, 1), 0, 1);
      virtualY = lerp(centerAnim.from, centerAnim.to, easeOutSine(u2));
      outputY = virtualY;
      if (u2 >= 1) {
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
    if (nativeTrack && progressSnapAt && now >= progressSnapAt && !locked) {
      progressSnapAt = 0;
      targetProgress = clamp(Math.round(targetProgress), 0, PROJECT_COUNT3 - 1);
      virtualY = targetProgress * (planePx + vh * SLIDER.spacingRatio);
      velX = velY = 0;
      onSnap?.(targetProgress);
    }
    velocity = (outputY - previousOutput) / Math.max(hz, 1e-3);
    const frames = layout();
    onMotion?.({ openPhase, openIndex, surfaceMix, targetProgress, outputProgress: outputY / (planePx + vh * SLIDER.spacingRatio), velocity, entry, locked, width: planeWide, height: planePx, frames: frames.map((f, i) => ({ ...f, grayscale: items[i].sides[0].grayscale, depth: items[i].sides[0].model[14], meshCount: items[i].sides.length })) });
    if (!nativeTrack && snapAt && now >= snapAt && !locked && !dragging && openPhase === "idle") {
      snapAt = 0;
      const current = frames[focused];
      if (current) {
        virtualY = outputY + current.y - vh * 0.5 + planePx * 0.5;
      }
    }
    if (inView) {
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const drawCase = caseActive || caseLeaving && openPhase === "closing";
      if (drawCase) gl.disable(gl.DEPTH_TEST);
      const time = now / 1e3;
      const nextIndex = openIndex !== null ? wrap(openIndex + 1, PROJECT_COUNT3) : -1;
      const drawList = items.flatMap(
        (item, i) => item.sides.map((mesh) => ({ mesh, texture: item.textures[0], z: mesh.model[14], i }))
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
    if (inView && !document.hidden) schedule();
  };
  const startEntry = () => {
    if (!ready || items.length === 0 || entry > 0) return;
    if (nativeTrack) outputY = virtualY = 0;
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
          mesh.offsetPos.x = planeWide * entryFrom * 0.5;
          mesh.offsetPos.y = planePx * entryFrom * 0.5;
        }
      });
    });
    entry = 1e-3;
  };
  applySize(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight);
  last = performance.now();
  schedule();
  Promise.all([
    Promise.all(projects.map((p) => loadTexture(gl, p.image))),
    Promise.all((pickImages || []).map((src) => loadTexture(gl, src))),
    Promise.all(projects.map((p) => loadTexture(gl, p.liftImage || p.image)))
  ]).then(([textures, picking, lifted]) => {
    pickTextures = picking;
    liftTextures = lifted;
    if (disposed) {
      textures.forEach((t) => gl.deleteTexture(t));
      picking.forEach((t) => gl.deleteTexture(t));
      lifted.forEach((t) => gl.deleteTexture(t));
      return;
    }
    projects.forEach((project, i) => {
      textureCache.set(project.image, textures[i]);
      items.push({
        textures: [textures[i]],
        imageSize: project.imageSize,
        sides: nativeTrack ? [makeMesh(false, project.imageSize)] : [makeMesh(false, project.imageSize), makeMesh(true, project.imageSize)]
      });
    });
    ready = true;
    if (skipEntry) {
      entry = 1;
      locked = false;
      renderingLocked = false;
      outputY = virtualY = targetProgress * (planePx + vh * SLIDER.spacingRatio);
      items.forEach((item) => item.sides.forEach((mesh) => {
        mesh.hide = 0;
      }));
    }
    layout();
    if (entryQueued) startEntry();
    onReady();
  }).catch((err) => {
    console.warn(err);
  });
  const io = new IntersectionObserver(([entry2]) => {
    if (!navigationHeld) inView = entry2?.isIntersecting ?? true;
    if (inView || navigationHeld) {
      last = performance.now();
      schedule();
    }
  });
  io.observe(canvas);
  const wake = () => {
    if (!document.hidden && inView) {
      last = performance.now();
      schedule();
    }
  };
  document.addEventListener("visibilitychange", wake);
  return {
    setNavigationHold: (held) => {
      if (held === navigationHeld) return;
      const now = performance.now();
      if (held) navigationHeldAt = now;
      else if (progressSnapAt) progressSnapAt += now - navigationHeldAt;
      navigationHeld = held;
      last = now;
      if (held || inView) schedule();
    },
    setProgress: (value, snap = true) => {
      if (navigationHeld) return;
      targetProgress = clamp(value, 0, PROJECT_COUNT3 - 1);
      if (!locked) virtualY = targetProgress * (planePx + vh * SLIDER.spacingRatio);
      progressSnapAt = snap ? performance.now() + 100 : 0;
    },
    hitTest: (x, y) => {
      if (!ready || locked || !pickTextures.length) return 0;
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.BLEND);
      items.forEach((item, i) => item.sides.forEach((mesh) => drawMesh(mesh, pickTextures[i], performance.now() / 1e3, { grayscale: 0 })));
      const pixel = new Uint8Array(4);
      gl.readPixels(Math.round(x * canvas.width / vw), Math.round((vh - y) * canvas.height / vh), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      gl.enable(gl.BLEND);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      items.forEach((item) => item.sides.forEach((mesh) => drawMesh(mesh, item.textures[0], performance.now() / 1e3)));
      return Math.round(pixel[3] / Math.max(1, Math.floor(240 / (PROJECT_COUNT3 * 8))));
    },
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
      const next = wrap(focused + dir, PROJECT_COUNT3);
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
        caseLayoutCache = casePageLayout(vw, vh, PROJECTS3[openIndex]?.gallery ?? []);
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
      document.removeEventListener("visibilitychange", wake);
      pickTextures.forEach((texture) => gl.deleteTexture(texture));
      liftTextures.forEach((texture) => gl.deleteTexture(texture));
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
    }
  };
}
export {
  OPEN,
  SLIDER,
  createSlider
};
