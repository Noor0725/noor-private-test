// Render the real project panel into a retina texture. The accessible DOM and
// GPU picking texture share the same typesetting and actual link rectangles.
function blob(canvas){return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(URL.createObjectURL(b)):reject(Error('Workflow texture encoding failed')),'image/png'));}
function inlineStyles(source,target){
 const style=getComputedStyle(source);
 for(const key of style)target.style.setProperty(key,style.getPropertyValue(key));
 [...source.children].forEach((child,i)=>inlineStyles(child,target.children[i]));
}
export async function workflowCardTexture(card,index,count,firstLinkId){
 const pickStride=Math.max(1,Math.floor(240/(count*8)));
 const bounds=card.getBoundingClientRect(),width=Math.ceil(bounds.width),height=Math.ceil(bounds.height);
 const clone=card.cloneNode(true);inlineStyles(card,clone);
 // The site's text-motion enhancer hides source text and paints glyphs with
 // pseudo-elements. Those pseudo-elements are absent from a standalone SVG.
 // Flatten its wrappers back to their source text, including after a resize
 // or reduced-motion toggle has changed when the enhancer mounts.
 for(const label of clone.querySelectorAll('.reference-text-motion-label')){
  const source=label.querySelector('.reference-text-motion-source');
  if(source)label.replaceWith(...source.childNodes);
 }
 // Keep transient focus/hover paint out of the bitmap. The live semantic
 // controls retain keyboard focus, accessible names and visible focus rings.
 for(const control of clone.querySelectorAll('button,a')){
  const label=card.ownerDocument.createElement('span');
  label.setAttribute('style',control.getAttribute('style')||'');
  Object.assign(label.style,{appearance:'none',outline:'none',outlineOffset:'0px',boxShadow:'none',transition:'none',animation:'none'});
  label.style.setProperty('-webkit-text-fill-color','currentColor');
  label.append(...control.childNodes);control.replaceWith(label);
 }
 Object.assign(clone.style,{position:'relative',left:'0',top:'0',margin:'0',transform:'none',opacity:'1',visibility:'visible',boxShadow:'none'});
 clone.querySelector('.workflow-order-mark span')?.style.setProperty('white-space','nowrap');
 clone.setAttribute('xmlns','http://www.w3.org/1999/xhtml');
 // A self-contained data SVG has no cross-origin resources and stays readable
 // by canvas in Chrome and WebKit. The normal DOM is retained as the fallback.
 const markup=`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><foreignObject width="100%" height="100%">${new XMLSerializer().serializeToString(clone)}</foreignObject></svg>`;
 const image=new Image();image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(markup);await image.decode();
 const ratio=Math.min(2,2048/Math.max(width,height));
 const canvas=document.createElement('canvas');canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
 const ctx=canvas.getContext('2d');ctx.scale(ratio,ratio);
 const cardStyle=getComputedStyle(card);ctx.beginPath();ctx.roundRect(0,0,width,height,parseFloat(cardStyle.borderRadius)||0);ctx.clip();ctx.drawImage(image,0,0,width,height);
 // WebKit's foreignObject rasterizer can omit overflow corner clipping.
 // Reapply the existing progress geometry/colors from the DOM, without restyling.
 const track=card.querySelector('.workflow-progress-track'),fill=track?.firstElementChild;
 if(track&&fill){const r=track.getBoundingClientRect(),f=fill.getBoundingClientRect(),style=getComputedStyle(track),x=r.x-bounds.x,y=r.y-bounds.y;
  ctx.fillStyle=cardStyle.backgroundColor;ctx.fillRect(x,y,r.width,r.height);
  ctx.save();ctx.beginPath();ctx.roundRect(x,y,r.width,r.height,parseFloat(style.borderRadius)||0);ctx.clip();ctx.fillStyle=style.backgroundColor;ctx.fillRect(x,y,r.width,r.height);ctx.fillStyle=getComputedStyle(fill).backgroundColor;ctx.fillRect(x,y,f.width,r.height);ctx.restore();
 }
 // Pseudo-elements are outside foreignObject serialization. Reproduce only
 // the top-edge progress light.
 const scale=width/440,progress=parseFloat(cardStyle.getPropertyValue('--workflow-progress'))||0;
 ctx.fillStyle='#e87a3d';ctx.fillRect(30*scale,0,(24+110*progress)*scale,2*scale);
 const pick=document.createElement('canvas');pick.width=width;pick.height=height;const p=pick.getContext('2d'),links=[];p.fillStyle=`rgba(255,255,255,${firstLinkId*pickStride/255})`;p.beginPath();p.roundRect(0,0,width,height,parseFloat(cardStyle.borderRadius)||0);p.fill();
 // Alpha encodes an integer ID. Replace each hit rectangle instead of blending
 // it with the whole-card hit area, which would add the two IDs together.
 const hit=link=>{if(!link)return;const id=firstLinkId+links.length,r=link.getBoundingClientRect(),x=r.left-bounds.left,y=r.top-bounds.top;p.clearRect(x,y,r.width,r.height);p.fillStyle=`rgba(255,255,255,${id*pickStride/255})`;p.fillRect(x,y,r.width,r.height);links.push({id,link});};
 hit(card.querySelector('.workflow-order-link'));hit(card.querySelector('.workflow-current-link'));
 card.querySelectorAll('.workflow-card-node').forEach(hit);
 const grain=()=>{let seed=7351;ctx.save();ctx.fillStyle='#f3e5d4';for(let n=0;n<width*height/22;n++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const x=seed%width;seed=(Math.imul(seed,1664525)+1013904223)>>>0;ctx.globalAlpha=.018;ctx.fillRect(x,seed%height,.55,.55)}ctx.restore()};grain();
 const [texture,pickImage]=await Promise.all([blob(canvas),blob(pick)]);
 // The title and stage move as live FLIP text during expansion. A second
 // raster keeps the rest of the panel identical without duplicate text ghosts.
 for(const el of clone.querySelectorAll('.workflow-order-copy h3,.workflow-order-copy h3 *,.workflow-order-status>p,.workflow-order-status>p *'))el.style.setProperty('visibility','hidden','important');
 const lift=new Image();lift.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><foreignObject width="100%" height="100%">${new XMLSerializer().serializeToString(clone)}</foreignObject></svg>`);await lift.decode();
 ctx.clearRect(0,0,width,height);ctx.drawImage(lift,0,0,width,height);ctx.fillStyle='#e87a3d';ctx.fillRect(30*scale,0,(24+110*progress)*scale,2*scale);
 grain();const liftImage=await blob(canvas);
 return {image:texture,liftImage,pickImage,links,imageSize:{width:canvas.width,height:canvas.height}};
}
