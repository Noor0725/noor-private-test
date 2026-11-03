// One quiet theatre opening. The source film keeps its own camera move;
// the frame and perimeter lettering never morph or follow video time.
export const PROJECT_APERTURE=Object.freeze({cx:.5,cy:.5,rx:.468,ry:.476});
export function projectApertureAt(){return {...PROJECT_APERTURE};}
// Exact convex intersection: retain available ellipse arcs, close only along
// actual video edges. A large opening can never enclose pixels outside its raster.
export function projectApertureBoundary({cx,cy,rx,ry}){
 const eps=1e-8,nodes=[];
 const add=(x,y,onEllipse)=>{
  if(x < -eps||x > 1+eps||y < -eps||y > 1+eps)return;
  x=Math.max(0,Math.min(1,x));y=Math.max(0,Math.min(1,y));
  if(nodes.some(n=>Math.hypot(n.x-x,n.y-y)<eps))return;
  nodes.push({x,y,onEllipse,theta:Math.atan2((y-cy)/ry,(x-cx)/rx)});
 };
 for(const x of [0,1]){const k=1-((x-cx)/rx)**2;if(k>=0){const dy=ry*Math.sqrt(k);add(x,cy-dy,true);add(x,cy+dy,true);}}
 for(const y of [0,1]){const k=1-((y-cy)/ry)**2;if(k>=0){const dx=rx*Math.sqrt(k);add(cx-dx,y,true);add(cx+dx,y,true);}}
 for(const [x,y]of [[0,0],[1,0],[1,1],[0,1]])if(((x-cx)/rx)**2+((y-cy)/ry)**2<=1+eps)add(x,y,false);
 if(!nodes.length){
  const left={x:cx-rx,y:cy,onEllipse:true,theta:Math.PI},right={x:cx+rx,y:cy,onEllipse:true,theta:0};
  return [{from:left,to:right,kind:'A',delta:Math.PI},{from:right,to:left,kind:'A',delta:Math.PI}];
 }
 nodes.sort((a,b)=>a.theta-b.theta);
 const sameSide=(a,b)=>[0,1].some(v=>Math.abs(a.x-v)<eps&&Math.abs(b.x-v)<eps||Math.abs(a.y-v)<eps&&Math.abs(b.y-v)<eps);
 return nodes.map((from,i)=>{const to=nodes[(i+1)%nodes.length],delta=(to.theta-from.theta+2*Math.PI)%(2*Math.PI);return {from,to,delta,kind:sameSide(from,to)||!from.onEllipse||!to.onEllipse?'L':'A'};});
}
export function projectAperturePath(geometry,width,height){
 const segments=projectApertureBoundary(geometry),n=value=>Number(value.toFixed(3)),point=p=>`${n(p.x*width)} ${n(p.y*height)}`;
 const start=segments[0].from;
 return `M ${point(start)} `+segments.map(s=>s.kind==='L'?`L ${point(s.to)}`:`A ${n(geometry.rx*width)} ${n(geometry.ry*height)} 0 ${s.delta>Math.PI?1:0} 1 ${point(s.to)}`).join(' ')+' Z';
}
