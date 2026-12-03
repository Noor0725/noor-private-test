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
 // This small sheet is sampled through the panel blur. The stage keeps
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
 // CSS gradients project the viewport corners onto the gradient axis.
 const angle=parseFloat(style.getPropertyValue('--workflow-veil-angle'))*Math.PI/180;
 const dx=Math.sin(angle),dy=-Math.cos(angle);
 const half=(Math.abs(dx)*sceneWidth+Math.abs(dy)*sceneHeight)/2;
 const cx=sceneWidth/2,cy=sceneHeight/2;
 const veil=ctx.createLinearGradient(cx-half*dx,cy-half*dy,cx+half*dx,cy+half*dy);
 veil.addColorStop(0,style.getPropertyValue('--workflow-veil-start'));
 veil.addColorStop(parseFloat(style.getPropertyValue('--workflow-veil-stop'))/100,style.getPropertyValue('--workflow-veil-mid'));
 veil.addColorStop(1,style.getPropertyValue('--workflow-veil-end'));
 ctx.fillStyle=veil;ctx.fillRect(0,0,sceneWidth,sceneHeight);
}

// Sample the transmitted photograph once at two texels per blur radius. A
// separable Gaussian is identical on both axes and costs nothing during a fold.
// Keep the filtered pixels for both the GPU mesh and the dialog's panel windows.
const plates=new WeakMap();
function gaussianPass(input,width,height,sigma,horizontal){
 const output=new Float32Array(input.length),radius=Math.ceil(3*sigma);
 const weights=Array.from({length:radius*2+1},(_,i)=>Math.exp(-.5*((i-radius)/sigma)**2));
 const total=weights.reduce((a,b)=>a+b);
 for(let i=0;i<weights.length;i++)weights[i]/=total;
 const length=horizontal?width:height,stride=horizontal?4:width*4;
 const indices=Array.from({length},(_,i)=>weights.map((_,k)=>(Math.max(0,Math.min(length-1,i+k-radius))-i)*stride));
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const base=(y*width+x)*4,offsets=indices[horizontal?x:y];
  let r=0,g=0,b=0;
  for(let i=0;i<weights.length;i++){
   const src=base+offsets[i],w=weights[i];
   r+=input[src]*w;g+=input[src+1]*w;b+=input[src+2]*w;
  }
  output[base]=r;output[base+1]=g;output[base+2]=b;
 }
 return output;
}

export function filterWorkflowLight(pixels,sigmaX,sigmaY,saturation){
 const rows=gaussianPass(pixels.data,pixels.width,pixels.height,sigmaX,true);
 const rgb=gaussianPass(rows,pixels.width,pixels.height,sigmaY,false);
 for(let i=0;i<rgb.length;i+=4){
  const gray=.2126*rgb[i]+.7152*rgb[i+1]+.0722*rgb[i+2];
  for(let channel=0;channel<3;channel++)pixels.data[i+channel]=gray+(rgb[i+channel]-gray)*saturation;
  pixels.data[i+3]=255;
 }
}

function glassPlate(photo,img,scene,width,height){
 const style=getComputedStyle(scene),blur=parseFloat(style.getPropertyValue('--round-panel-blur'));
 const saturation=parseFloat(style.getPropertyValue('--workflow-glass-saturation'));
 const sceneWidth=scene.clientWidth||width,sceneHeight=scene.clientHeight||height;
 const key=[width,height,sceneWidth,sceneHeight,blur,saturation,getComputedStyle(img).objectPosition].join('/');
 const cached=plates.get(photo);
 if(cached?.key===key)return cached.tile;
 const tile=scene.ownerDocument.createElement('canvas');
 tile.width=Math.max(1,Math.round(width*2/blur));tile.height=Math.max(1,Math.round(height*2/blur));
 screenPhoto(tile,photo,img,sceneWidth,sceneHeight,width,height,style);
 const ctx=tile.getContext('2d'),pixels=ctx.getImageData(0,0,tile.width,tile.height);
 filterWorkflowLight(pixels,blur*tile.width/width,blur*tile.height/height,saturation);
 ctx.putImageData(pixels,0,0);
 plates.set(photo,{key,tile,width,height});
 return tile;
}

// Native backdrop-filter can resolve to transparent on a mobile grid layer.
// Paint the same prefiltered stage pixels under the static card's rounded edge.
export function staticWorkflowGlass(scene,photo){
 if(!photo||!scene.clientWidth||!scene.clientHeight)return;
 const image=scene.querySelector('img'),tile=glassPlate(photo,image,scene,scene.clientWidth,scene.clientHeight);
 let plate=scene.querySelector('.workflow-static-glass');
 if(plate?.sourceTile===tile)return;
 if(!plate){
  plate=scene.ownerDocument.createElement('canvas');plate.className='workflow-static-glass';scene.append(plate);
 }
 plate.width=tile.width;plate.height=tile.height;
 plate.getContext('2d').drawImage(tile,0,0);plate.sourceTile=tile;
 return true;
}

export function mountWorkflowGlass(gl,program,photos,scene,selection){
 const uniform=name=>gl.getUniformLocation(program,name);
 const a=uniform('glassPhotoA'),b=uniform('glassPhotoB'),mix=uniform('glassMix'),buffer=uniform('glassBuffer'),enabled=uniform('glassEnabled');
 const materialAlpha=uniform('glassTintAlpha');
 const textures=photos.map(()=>gl.createTexture());
 const images=[...scene.querySelectorAll('img')];
 let size='',tintAlpha=1;
 function resize(width,height){
  const sceneWidth=scene.clientWidth||width,sceneHeight=scene.clientHeight||height;
  const key=[width,height,sceneWidth,sceneHeight].join('/');
  if(key===size)return;
  size=key;
  const style=getComputedStyle(scene);
  tintAlpha=Math.round(255*parseFloat(style.getPropertyValue('--workflow-glass-alpha')))/255;
  gl.activeTexture(gl.TEXTURE1);
  for(const [i,photo] of photos.entries()){
   const tile=photo&&glassPlate(photo,images[i],scene,width,height);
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
  gl.uniform1f(mix,amount);
  gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,textures[lo]);gl.uniform1i(a,1);
  gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,textures[amount===0?lo:hi]);gl.uniform1i(b,2);
  gl.activeTexture(gl.TEXTURE0);
 }
 return {resize,bind,dispose(){textures.forEach(texture=>gl.deleteTexture(texture));}};
}

