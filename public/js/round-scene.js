const palettes=new Map();
const sampleSize=36;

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

// Retain a tiny luminance map alongside the historical chroma-weighted tone.
// The list can then read the strip behind the text without another canvas read.
export function projectSceneSample(image){
 if(!image?.naturalWidth)return null;
 const key=image.currentSrc||image.src;
 if(palettes.has(key))return palettes.get(key);
 const canvas=image.ownerDocument.createElement('canvas');
 canvas.width=canvas.height=sampleSize;
 let sample=null;
 try{
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(image,0,0,sampleSize,sampleSize);
  const pixels=ctx.getImageData(0,0,sampleSize,sampleSize).data;
  const light=new Float32Array(sampleSize*sampleSize);
  let total=0;
  for(let i=0;i<light.length;i++){
   const offset=i*4;
   light[i]=(.2126*pixels[offset]+.7152*pixels[offset+1]+.0722*pixels[offset+2])/255;
   total+=light[i];
  }
  const mean=total/light.length;
  const gray=Math.round(mean*255);
  sample={tone:sceneTone(pixels)||[gray,gray,gray].join(' '),mean,light};
 }catch{/* Remote photographs without CORS use the neutral glass. */}
 palettes.set(key,sample);
 return sample;
}

export function projectStripLight(sample,image,strip){
 // Project photos use object-fit:cover, horizontally centered and top aligned.
 const box=image.getBoundingClientRect();
 const scale=Math.max(box.width/image.naturalWidth,box.height/image.naturalHeight);
 if(!scale)return sample.mean;
 const width=image.naturalWidth*scale,height=image.naturalHeight*scale;
 const left=box.left+(box.width-width)/2;
 const index=value=>Math.max(0,Math.min(sampleSize-1,Math.floor(value*sampleSize)));
 const x0=index((strip.left-left)/width),x1=index((strip.right-left)/width);
 const y0=index((strip.top-box.top)/height),y1=index((strip.bottom-box.top)/height);
 let total=0;
 for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)total+=sample.light[y*sampleSize+x];
 return total/((x1-x0+1)*(y1-y0+1));
}

// These shipped photos use the same canvas sampler as the list. Seeding the
// full-size photo's palette avoids a different intermediate thumbnail palette.
const projectPalettes={
 'clean-01.png':['100 63 48','0.780'],
 'clean-02.jpg':['133 60 31','0.771'],
 'clean-03.jpg':['165 93 47','0.809'],
 'clean-04.png':['25 30 34','0.771'],
 'clean-05.png':['78 107 140','0.815'],
 'clean-06.png':['104 59 23','0.785'],
 'clean-07.jpg':['105 106 107','0.812'],
 'clean-08.png':['79 113 125','0.813'],
 'clean-09.png':['132 119 97','0.830'],
 '10.jpg':['162 120 95','0.843'],
 'clean-11.png':['137 91 63','0.796'],
 'clean-12.png':['49 70 162','0.793'],
 'clean-13.jpg':['105 109 112','0.827'],
 'scene-02.jpg':['107 93 83','0.794'],
 '14.jpg':['82 63 43','0.778'],
 'scene-03.jpg':['151 97 74','0.801']
};

export function projectScenePalette(src){
 const name=/\/projects\/revelation\/([^/]+)$/.exec(src)?.[1];
 if(!Object.hasOwn(projectPalettes,name))return null;
 const [rgb,opacity]=projectPalettes[name];
 return {rgb,opacity};
}

export function applyRoundPalette(surface,{rgb,opacity}){
 surface.style.setProperty('--round-scene-rgb',rgb);
 surface.style.setProperty('--round-panel-opacity',opacity);
}

export function mountRoundScene(surface,image){
 if(!image)return()=>{};
 const apply=()=>{
  const sample=projectSceneSample(image);
  if(!sample)return;
  applyRoundPalette(surface,{rgb:sample.tone,opacity:(0.76+sample.mean*.16).toFixed(3)});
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
  surface.style.removeProperty('--round-scene-rgb');surface.style.removeProperty('--round-panel-opacity');
 };
}
