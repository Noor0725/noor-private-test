// Workflow-specific rigid panel variant. Original archive stays in vendor/.
export const vertexShader =  `precision highp float;
#define GLSLIFY 1
attribute vec4 vertCoord;attribute vec2 texCoord;uniform mat4 modelViewMatrix;uniform mat4 projectionMatrix;uniform float time;uniform float scaleProgress;uniform float ripple;uniform float fadeOut;uniform int fadeOutDir;uniform float progress;uniform float curviness;uniform float transition;uniform vec2 planeSize;uniform vec2 planeCenter;uniform vec2 imageSize;uniform vec2 mousePos;uniform vec2 screenSize;uniform int scrolling;uniform float bendMult;varying vec2 vTexCoord;varying float fragDisplacement;varying float occlusion;vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}float snoise(vec3 v){const vec2 C=vec2(1.0/6.0,1.0/3.0);const vec4 D=vec4(0.0,0.5,1.0,2.0);vec3 i=floor(v+dot(v,C.yyy));vec3 x0=v-i+dot(i,C.xxx);vec3 g=step(x0.yzx,x0.xyz);vec3 l=1.0-g;vec3 i1=min(g.xyz,l.zxy);vec3 i2=max(g.xyz,l.zxy);vec3 x1=x0-i1+C.xxx;vec3 x2=x0-i2+C.yyy;vec3 x3=x0-D.yyy;i=mod289(i);vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));float n_=0.142857142857;vec3 ns=n_*D.wyz-D.xzx;vec4 j=p-49.0*floor(p*ns.z*ns.z);vec4 x_=floor(j*ns.z);vec4 y_=floor(j-7.0*x_);vec4 x=x_*ns.x+ns.yyyy;vec4 y=y_*ns.x+ns.yyyy;vec4 h=1.0-abs(x)-abs(y);vec4 b0=vec4(x.xy,y.xy);vec4 b1=vec4(x.zw,y.zw);vec4 s0=floor(b0)*2.0+1.0;vec4 s1=floor(b1)*2.0+1.0;vec4 sh=-step(h,vec4(0.0));vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;vec3 p0=vec3(a0.xy,h.x);vec3 p1=vec3(a0.zw,h.y);vec3 p2=vec3(a1.xy,h.z);vec3 p3=vec3(a1.zw,h.w);vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0);m=m*m;return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));}mat4 rotateMatrix_1(float angle,vec3 axis,vec3 origin){float c=cos(angle);float s=sin(angle);float t=1.0-c;vec3 normalizedAxis=normalize(axis);float x=normalizedAxis.x;float y=normalizedAxis.y;float z=normalizedAxis.z;mat4 translateToOrigin=mat4(1.0,0.0,0.0,-origin.x,0.0,1.0,0.0,-origin.y,0.0,0.0,1.0,-origin.z,0.0,0.0,0.0,1.0);mat4 rotationMatrix=mat4(t*x*x+c,t*x*y-s*z,t*x*z+s*y,0.0,t*x*y+s*z,t*y*y+c,t*y*z-s*x,0.0,t*x*z-s*y,t*y*z+s*x,t*z*z+c,0.0,0.0,0.0,0.0,1.0);mat4 translateBack=mat4(1.0,0.0,0.0,origin.x,0.0,1.0,0.0,origin.y,0.0,0.0,1.0,origin.z,0.0,0.0,0.0,1.0);return translateBack*rotationMatrix*translateToOrigin;}mat4 rotateMatrix_0(float angle,vec3 axis,vec3 origin){float c=cos(angle);float s=sin(angle);float t=1.0-c;vec3 normalizedAxis=normalize(axis);float x=normalizedAxis.x;float y=normalizedAxis.y;float z=normalizedAxis.z;mat4 translateToOrigin=mat4(1.0,0.0,0.0,-origin.x,0.0,1.0,0.0,-origin.y,0.0,0.0,1.0,-origin.z,0.0,0.0,0.0,1.0);mat4 rotationMatrix=mat4(t*x*x+c,t*x*y-s*z,t*x*z+s*y,0.0,t*x*y+s*z,t*y*y+c,t*y*z-s*x,0.0,t*x*z-s*y,t*y*z+s*x,t*z*z+c,0.0,0.0,0.0,0.0,1.0);mat4 translateBack=mat4(1.0,0.0,0.0,origin.x,0.0,1.0,0.0,origin.y,0.0,0.0,1.0,origin.z,0.0,0.0,0.0,1.0);return translateBack*rotationMatrix*translateToOrigin;}
#define M_PI 3.141592653589;
vec3 center_0(vec2 size){return vec3(-size.x*.5,size.y*.5,0.0);}vec4 bentPlane(vec4 coords,vec2 planeSize,float radius,float mixAmount,float rotation){vec4 bentCoords=coords;float angle=-planeSize.y*1.5+bentCoords.y*-M_PI;bentCoords.y=sin(angle)*radius-planeSize.y*.5;bentCoords.z=cos(angle)*radius;vec4 mixedCoords=mix(coords,bentCoords,mixAmount);mixedCoords*=rotateMatrix_0(radians(180.*rotation),vec3(1.0,0.0,0.0),center_0(planeSize));return mixedCoords;}float easeInExpo(float x){return x==0. ? 0. : pow(2.,10.*x-10.);}float parabola(float x){return-4.*pow(x-0.5,2.)+1.;}vec3 center(vec2 size){return vec3(-size.x*.5,size.y*.5,0.0);}vec3 bottomLeft(vec2 size){return vec3(0,size.y,0.0);}void main(){vTexCoord=texCoord;vec4 coords=vertCoord;float relProgress=progress;float absProgress=abs(progress);float curveAmount=curviness;float transitionAmount=transition;float anim=sin(time-1.5)*.5+.5;float fadeDirMod=fadeOutDir>=0 ? 1.0 :-1.0;curveAmount*=(1.0-fadeOut);coords=bentPlane(coords,planeSize,-0.4,fadeOut,-fadeOut*.5);coords.y+=fadeOut*1.5*fadeDirMod;coords.z+=fadeOut*.2;coords.x-=fadeOut*.1;coords*=rotateMatrix_1(radians(-25.*fadeOut*0.5*fadeDirMod),vec3(0.0,1.0,0.0),vec3(0.0));coords=bentPlane(coords,planeSize,-0.4,parabola(transitionAmount),transitionAmount);if(relProgress<0.0){coords=bentPlane(coords,planeSize,-planeSize.y*.3,absProgress*0.7*curveAmount,0.0);coords.x-=absProgress*.4*curveAmount;coords.y+=absProgress*.4*curveAmount;coords*=rotateMatrix_1(radians(-50.*relProgress*curveAmount*1.1),vec3(1.0,0.0,0.0),bottomLeft(planeSize));coords*=rotateMatrix_1(radians(25.*relProgress*curveAmount),vec3(0.0,1.0,0.0),bottomLeft(planeSize));}else if(relProgress>0.0){coords=bentPlane(coords,planeSize,-planeSize.y*.3,absProgress*0.75*curveAmount,0.0);coords.x-=absProgress*.4*curveAmount;coords.y-=absProgress*.25*curveAmount;coords*=rotateMatrix_1(radians(-50.*relProgress*curveAmount*1.2),vec3(1.0,0.0,0.0),vec3(0.0));coords*=rotateMatrix_1(radians(-20.*relProgress*curveAmount*.8),vec3(0.0,1.0,0.0),vec3(0.0));}coords.z=0.2*coords.z/sqrt(coords.z*coords.z+0.04);vec4 position=modelViewMatrix*coords;float dist=length(mousePos.xy-position.xy);float bulgeAmount=0.0;float bulgeRadius=0.9;float falloff=1.0-smoothstep(0.0,bulgeRadius,dist);float displacement=falloff*bulgeAmount*curviness;position.z+=displacement;fragDisplacement=displacement;float cent=length(position.xy-mousePos.xy);float amp=1.0-smoothstep(ripple,ripple*1.5,cent);float freq=7.0;float rip=sin(cent*freq+parabola(ripple))*amp*.25*parabola(ripple);float buld=(1.0-smoothstep(0.0,0.75,length(position.xy)))*1.5*parabola(scaleProgress);position.z-=rip;position.z-=buld;fragDisplacement+=rip*2.-buld*.5;mat4 projection=projectionMatrix;if(scrolling==0){projection[3].y=0.0;}gl_Position=projection*position;}`;

