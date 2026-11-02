import {projectParticle,projectTravelPoint,travelState,gatherPose,liveTrail,TRAIL_LIFETIME,TRAIL_DISTANCE} from './vortex-volume.js';
// Stop detection takes 100 ms; the direct return finishes 400 ms after the last move.
const REST_AFTER_MOVE=400,STOP_DETECTION=100;
// Original PNG at rest; movement opens a volume sampled from the same texture.
// Perspective, depth sorting and camera tilt reveal its front and back surfaces.
// A brief, sparse trail keeps the original sampled colours; no glow or tint.
export class VortexRenderer {
 constructor(image,onError){
  this.image=image;this.onError=onError;this.size=39.2;this.side=160;this.height=this.size*image.naturalHeight/image.naturalWidth;
  this.x=0;this.y=0;this.open=0;this.target=0;this.raf=0;this.last=0;this.lastMove=0;this.gatherUntil=0;this.previous=null;this.visible=false;
  this.tiltX=0;this.tiltY=0;this.aimX=0;this.aimY=0;this.phase=0;this.travel=0;this.movementSince=0;this.pressed=false;
  this.returning=null;this.resting=null;this.trail=[];this.trailStep=0;
  this.layer=document.createElement('div');this.layer.id='noor-vortex-layer';this.layer.setAttribute('aria-hidden','true');this.layer.hidden=true;
  this.body=document.createElement('canvas');this.layer.append(this.body);this.ctx=this.body.getContext('2d');
  if(!this.ctx)throw new Error('Canvas unavailable');
  this.sample();document.body.append(this.layer);this.resize();
 }
 sample(){
  const atlas=document.createElement('canvas');atlas.width=96;atlas.height=Math.round(96*this.image.naturalHeight/this.image.naturalWidth);
  const c=atlas.getContext('2d',{willReadFrequently:true});c.drawImage(this.image,0,0,atlas.width,atlas.height);const bytes=c.getImageData(0,0,atlas.width,atlas.height).data;
  this.particles=[];let seed=19;const random=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296};
  for(let y=0;y<atlas.height;y++)for(let x=0;x<atlas.width;x++){
   const i=(y*atlas.width+x)*4,[r,g,b,a]=bytes.slice(i,i+4);if(a<18)continue;
   const bx=((x+.5)/atlas.width-.5)*this.size,by=((y+.5)/atlas.height-.38)*this.height;
   // Lift the texture samples onto a conical helix: an open circular mouth,
   // separated coils and a tapering stem, with particles on both sides.
   const t=Math.max(0,Math.min(1,(y/atlas.height-.08)/.9));
   const turn=t*Math.PI*12+(x/atlas.width-.5)*1.2;
   const loose=random()<.09?2.5:1;
   const radius=this.size*(.46*(1-t)**.7+.025)+(random()-.5)*2.4*loose;
   const vx=Math.cos(turn)*radius+(random()-.5)*loose;
   const vy=(t-.22)*this.height+(random()-.5)*1.5*loose;
   const z=Math.sin(turn)*radius+(random()-.5)*2*loose;
   this.particles.push({x:bx,y:by,z,dx:vx-bx,dy:vy-by,r:.14+random()*.16,color:`rgba(${r},${g},${b},${a/255})`});
  }
 }
 resize(){this.dpr=Math.min(devicePixelRatio||1,2);this.body.width=this.body.height=Math.round(this.side*this.dpr);if(this.visible)this.paint()}
 place(x,y){this.x=x;this.y=y;if(!this.visible){this.open=this.target=this.travel=0;this.returning=this.resting=null;this.trail=[];this.previous=null;this.visible=true;this.layer.hidden=false}this.paint()}
 move(x,y,time,pressed=false){
  this.pressed=pressed;
  const p=this.previous;this.place(x,y);
  if(p){const distance=Math.hypot(x-p.x,y-p.y),dt=Math.max((time-p.time)/1000,1/240);if(distance>.1){
   const resuming=!!this.returning||!!this.resting||time-this.lastMove>100||this.open===0;
   if(time-this.lastMove>140)this.movementSince=time;
   this.gatherUntil=0;this.returning=this.resting=null;
   if(resuming)this.open=this.travel=1;
   this.target=Math.min(1,.65+distance/dt/1000);this.lastMove=time;this.aimX=Math.max(-1,Math.min(1,(y-p.y)/dt/600));this.aimY=Math.max(-1,Math.min(1,(x-p.x)/dt/600));
   if(time-p.time<=100)this.emitTrail(p,x,y,time,distance);
   if(resuming)this.paint();
  }}
  this.previous={x,y,time};this.wake();
 }
 emitTrail(previous,x,y,time,distance){
  if(distance<2)return;
  const reach=Math.min(1,TRAIL_DISTANCE/distance),steps=Math.min(10,Math.ceil(distance/4));
  for(let i=0;i<steps;i++)for(let j=0;j<3;j++){
   const at=1-reach+reach*i/steps,p=this.particles[(++this.trailStep*137)%this.particles.length];
   // Start at the back edge, so gentle movement does not hide every grain
   // beneath the unchanged dense cursor body.
   this.trail.push({x:previous.x+(x-previous.x)*at-(x-previous.x)/distance*18+p.x*.18,y:previous.y+(y-previous.y)*at-(y-previous.y)/distance*18+p.y*.18,time,radius:.44+(p.r-.14)*2,color:p.color});
  }
  this.trail=liveTrail(this.trail,x,y,time);
 }
 gather(time=performance.now()){this.resting=null;this.gatherUntil=time+180;this.target=0;this.returning={at:time,open:this.open,travel:this.travel,click:true};this.trail=[];this.wake()}
 wake(){if(this.visible&&!this.raf){this.last=0;this.raf=requestAnimationFrame(t=>this.tick(t));this.layer.dataset.animating='true'}}
 tick(now){this.raf=0;if(!this.visible)return;try{
  const dt=Math.min(this.last?(now-this.last)/1000:1/60,.04);this.last=now;
  const movement=travelState(now,this.lastMove,this.movementSince,this.gatherUntil,this.pressed);
  if(!movement.active){
   this.target=0;
   // Directly flatten the travelling image; only a click unfolds particle volume.
   if(!this.returning&&!this.resting&&(this.open>0||this.travel>0))
    this.resting={at:this.lastMove+STOP_DETECTION,open:this.open,travel:this.travel};
  }
  if(this.returning){
   const pose=gatherPose(now-this.returning.at,this.returning.open,this.returning.travel,this.returning.click);
   this.open=pose.open;this.travel=pose.travel;if(pose.settled)this.returning=null;
  }else if(this.resting){
   const p=Math.max(0,Math.min(1,(now-this.resting.at)/(REST_AFTER_MOVE-STOP_DETECTION)));
   const remaining=1-p*p*(3-2*p);
   this.open=this.resting.open*remaining;this.travel=this.resting.travel*remaining;
   if(p===1)this.resting=null;
  }else{
   const travelTarget=movement.travel?1:0;this.travel+=(travelTarget-this.travel)*(1-Math.exp(-20*dt));
   const rate=now<this.gatherUntil?30:this.target>this.open?18:10;
   this.open+=(this.target-this.open)*(1-Math.exp(-rate*dt));
  }
  const ease=1-Math.exp(-12*dt);this.tiltX+=(this.aimX-this.tiltX)*ease;this.tiltY+=(this.aimY-this.tiltY)*ease;
  if(this.target>0)this.phase+=dt*3;
  const settled=!this.returning&&!this.resting&&this.target===0&&this.open<.001&&this.travel<.001;
  // RAF's timestamp can precede a pointer event in this frame. Trail age uses
  // the live clock so newly emitted grains are not mistaken for future data.
  if(settled){this.open=0;this.travel=0;}this.paint();
  if(!settled||this.trail.length)this.raf=requestAnimationFrame(t=>this.tick(t));else this.last=0;
  this.layer.dataset.animating=String(!!this.raf);
 }catch{this.stop();this.onError()}}
 paint(now=performance.now()){
  const c=this.ctx,h=this.side/2,o=this.open,m=this.travel;
  this.body.style.transform=`translate3d(${this.x-h}px,${this.y-h}px,0)`;
  c.setTransform(this.dpr,0,0,this.dpr,0,0);c.clearRect(0,0,this.side,this.side);
  this.trail=liveTrail(this.trail,this.x,this.y,now);
  for(const p of this.trail){c.globalAlpha=.32*(1-(now-p.time)/TRAIL_LIFETIME)**2;c.fillStyle=p.color;c.beginPath();c.arc(h+p.x-this.x,h+p.y-this.y,p.radius,0,Math.PI*2);c.fill()}
  c.globalAlpha=this.resting?1-m:(1-o)*(1-m);c.drawImage(this.image,h-this.size*.5,h-this.height*.38,this.size,this.height);
  if(m>0)this.paintCore(m);
  if(o>0&&!this.resting){
   const cloud=this.particles.map(p=>{const g=projectParticle(p,o,this.tiltX,this.tiltY,this.phase),v=projectTravelPoint(p.x,p.y,this.height,1,this.tiltX,this.tiltY,this.phase);return {p,...g,x:g.x+(v.x-g.x)*m,y:g.y+(v.y-g.y)*m,z:g.z+(v.z-g.z)*m}}).sort((a,b)=>a.z-b.z);
   for(const q of cloud){c.globalAlpha=o*q.opacity*(1-m*.72);c.fillStyle=q.p.color;c.beginPath();c.arc(h+q.x,h+q.y,q.radius,0,Math.PI*2);c.fill()}
   this.layer.dataset.depth=(cloud.at(-1).z-cloud[0].z).toFixed(2);
  }else this.layer.dataset.depth='0';
  c.globalAlpha=1;this.layer.dataset.state=this.returning?'gathering':this.resting?'settling':m>.5?'travel':o>0?'forming':'idle';this.layer.dataset.trailParticles=String(this.trail.length);this.layer.dataset.coreOpacity=(this.resting?1:(1-o)*(1-m)+m).toFixed(3);this.layer.dataset.travel=m.toFixed(4);this.layer.dataset.projection='perspective';this.layer.dataset.open=o.toFixed(4);this.layer.dataset.settled=String(o===0&&m===0);this.layer.dataset.size=String(this.size);this.layer.dataset.particles=String(o>0&&!this.resting?this.particles.length:0);
 }
 // Draw the original image on a small perspective mesh. No colour replacement,
 // glow filter, duplicated cursor stamp or external graphics dependency is introduced.
 paintCore(amount){
  const c=this.ctx,h=this.side/2,w=this.image.naturalWidth,ih=this.image.naturalHeight,cols=12,rows=16;
  const vertex=(u,v)=>{const q=projectTravelPoint((u-.5)*this.size,(v-.38)*this.height,this.height,amount,this.tiltX,this.tiltY,this.phase);return {sx:u*w,sy:v*ih,x:h+q.x,y:h+q.y}};
  const triangle=(a,b,d)=>{
   const det=(b.sx-a.sx)*(d.sy-a.sy)-(d.sx-a.sx)*(b.sy-a.sy);
   const A=((b.x-a.x)*(d.sy-a.sy)-(d.x-a.x)*(b.sy-a.sy))/det;
   const B=((b.y-a.y)*(d.sy-a.sy)-(d.y-a.y)*(b.sy-a.sy))/det;
   const C=((d.x-a.x)*(b.sx-a.sx)-(b.x-a.x)*(d.sx-a.sx))/det;
   const D=((d.y-a.y)*(b.sx-a.sx)-(b.y-a.y)*(d.sx-a.sx))/det;
   c.save();c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);c.lineTo(d.x,d.y);c.closePath();c.clip();
   c.transform(A,B,C,D,a.x-A*a.sx-C*a.sy,a.y-B*a.sx-D*a.sy);c.globalAlpha=amount;c.drawImage(this.image,0,0);c.restore();
  };
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
   const a=vertex(i/cols,j/rows),b=vertex((i+1)/cols,j/rows),d=vertex(i/cols,(j+1)/rows),e=vertex((i+1)/cols,(j+1)/rows);
   triangle(a,b,d);triangle(b,e,d);
  }
 }
 stop(){cancelAnimationFrame(this.raf);this.raf=0;this.last=0;this.open=this.target=this.travel=0;this.returning=this.resting=null;this.trail=[];this.previous=null;this.visible=false;this.layer.hidden=true;this.layer.dataset.animating='false';this.layer.dataset.trailParticles='0'}
 destroy(){this.stop();this.layer.remove()}
}