// A dialog scrollport can isolate CSS backdrop filters from its photograph.
// Blur one copy of the scene and expose it through the actual panel bounds.
export function mountWorkflowPanelGlass(scene,scroll,decoded){
 const doc=scene.ownerDocument,source=scene.querySelector('img');
 const panels=[...scroll.querySelectorAll('.round-overview,.round-panel,.round-disclosures')];
 if(!source||!panels.length||!doc.defaultView.ResizeObserver)return null;

 const svgNode=name=>doc.createElementNS('http://www.w3.org/2000/svg',name);
 const svg=svgNode('svg'),clip=svgNode('clipPath');
 svg.setAttribute('width','0');svg.setAttribute('height','0');svg.style.position='absolute';
 clip.id='workflow-panel-windows';clip.setAttribute('clipPathUnits','userSpaceOnUse');svg.append(clip);
 const windows=panels.map(panel=>{
  const rect=svgNode('rect');clip.append(rect);return {panel,rect,top:0};
 });
 // Reuse the list's decoded pixels on the first dialog paint. A fresh <img>
 // can still be awaiting decode even when its URL is already in the cache.
 let preview=null,photo;
 if(decoded){
  preview=doc.createElement('canvas');
  preview.width=Math.min(1536,doc.defaultView.innerWidth*2,decoded.w);
  preview.height=Math.max(1,Math.round(preview.width/decoded.aspect));
  preview.style.cssText=source.style.cssText;
  preview.getContext('2d').drawImage(decoded.image,decoded.x,decoded.y,decoded.w,decoded.h,0,0,preview.width,preview.height);
  photo=doc.createElement('canvas');
  if(!decoded.glass){
   photo.width=Math.min(512,preview.width);photo.height=Math.max(1,Math.round(photo.width/decoded.aspect));
   photo.style.cssText=source.style.cssText;
   photo.getContext('2d').drawImage(preview,0,0,photo.width,photo.height);
  }
  preview.className='workflow-scene-preview';scene.prepend(preview);
 }else photo=source.cloneNode(false);
 const viewport=doc.createElement('div'),light=doc.createElement('div');
 viewport.className='workflow-panel-viewport';light.className='workflow-panel-light';
 light.style.clipPath='url(#'+clip.id+')';
 const filtered=doc.createElement('div');filtered.className='workflow-panel-photo';
 filtered.toggleAttribute('data-filtered',Boolean(decoded?.glass));
 filtered.append(photo);light.append(filtered);viewport.append(light);scene.append(svg,viewport);
 let visiblePlate=null;

 function onScroll(){
  const offset=scroll.scrollTop;
  for(const item of windows)item.rect.setAttribute('y',String(item.top-offset));
 }
 function measure(){
  const origin=scene.getBoundingClientRect();
  if(!origin.width||!origin.height)return;
  if(decoded?.glass){
   // Both scenes overscan mobile browser chrome. Only transmit the pixels in
   // the visible viewport, exactly as the rail's drawing buffer does.
   const cached=plates.get(decoded.glass),width=scene.parentElement.clientWidth,height=scene.parentElement.clientHeight;
   if(!width||!height)return;
   const plate=cached?.width===width&&cached.height===height?cached.tile:glassPlate(decoded.glass,source,scene,width,height);
   if(visiblePlate!==plate){
    photo.width=plate.width;photo.height=plate.height;
    photo.style.width=width+'px';photo.style.height=height+'px';
    photo.getContext('2d').drawImage(plate,0,0);visiblePlate=plate;
   }
  }
  const offset=scroll.scrollTop;
  // Read every panel before updating the SVG clip. Interleaving them forces
  // layout again for each border during the dialog's first paint.
  const geometry=windows.map(item=>{
   const box=item.panel.getBoundingClientRect(),radius=parseFloat(getComputedStyle(item.panel).borderRadius);
   return {top:box.top-origin.top+offset,attrs:{x:box.left-origin.left,width:box.width,height:box.height,rx:radius}};
  });
  windows.forEach((item,i)=>{
   const {top,attrs}=geometry[i];
   item.top=top;
   for(const [key,value] of Object.entries({...attrs,y:top-offset}))
    item.rect.setAttribute(key,String(value));
  });
 }
 function syncPhoto(){if(photo.src!==source.src)photo.src=source.src;}
 function showLight(){if(preview||photo.naturalWidth)scroll.setAttribute('data-workflow-panel-light','');}
 const observer=new doc.defaultView.ResizeObserver(measure);
 observer.observe(scroll);observer.observe(scroll.firstElementChild);
 for(const panel of panels)observer.observe(panel);
 if(!preview){source.addEventListener('load',syncPhoto);photo.addEventListener('load',showLight);}
 scroll.addEventListener('scroll',onScroll,{passive:true});
 measure();showLight();
 return {measure,dispose(){
  observer.disconnect();scroll.removeEventListener('scroll',onScroll);
  source.removeEventListener('load',syncPhoto);photo.removeEventListener('load',showLight);
  scroll.removeAttribute('data-workflow-panel-light');preview?.remove();viewport.remove();svg.remove();
 }};
}
