import {createCrtModel} from './crt-model.js';

const ease=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));

// Paint the CRT in world space. During the last part of the camera move the
// native workspace replaces the phosphor, at its projected screen coordinates.
export function mountCrt(doc,{startFocused=false,onFocus=()=>{},getLines=()=>[]}={}){
 const win=doc.defaultView,stage=doc.getElementById('crt-stage'),canvas=doc.getElementById('crt-canvas'),glass=doc.getElementById('glass');
 const power=doc.getElementById('power-on'),off=doc.getElementById('power-off'),quiet=win.matchMedia('(prefers-reduced-motion: reduce)');
 let phase=0,origin=0,goal=0,started=0,duration=0,frame=0,drag=null,yaw=-.18,targetYaw=yaw,tilt=0,targetTilt=0;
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
  if(renderer&&!lost&&model&&w&&h){
   if(canvas.clientWidth!==w||canvas.clientHeight!==h||camera.aspect!==w/h||renderer.domElement.width!==Math.floor(w*renderer.getPixelRatio()))renderer.setSize(w,h,false);
   camera.aspect=w/h;camera.updateProjectionMatrix();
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
   const fitH=Math.max(compact?2.9:4.22,2.95/(w/h)),far=new three.Vector3(-.15,1.65,fitH/(2*Math.tan(three.MathUtils.degToRad(camera.fov/2))));
   const farTarget=new three.Vector3(-.10,.95,0);
   camera.position.copy(far).lerp(near,phase);
   camera.lookAt(farTarget.lerp(center,phase));camera.updateMatrixWorld();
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
 function pointerMove(event){if(!drag||drag.id!==event.pointerId)return;const dx=event.clientX-drag.x,dy=event.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>5)drag.moved=true;if(drag.moved&&!goal){targetYaw=clamp(drag.yaw+dx*.008,-1.25,1.25);targetTilt=clamp(drag.tilt+dy*.004,-.28,.3);requestFrame();}}
 function pointerEnd(event){if(!drag||drag.id!==event.pointerId)return;const tapped=!drag.moved;drag=null;if(event.type==='pointercancel'||!tapped||!model)return;
  const box=canvas.getBoundingClientRect(),ray=new three.Raycaster();ray.setFromCamera({x:(event.clientX-box.left)*2/box.width-1,y:1-(event.clientY-box.top)*2/box.height},camera);
  if(goal){if(ray.intersectObject(model.powerButton,true).length)setGoal(0);}else if(ray.intersectObject(model.machine,true).length)setGoal(1);
 }
 power.addEventListener('click',()=>setGoal(1));off.addEventListener('click',()=>setGoal(0));
 doc.addEventListener('keydown',e=>{if(e.key==='Escape'&&goal&&!e.defaultPrevented){e.preventDefault();setGoal(0);}});
 canvas.addEventListener('pointerdown',pointerDown);canvas.addEventListener('pointermove',pointerMove);
 for(const event of ['pointerup','pointercancel'])canvas.addEventListener(event,pointerEnd);
 let viewportFrame=0;
 const observer=new ResizeObserver(()=>{requestFrame();});observer.observe(stage);
 function viewportSize(){win.cancelAnimationFrame(viewportFrame);viewportFrame=win.requestAnimationFrame(()=>{const visual=win.visualViewport;stage.style.setProperty('--stage-height',Math.round(visual?.height||win.innerHeight)+'px');requestFrame();});}
 win.visualViewport?.addEventListener('resize',viewportSize);viewportSize();
 canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();lost=true;doc.body.classList.add('flat-crt');requestFrame();});
 async function init(){
  try{
   await import('./vendor/three.min.js');if(disposed)return;three=globalThis.THREE;
   renderer=new three.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'});
   renderer.setPixelRatio(Math.min(win.devicePixelRatio||1,1.65));
   renderer.outputEncoding=three.sRGBEncoding;renderer.toneMapping=three.ACESFilmicToneMapping;renderer.toneMappingExposure=.9;
   renderer.setClearColor(0xecebe6,0);
   camera=new three.PerspectiveCamera(30,1,.05,80);scene=new three.Scene();
   scene.add(new three.HemisphereLight(0xfffaed,0xacaaa2,.94));
   for(const [p,strength] of [[[-3,5,4],1.08],[[4,2,-2],.48]]){const l=new three.DirectionalLight(0xfffaec,strength);l.position.set(...p);scene.add(l);}
   const screen=doc.createElement('canvas');screen.width=640;screen.height=480;screenContext=screen.getContext('2d');texture=new three.CanvasTexture(screen);texture.encoding=three.sRGBEncoding;
   model=createCrtModel(three,renderer,scene,new three.MeshBasicMaterial({map:texture,toneMapped:false}),requestFrame);
   doc.body.dataset.renderer='webgl';
  }catch{lost=true;doc.body.classList.add('flat-crt');doc.body.dataset.renderer='flat';}
  if(startFocused)setGoal(1);else requestFrame();
 }
 void init();
 win.addEventListener('pagehide',e=>{if(!e.persisted){disposed=true;observer.disconnect();win.cancelAnimationFrame(frame);win.cancelAnimationFrame(viewportFrame);renderer?.dispose();}});

}