export const fragmentShader = `precision highp float;
uniform sampler2D image;
uniform vec2 planeSize, imageSize, offsetScale;
uniform int hide;
uniform float grayscale, glassEnabled, glassMix, glassTintAlpha;
uniform sampler2D glassPhotoA, glassPhotoB;
uniform vec2 glassTexel, glassBuffer;
varying vec2 vTexCoord;

// Five Gaussian weights per axis packed into three bilinear samples. One
// texel spans the shared panel blur radius. Only the photograph is filtered.
vec3 blurRow(sampler2D photo, vec2 uv, float dx) {
  return 0.40262 * texture2D(photo, uv).rgb
       + 0.29869 * (texture2D(photo, uv - vec2(dx, 0.)).rgb
                  + texture2D(photo, uv + vec2(dx, 0.)).rgb);
}
vec3 frost(sampler2D photo, vec2 uv) {
  vec2 delta = 1.18243 * glassTexel;
  return 0.40262 * blurRow(photo, uv, delta.x)
       + 0.29869 * (blurRow(photo, uv - vec2(0., delta.y), delta.x)
                  + blurRow(photo, uv + vec2(0., delta.y), delta.x));
}
void main() {
  if (hide == 1) discard;
  vec2 plane = planeSize * (1. + offsetScale);
  float ratio = (plane.x / plane.y) / (imageSize.x / imageSize.y);
  vec2 uv = (vTexCoord - .5) * vec2(min(ratio, 1.), min(1. / ratio, 1.)) + .5;
  vec4 face = texture2D(image, uv);
  if (face.a == 0.) discard;
  face.rgb = mix(face.rgb, vec3(dot(face.rgb, vec3(.299, .587, .114))), grayscale);
  if (glassEnabled < .5) { gl_FragColor = face; return; }

  // Position the transmitted light in stage space, even while the mesh folds.
  vec2 screen = gl_FragCoord.xy / glassBuffer;
  vec3 light = frost(glassPhotoA, screen);
  if (glassMix > 0.) light = mix(light, frost(glassPhotoB, screen), glassMix);
  float coverage = min(1., face.a / glassTintAlpha);
  gl_FragColor = vec4(mix(light, face.rgb, face.a / coverage), coverage);
}`;

export const galleryVertexShader =  `precision mediump float;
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

export const galleryFragmentShader =  `precision mediump float;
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
