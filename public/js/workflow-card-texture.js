// Render the real project panel into a retina texture. The accessible DOM and
// GPU mesh share the same typography, dimensions and rounded silhouette.
function blob(canvas){return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(URL.createObjectURL(b)):reject(Error('Workflow texture encoding failed')),'image/png'));}
async function inlineStyles(source, target, sliceWork) {
 const elements = [source, ...source.querySelectorAll('*')];
 const copies = [target, ...target.querySelectorAll('*')];
 let sliceStart = performance.now();
 for (const [index, element] of elements.entries()) {
  const style = getComputedStyle(element), copy = copies[index].style;
  for (const key of style) copy.setProperty(key, style.getPropertyValue(key));
  if (sliceWork && performance.now() - sliceStart >= 3) {
   await new Promise(requestAnimationFrame);
   sliceStart = performance.now();
  }
 }
}
export async function workflowCardTexture(card, sliceWork=false){
 const bounds=card.getBoundingClientRect(),width=Math.ceil(bounds.width),height=Math.ceil(bounds.height);
 const clone=card.cloneNode(true);
 await inlineStyles(card,clone,sliceWork);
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
 clone.setAttribute('xmlns','http://www.w3.org/1999/xhtml');
 // A self-contained data SVG has no cross-origin resources and stays readable
 // by canvas in Chrome and WebKit. The normal DOM is retained as the fallback.
 const markup=`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><foreignObject width="100%" height="100%">${new XMLSerializer().serializeToString(clone)}</foreignObject></svg>`;
 const image=new Image();image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(markup);await image.decode();
 const ratio=Math.min(2,2048/Math.max(width,height));
 const canvas=document.createElement('canvas');canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
 const ctx=canvas.getContext('2d');ctx.scale(ratio,ratio);
 const cardStyle=getComputedStyle(card);ctx.beginPath();ctx.roundRect(0,0,width,height,parseFloat(cardStyle.borderRadius)||0);ctx.clip();
 ctx.drawImage(image,0,0,width,height);
 return {image:await blob(canvas),imageSize:{width:canvas.width,height:canvas.height}};
}
