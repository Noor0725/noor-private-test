// Same tone, saturation, gradient stops and luminance mapping as the approved interactive preview.
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const mix=(a,b,t)=>a+(b-a)*t;
const stops=[[0,[128,158,142]],[.22,[125,160,145]],[.35,[132,154,164]],[.45,[132,162,191]],[.60,[141,163,194]],[.72,[148,150,183]],[.79,[153,140,178]],[.87,[160,132,156]],[.93,[168,117,132]],[1,[169,115,129]]];
function hue(t){for(let i=1;i<stops.length;i++)if(t<=stops[i][0]){const [x,a]=stops[i-1],[y,b]=stops[i];const k=(t-x)/(y-x);return a.map((v,j)=>mix(v,b[j],k));}return stops.at(-1)[1];}
export async function sourceImage(src){const img=new Image();img.src=src;await img.decode();return img;}
export async function texture(source,style){
 const c=document.createElement('canvas');c.width=source.naturalWidth;c.height=source.naturalHeight;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(source,0,0);
 const data=ctx.getImageData(0,0,c.width,c.height),d=data.data;
 for(let y=0;y<c.height;y++){const g=hue(clamp((y/c.height-.10)/.88));
 for(let x=0;x<c.width;x++){const i=(y*c.width+x)*4;if(!d[i+3])continue;const r=d[i],k=d[i+1],b=d[i+2],l=.2126*r+.7152*k+.0722*b;
 const warm=clamp((r-b+12)/72)*(.48+.52*(1-x/c.width));
 const h=style===0?[mix(166,205,warm),mix(177,181,warm),mix(188,151,warm)]:g;
 const gray=.2126*h[0]+.7152*h[1]+.0722*h[2];
 const chroma=(style===0?.72:.82)*(1-.47*clamp((l-206)/49));
 for(let j=0;j<3;j++)d[i+j]=Math.round(clamp(l+(h[j]-gray)*chroma,0,255));
 }}
 ctx.putImageData(data,0,0);
 return sourceImage(c.toDataURL('image/png'));
}
