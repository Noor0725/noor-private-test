// Original photo pixels, lossless encoding, and watermark/subtitle crops only.
// A slot has one photo; at rest the other crossfade layers are fully transparent.
export const WORKFLOW_BG_POOL=Object.freeze([
 {id:'bg-01',src:'/assets/workflow/bg-01.webp',focalPoint:{x:50,y:50,mobile:{x:30,y:50}}},
 {id:'bg-02',src:'/assets/workflow/bg-02.webp',focalPoint:{x:50,y:55,mobile:{x:58,y:50}}},
 {id:'bg-03',src:'/assets/workflow/bg-03.webp',focalPoint:{x:50,y:50,mobile:{x:54,y:50}}},
 {id:'bg-04',src:'/assets/workflow/bg-04.webp',focalPoint:{x:50,y:50,mobile:{x:55,y:50}}},
 {id:'bg-05',src:'/assets/workflow/bg-05.webp',focalPoint:{x:50,y:50,mobile:{x:48,y:50}}},
 {id:'bg-06',src:'/assets/workflow/bg-06.webp',focalPoint:{x:50,y:50,mobile:{x:56,y:50}}},
 {id:'bg-07',src:'/assets/workflow/bg-07.webp',focalPoint:{x:50,y:50,mobile:{x:39,y:50}}},
 {id:'bg-08',src:'/assets/workflow/bg-08.webp',focalPoint:{x:50,y:50,mobile:{x:73,y:50}}},
 {id:'bg-09',src:'/assets/workflow/bg-09.webp',focalPoint:{x:50,y:50,mobile:{x:71,y:50}}},
 {id:'bg-10',src:'/assets/workflow/bg-10.webp',focalPoint:{x:50,y:50,mobile:{x:49,y:50}}},
]);
// Independent of project ordering: the chapter entrance never follows card 01.
export const WORKFLOW_HEADER_BG={...WORKFLOW_BG_POOL[9]};
const coordinate=(value,fallback)=>Number.isFinite(value)?Math.min(100,Math.max(0,value)):fallback;
export function focalStyle(point={}){
 const x=coordinate(point.x,50),y=coordinate(point.y,50);
 return `--scene-position:${x}% ${y}%;--scene-mobile-position:${coordinate(point.mobile?.x,x)}% ${coordinate(point.mobile?.y,y)}%`;
}
export function workflowBackground(project={},projectIndex=0){
 const index=Number.isFinite(projectIndex)?Math.max(0,Math.floor(projectIndex)):0;
 const fallback=WORKFLOW_BG_POOL[index%WORKFLOW_BG_POOL.length];
 const custom=typeof project.customBg==='string'?{src:project.customBg}:project.customBg;
 if(!custom?.src||typeof custom.src!=='string')return fallback;
 try{
  const url=new URL(custom.src,'https://ethansilas.com');
  if(!['https:','http:'].includes(url.protocol)||url.username||url.password)return fallback;
  return {id:'custom',src:url.href,focalPoint:custom.focalPoint||fallback.focalPoint};
 }catch{return fallback;}
}
