// A perspective camera, not a screen-space explosion. The original image is the
// zero-depth pose; all displacement stays in the cursor's own coordinate system.
export function projectParticle(p, open, tiltX = 0, tiltY = 0, phase = 0) {
 const x = p.x + p.dx * open, y = p.y + p.dy * open;
 const z = p.z * open;
 const yaw = open * (.28 + tiltY * .5 + Math.sin(phase) * .22);
 const pitch = open * (-.48 + tiltX * .28);
 const cx = Math.cos(pitch), sx = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw);
 const turnX = x * cy + z * sy, turnZ = z * cy - x * sy;
 const turnY = y * cx - turnZ * sx, depth = y * sx + turnZ * cx;
 const scale = 86 / (86 - depth);
 const light = Math.max(0, Math.min(1, (depth + 23) / 46));
 return {x: turnX * scale, y: turnY * scale, z: depth, scale,
  radius: p.r * scale * (.7 + light * .8), opacity: .36 + light * .64};
}

// A textured asymmetric funnel for sustained travel. Original pixels remain the
// dense core; depth, perspective and a travelling bend expose its curved surface.
export function projectTravelPoint(x, y, height, amount, tiltX, tiltY, phase) {
 const t=Math.max(0,Math.min(1,y/height+.38));
 const radius=20*(1-t*.72), normalized=Math.max(-1,Math.min(1,x/radius));
 const depth=Math.sqrt(Math.max(0,1-normalized*normalized))*radius*.55;
 const bend=Math.sin(t*7-phase)*1.8*(.3+t);
 const broad=x*(1+.18*(1-t)) + bend + (t-.38)*tiltY*2.5;
 const asym=y + x*.10*(1-t) + Math.sin(t*9-phase)*.55;
 const yaw=tiltY*.24+Math.sin(phase)*.13, pitch=-.12+tiltX*.12;
 const rx=broad*Math.cos(yaw)+depth*Math.sin(yaw), rz=depth*Math.cos(yaw)-broad*Math.sin(yaw);
 const ry=asym*Math.cos(pitch)-rz*Math.sin(pitch), z=asym*Math.sin(pitch)+rz*Math.cos(pitch);
 const scale=120/(120-z);
 return {x:x+(rx*scale-x)*amount,y:y+(ry*scale-y)*amount,z:z*amount};
}
export function travelState(now,lastMove,movementSince,gatherUntil,pressed=false) {
 const active=now-lastMove<=100 && now>=gatherUntil;
 // Movement goes straight to the travelling shape, without a formation phase.
 return {active,travel:active};
}

// Give the particle volume time to become readable before it reassembles.
// Time-based easing preserves smooth playback on both 60 and 120 Hz displays.
export const GATHER_REVEAL=200,GATHER_HOLD=100,GATHER_CLOSE=1200;
export function gatherPose(elapsed,open,travel,click=false) {
 const bridge=GATHER_REVEAL, t=Math.max(0,elapsed);
 const progress=bridge?Math.min(1,t/bridge):1;
 const ease=progress*progress*(3-2*progress);
 const close=Math.max(0,Math.min(1,(t-bridge-GATHER_HOLD)/GATHER_CLOSE));
 // A click opens from the current pose, including a completely resting image.
 // Only explicit clicks use the complete 1.5 s particle cycle.
 const exposed=click?open+(1-open)*ease:open;
 const nextOpen=exposed*(1-close*close*(3-2*close));
 const settled=(!click&&open<.001&&travel<.001)||close===1;
 return {open:settled?0:nextOpen,travel:settled?0:travel*(1-ease),settled};
}

export const TRAIL_LIFETIME=180,TRAIL_DISTANCE=56,TRAIL_LIMIT=48;
export function liveTrail(samples,x,y,now) {
 return samples.filter(p=>now-p.time<TRAIL_LIFETIME&&now>=p.time&&Math.hypot(p.x-x,p.y-y)<=TRAIL_DISTANCE).slice(-TRAIL_LIMIT);
}
