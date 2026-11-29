import {createCrtModel} from './crt-model.js';

import {nextLocation,frameLocation} from './crt-location.js';

const ease=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));

// Paint the CRT in world space. During the last part of the camera move the
// native workspace replaces the phosphor, at its projected screen coordinates.
export function mountCrt(doc,{startFocused=false,onFocus=()=>{},getLines=()=>[]}={}){
 const win=doc.defaultView,stage=doc.getElementById('crt-stage'),canvas=doc.getElementById('crt-canvas'),glass=doc.getElementById('glass');
 const power=doc.getElementById('power-on'),off=doc.getElementById('power-off'),quiet=win.matchMedia('(prefers-reduced-motion: reduce)');
 const location=nextLocation(win),photo=doc.getElementById('scene-photo');
 photo.style.objectPosition=location.crop.map(f=>f*100+'%').join(' ');
 photo.src=new URL('./scenes/'+location.name+'.jpg',import.meta.url).href;
 const inGrass=['river','meadow','reed'].includes(location.name);
 if(inGrass){
  const grass=photo.cloneNode();grass.removeAttribute('id');grass.className='scene-grass';
  grass.removeAttribute('fetchpriority');canvas.after(grass);
 }
 let phase=0,origin=0,goal=0,started=0,duration=0,frame=0,drag=null,yaw=location.yaw,targetYaw=yaw,tilt=0,targetTilt=0;
 let renderer,model,camera,scene,three,texture,screenContext,lost=false,disposed=false;
 const setPhase=name=>{
  doc.body.dataset.crt=name;
  off.hidden=name==='standby';
  power.disabled=name!=='standby';
  const visible=name==='on';
  if(visible&&glass.hidden){
   glass.hidden=false;
   if(goal){doc.getElementById('workspace-title').focus({preventScroll:true});onFocus();}
  }else if(!visible)glass.hidden=true;
 };
 function setGoal(value){
  if(disposed)return;
  origin=phase;goal=value;started=performance.now();duration=quiet.matches||!renderer||lost?0:value?1100:900;
  if(!value){if(glass.contains(doc.activeElement))doc.activeElement.blur();glass.scrollTop=0;}
  setPhase(value?'opening':'closing');requestFrame();
 }
 function requestFrame(){if(!disposed&&!frame)frame=win.requestAnimationFrame(render);}
 function paint(t){
  const c=screenContext,w=640,h=480;
  const gradient=c.createRadialGradient(w*.5,h*.45,2,w*.5,h*.5,w*.7);
  gradient.addColorStop(0,goal||phase>.12?'#bcc7a8':'#273027');
  gradient.addColorStop(1,goal||phase>.12?'#839074':'#111811');
  c.fillStyle=gradient;c.fillRect(0,0,w,h);
  if(goal||phase>.18){
   c.fillStyle='#34462e';c.textAlign='left';
   const lines=['文字交接',...getLines().slice(0,2)];
   for(let i=0;i<lines.length;i++){
    const chars=Array.from(lines[i]).slice(0,24),revealed=Math.ceil(clamp(t*2.7-.34*i,0,1)*chars.length);
    c.font=(i===0?'27':'21')+'px monospace';c.fillText(chars.slice(0,revealed).join(''),58,178+i*47);
   }
   if(t<.95){const sweep=(t*520)%520;c.fillStyle='rgba(240,255,223,.19)';c.fillRect(0,sweep,w,8);}
  }
  c.fillStyle='rgba(38,49,30,.10)';for(let y=0;y<h;y+=4)c.fillRect(0,y,w,1);
  texture.needsUpdate=true;
 }
 function render(now){
  frame=0;if(disposed)return;
  const time=duration?clamp((now-started)/duration,0,1):1;
  phase=origin+(goal-origin)*ease(time);
  const w=stage.clientWidth,h=stage.clientHeight,compact=w/h<1;
  if(!w||!h)return;
  const place=frameLocation(location,w,h);
  stage.style.setProperty('--foot-x',place.x+'px');
  stage.style.setProperty('--foot-y',place.y+'px');
  stage.style.setProperty('--case-w',place.width+'px');
  if(inGrass)stage.style.setProperty('--grass-opacity',String(1-phase));
  if(renderer&&!lost&&model){
   if(canvas.clientWidth!==w||canvas.clientHeight!==h||camera.aspect!==w/h||renderer.domElement.width!==Math.floor(w*renderer.getPixelRatio()))renderer.setSize(w,h,false);
   camera.clearViewOffset();camera.aspect=w/h;camera.updateProjectionMatrix();
   yaw+=(targetYaw-yaw)*.21;tilt+=(targetTilt-tilt)*.21;
   model.machine.rotation.y=yaw*(1-phase);model.monitorPivot.rotation.x=(-.04+tilt)*(1-phase);
   const targetRatio=clamp((w-(compact?24:112))/(h-(compact?102:108)),.44,1.78);
   const stretch=clamp(1.36/(.98*targetRatio),.86,3.2);
   model.monitorPivot.scale.y=1+phase*(stretch-1);
   model.machine.updateMatrixWorld(true);
   const center=model.screenMesh.getWorldPosition(new three.Vector3());
   const workingH=h-(compact?102:108);
   const workingW=Math.min(w-(compact?24:112),workingH*1.36/(.98*stretch));
   const dist=1.36*w/(workingW*2*Math.tan(three.MathUtils.degToRad(camera.fov/2))*camera.aspect);
   const near=center.clone().add(new three.Vector3(0,0,dist));
   const fitH=2.48*h/place.width,far=new three.Vector3(-.15,2.25,fitH/(2*Math.tan(three.MathUtils.degToRad(camera.fov/2))));
   const farTarget=new three.Vector3(-.10,.95,0);
   camera.position.copy(far).lerp(near,phase);
   camera.lookAt(farTarget.lerp(center,phase));camera.updateMatrixWorld();
   // Project the pedestal onto its point on the tabletop or ground. The offset
   // resolves to zero as the camera moves up to the centre of the glass.
   if(phase<1){
    const foot=new three.Vector3(0,.04,-.12).project(camera);
    camera.setViewOffset(w,h,((foot.x+1)*w/2-place.x)*(1-phase),((1-foot.y)*h/2-place.y)*(1-phase),w,h);
   }
   renderer.toneMappingExposure=location.exposure+(.88-location.exposure)*phase;
   paint(phase);
   model.led.material.color.setHex(goal?0x88b64c:0x51544b);
   renderer.render(scene,camera);
   if(phase>=.999){
    const tl=model.screenMesh.localToWorld(new three.Vector3(-.68,.49,.001)).project(camera);
    const br=model.screenMesh.localToWorld(new three.Vector3(.68,-.49,.001)).project(camera);
    const x=(tl.x+1)*w/2,y=(1-tl.y)*h/2;
    glass.style.setProperty('--glass-x',x+'px');glass.style.setProperty('--glass-y',y+'px');
    glass.style.setProperty('--glass-w',(br.x-tl.x)*w/2+'px');glass.style.setProperty('--glass-h',(tl.y-br.y)*h/2+'px');
   }
  }
  if(time>=1){const end=goal?'on':'standby';if(doc.body.dataset.crt!==end){setPhase(end);if(!goal)power.focus({preventScroll:true});}}
  if(time<1||Math.abs(yaw-targetYaw)+Math.abs(tilt-targetTilt)>.002)requestFrame();
 }
 function pointerDown(event){if(!renderer||lost||!model)return;drag={x:event.clientX,y:event.clientY,yaw,tilt,id:event.pointerId,moved:false};canvas.setPointerCapture(event.pointerId);}
 function hitAt(event,object){
  const box=canvas.getBoundingClientRect(),ray=new three.Raycaster();
  ray.setFromCamera({x:(event.clientX-box.left)*2/box.width-1,y:1-(event.clientY-box.top)*2/box.height},camera);
  return ray.intersectObject(object,true).length>0;
 }
 function pointerMove(event){
  if(!drag){if(event.pointerType==='mouse'&&model&&!lost&&!goal)canvas.toggleAttribute('data-hit',hitAt(event,model.machine));return;}
  if(drag.id!==event.pointerId)return;const dx=event.clientX-drag.x,dy=event.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>5)drag.moved=true;if(drag.moved&&!goal){targetYaw=clamp(drag.yaw+dx*.008,-1.25,1.25);targetTilt=clamp(drag.tilt+dy*.004,-.28,.3);requestFrame();}}
 function pointerEnd(event){if(!drag||drag.id!==event.pointerId)return;const tapped=!drag.moved;drag=null;if(event.type==='pointercancel'||!tapped||!model)return;
  if(hitAt(event,goal?model.powerButton:model.machine))setGoal(goal?0:1);
 }
 power.addEventListener('click',()=>setGoal(1));off.addEventListener('click',()=>setGoal(0));
 doc.addEventListener('keydown',e=>{if(e.key==='Escape'&&goal&&!e.defaultPrevented){e.preventDefault();setGoal(0);}});
 canvas.addEventListener('pointerdown',pointerDown);canvas.addEventListener('pointermove',pointerMove);
 for(const event of ['pointerup','pointercancel'])canvas.addEventListener(event,pointerEnd);
 let viewportFrame=0;
 const observer=new ResizeObserver(()=>{requestFrame();});observer.observe(stage);
 function viewportSize(){win.cancelAnimationFrame(viewportFrame);viewportFrame=win.requestAnimationFrame(()=>{const visual=win.visualViewport;stage.style.setProperty('--stage-height',Math.round(visual?.height||win.innerHeight)+'px');requestFrame();});}
 win.visualViewport?.addEventListener('resize',viewportSize);viewportSize();
 canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();lost=true;doc.body.dataset.renderer='flat';doc.body.classList.add('flat-crt');requestFrame();});
 async function init(){
  try{
   await import('./vendor/three.min.js');if(disposed)return;three=globalThis.THREE;
   renderer=new three.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'});
   renderer.shadowMap.enabled=true;renderer.shadowMap.type=three.PCFShadowMap;
   renderer.setPixelRatio(Math.min(win.devicePixelRatio||1,1.65));
   renderer.outputEncoding=three.sRGBEncoding;renderer.toneMapping=three.ACESFilmicToneMapping;renderer.toneMappingExposure=.9;
   renderer.setClearColor(0xecebe6,0);
   camera=new three.PerspectiveCamera(30,1,.05,80);scene=new three.Scene();
   scene.add(new three.HemisphereLight(location.sky,location.ground,.75));
   const key=new three.DirectionalLight(location.sun,1.65);key.position.set(...location.light);
   key.castShadow=true;key.shadow.mapSize.set(256,256);key.shadow.radius=3;
   Object.assign(key.shadow.camera,{left:-3.2,right:3.2,top:3.2,bottom:-3.2,near:.1,far:18});
   key.shadow.camera.updateProjectionMatrix();key.shadow.normalBias=.025;scene.add(key);
   const fill=new three.DirectionalLight(location.sky,.26);fill.position.set(1,2,4);scene.add(fill);
   const screen=doc.createElement('canvas');screen.width=640;screen.height=480;screenContext=screen.getContext('2d');texture=new three.CanvasTexture(screen);texture.encoding=three.sRGBEncoding;
   model=createCrtModel(three,renderer,scene,new three.MeshBasicMaterial({map:texture,toneMapped:false}));
   doc.body.dataset.renderer='webgl';
  }catch{lost=true;doc.body.classList.add('flat-crt');doc.body.dataset.renderer='flat';}
  if(startFocused)setGoal(1);else requestFrame();
 }
 void init();
 win.addEventListener('pagehide',e=>{if(!e.persisted){disposed=true;observer.disconnect();win.cancelAnimationFrame(frame);win.cancelAnimationFrame(viewportFrame);renderer?.dispose();}});

}
