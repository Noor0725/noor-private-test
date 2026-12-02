// The scene thumbnails contain only photography. The high-DPI card texture
// supplies the tint, type and border, independently of the backdrop resolution.
import {WORKFLOW_BG_POOL,WORKFLOW_GLASS_SHEET} from './workflow-backgrounds.js';

const {tileWidth,tileHeight,columns}=WORKFLOW_GLASS_SHEET;
let photoSheet;
function decode(url){
 const image=new Image();
 image.crossOrigin='anonymous';image.src=url;
 return image.decode().then(()=>image);
}
export async function workflowGlassPhotos(cards,backgrounds){
 // This small sheet is sampled through an 18 CSS pixel blur. The stage keeps
 // its original full-resolution photographs and their native download order.
 photoSheet??=decode(WORKFLOW_GLASS_SHEET.src).catch(()=>{photoSheet=null;return null;});
 const sheet=await photoSheet;
 return Promise.all(cards.map(async(card,i)=>{
  const source=card.dataset.workflowBgSrc,fallback=card.dataset.workflowBgFallback;
  const catalogIndex=WORKFLOW_BG_POOL.findIndex(photo=>photo.src===(fallback||source));
  const index=catalogIndex<0?i%WORKFLOW_BG_POOL.length:catalogIndex,photo=WORKFLOW_BG_POOL[index];
  if(fallback||catalogIndex<0||!sheet){
   try{
    const image=await decode(source);
    return {image,x:0,y:0,w:image.naturalWidth,h:image.naturalHeight,aspect:image.naturalWidth/image.naturalHeight};
   }catch{
    if(fallback){
     const img=backgrounds.children[i].querySelector('img');
     img.dataset.chapterSrc=fallback;img.src=fallback;
    }
   }
  }
  return sheet?{image:sheet,x:index%columns*tileWidth,y:Math.floor(index/columns)*tileHeight,w:tileWidth,h:tileHeight,aspect:photo.width/photo.height}:null;
 }));
}

export function workflowSceneMix(progress,count){
 const p=Math.max(0,Math.min(count-1,progress)),lo=Math.floor(p),f=p-lo;
 return {lo,hi:Math.min(lo+1,count-1),amount:f*f*(3-2*f)};
}

function screenPhoto(canvas,photo,img,sceneWidth,sceneHeight,width,height,style){
 const ctx=canvas.getContext('2d');
 ctx.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);
 ctx.imageSmoothingQuality='high';
 const [fx,fy]=getComputedStyle(img).objectPosition.split(' ').map(n=>parseFloat(n)/100);
 const coverWidth=Math.max(sceneWidth,sceneHeight*photo.aspect),coverHeight=coverWidth/photo.aspect;
 ctx.drawImage(photo.image,photo.x,photo.y,photo.w,photo.h,(sceneWidth-coverWidth)*fx,(sceneHeight-coverHeight)*fy,coverWidth,coverHeight);
 // Match the two scrims above the photograph, including the extended iOS scene.
 ctx.save();ctx.translate(sceneWidth/2,sceneHeight/2);
 const rx=parseFloat(style.getPropertyValue('--scene-vignette-x')),ry=parseFloat(style.getPropertyValue('--scene-vignette-y'));
 ctx.scale(rx,ry);
 const vignette=ctx.createRadialGradient(0,0,0,0,0,1);
 vignette.addColorStop(0,style.getPropertyValue('--scene-vignette'));vignette.addColorStop(1,'transparent');
 ctx.fillStyle=vignette;ctx.fillRect(-sceneWidth/(2*rx),-sceneHeight/(2*ry),sceneWidth/rx,sceneHeight/ry);ctx.restore();
 const edge=ctx.createLinearGradient(0,0,0,sceneHeight),shade=style.getPropertyValue('--scene-edge');
 edge.addColorStop(0,shade);edge.addColorStop(.06,'transparent');edge.addColorStop(.94,'transparent');edge.addColorStop(1,shade);
 ctx.fillStyle=edge;ctx.fillRect(0,0,sceneWidth,sceneHeight);
}

export function mountWorkflowGlass(gl,program,photos,scene,selection){
 const uniform=name=>gl.getUniformLocation(program,name);
 const a=uniform('glassPhotoA'),b=uniform('glassPhotoB'),mix=uniform('glassMix'),step=uniform('glassTexel'),buffer=uniform('glassBuffer'),enabled=uniform('glassEnabled');
 const materialAlpha=uniform('glassTintAlpha');
 const textures=photos.map(()=>gl.createTexture()),tile=scene.ownerDocument.createElement('canvas');
 const images=[...scene.querySelectorAll('img')];
 let size='',tintAlpha=1;
 function resize(width,height){
  const sceneWidth=scene.clientWidth||width,sceneHeight=scene.clientHeight||height;
  const key=[width,height,sceneWidth,sceneHeight].join('/');
  if(key===size)return;
  size=key;
  const style=getComputedStyle(scene),blur=parseFloat(style.getPropertyValue('--workflow-blur'));
  tintAlpha=Math.round(255*parseFloat(style.getPropertyValue('--workflow-glass-alpha')))/255;
  tile.width=Math.max(1,Math.round(width/blur));tile.height=Math.max(1,Math.round(height/blur));
  gl.activeTexture(gl.TEXTURE1);
  for(const [i,photo] of photos.entries()){
   if(photo)screenPhoto(tile,photo,images[i],sceneWidth,sceneHeight,width,height,style);
   gl.bindTexture(gl.TEXTURE_2D,textures[i]);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
   if(photo)gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,tile);
   else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
  }
  gl.activeTexture(gl.TEXTURE0);
 }
 function bind(){
  const {lo,hi,amount}=selection();
  gl.useProgram(program);
  gl.uniform1f(enabled,photos[lo]&&(amount===0||photos[hi])?1:0);
  gl.uniform1f(materialAlpha,tintAlpha);
  gl.uniform2f(buffer,gl.drawingBufferWidth,gl.drawingBufferHeight);
  gl.uniform2f(step,1/tile.width,1/tile.height);gl.uniform1f(mix,amount);
  gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,textures[lo]);gl.uniform1i(a,1);
  gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,textures[amount===0?lo:hi]);gl.uniform1i(b,2);
  gl.activeTexture(gl.TEXTURE0);
 }
 return {resize,bind,dispose(){textures.forEach(texture=>gl.deleteTexture(texture));}};
}
