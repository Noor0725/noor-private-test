// Existing full-resolution files are reused byte-for-byte; no image resampling.
// A slot has one photo; at rest the other crossfade layers are fully transparent.
export const WORKFLOW_IMAGES=Object.freeze([
 {id:'bg-01',src:'/assets/workflow/bg-01.webp',width:1620,height:1080,focalPoint:{x:50,y:50,mobile:{x:30,y:50}}},
 {id:'bg-02',src:'/assets/workflow/bg-02.webp',width:3472,height:2266,focalPoint:{x:50,y:55,mobile:{x:58,y:50}}},
 {id:'bg-03',src:'/assets/workflow/ref-05-film-portrait.jpg',width:1800,height:1200,focalPoint:{x:50,y:50,mobile:{x:54,y:50}}},
 {id:'bg-04',src:'/assets/workflow/ref-06-cabin-portrait.jpg',width:1800,height:1013,focalPoint:{x:50,y:50,mobile:{x:55,y:50}}},
 {id:'bg-05',src:'/assets/workflow/ref-07-cabin-backlight.jpg',width:1800,height:1200,focalPoint:{x:50,y:50,mobile:{x:48,y:50}}},
 {id:'bg-06',src:'/assets/workflow/bg-06.webp',width:5464,height:3643,focalPoint:{x:50,y:50,mobile:{x:56,y:50}}},
 {id:'bg-07',src:'/assets/workflow/bg-07.webp',width:1620,height:1038,focalPoint:{x:50,y:50,mobile:{x:39,y:50}}},
 {id:'bg-08',src:'/assets/workflow/bg-08.webp',width:690,height:460,focalPoint:{x:50,y:50,mobile:{x:73,y:50}}},
 {id:'bg-09',src:'/assets/workflow/bg-09.webp',width:690,height:460,focalPoint:{x:50,y:50,mobile:{x:71,y:50}}},
 {id:'bg-10',src:'/assets/workflow/ref-09-desert-back.jpg',width:1800,height:828,focalPoint:{x:50,y:50,mobile:{x:49,y:50}}},
]);
// Only verified >=1600px sources enter the full-screen cycle. The two
// greenhouse photos stay in the same reference-gallery slots until replaced.
export const WORKFLOW_GLASS_SHEET=Object.freeze({src:'/assets/workflow/glass-scenes.webp',tileWidth:256,tileHeight:192,columns:4});
export const WORKFLOW_BG_POOL=Object.freeze(WORKFLOW_IMAGES.filter(image=>image.width>=1600));
export const WORKFLOW_GALLERY_POOL=Object.freeze(WORKFLOW_IMAGES.slice(6));
// Independent of project order and of the eligible full-screen pool length.
export const WORKFLOW_HEADER_BG=WORKFLOW_IMAGES.find(image=>image.id==='bg-10');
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
  const currentOrigin=globalThis.location?.origin||'https://ethansilas.com';
  const url=new URL(custom.src,currentOrigin);
  if(!['https:','http:'].includes(url.protocol)||url.username||url.password)return fallback;
  if(currentOrigin==='https://business.ethansilas.com'&&url.origin==='https://ethansilas.com')url.hostname='business.ethansilas.com';
  return {id:'custom',src:url.href,fallback:fallback.src,focalPoint:custom.focalPoint||fallback.focalPoint};
 }catch{return fallback;}
}
