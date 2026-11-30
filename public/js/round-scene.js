const palettes=new Map();

export function sceneTone(pixels){
 const totals=[0,0,0];
 let weightSum=0;
 for(let i=0;i<pixels.length;i+=4){
  const r=pixels[i],g=pixels[i+1],b=pixels[i+2],a=pixels[i+3];
  const light=.2126*r+.7152*g+.0722*b;
  if(a<128||light<20||light>238)continue;
  // Prefer colored midtones so a black margin or white highlight cannot
  // overwhelm the palette of the scene.
  const chroma=Math.max(r,g,b)-Math.min(r,g,b);
  const weight=.2+(chroma/100)**2;
  totals[0]+=r*weight;totals[1]+=g*weight;totals[2]+=b*weight;
  weightSum+=weight;
 }
 return weightSum?totals.map(value=>Math.round(value/weightSum)).join(' '):'';
}

export function mountRoundScene(surface,image){
 if(!image)return()=>{};
 const apply=()=>{
  if(!image.naturalWidth)return;
  const key=image.currentSrc||image.src;
  if(!palettes.has(key)){
   const canvas=image.ownerDocument.createElement('canvas');
   canvas.width=36;canvas.height=36;
   const ctx=canvas.getContext('2d',{willReadFrequently:true});
   try{
    ctx.drawImage(image,0,0,36,36);
    palettes.set(key,sceneTone(ctx.getImageData(0,0,36,36).data));
   }catch{
    // A custom cross-origin image may be viewable but disallow pixel reads.
    palettes.set(key,'');
   }
  }
  const tone=palettes.get(key);
  if(tone)surface.style.setProperty('--round-scene-rgb',tone);
 };
 const fallback=()=>{
  const src=image.dataset.sceneFallback;
  if(src&&image.getAttribute('src')!==src)image.src=src;
 };
 image.addEventListener('load',apply);
 image.addEventListener('error',fallback);
 if(image.complete){if(image.naturalWidth)apply();else fallback();}
 return()=>{
  image.removeEventListener('load',apply);
  image.removeEventListener('error',fallback);
  surface.style.removeProperty('--round-scene-rgb');
 };
}
