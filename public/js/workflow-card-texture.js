import {chapterFonts} from './chapter-assets.js';

// The semantic card supplies final CSS layout and accessibility. Its measured
// lines and boxes are painted once, at device resolution, for the folding mesh.
export async function workflowCardFonts(doc) {
 await chapterFonts();
 await Promise.all([400,700].map(weight=>doc.fonts.load(weight+' 12px "JetBrains Mono"','ROUND 0123456789 TXT ×')));
 await doc.fonts.ready;
}

function rounded(ctx,x,y,width,height,radius,fill,stroke,line=0) {
 ctx.beginPath();
 ctx.roundRect(x+line/2,y+line/2,width-line,height-line,Math.max(0,radius-line/2));
 ctx.fillStyle=fill;ctx.fill();
 if(line){ctx.strokeStyle=stroke;ctx.lineWidth=line;ctx.stroke();}
}

function paintText(ctx,node,origin) {
 const el=node.parentElement,style=getComputedStyle(el),bounds=el.getBoundingClientRect();
 const value=node.data,range=node.ownerDocument.createRange();
 if(!value.trim()||!bounds.width)return;
 ctx.font=style.fontStyle+' '+style.fontWeight+' '+style.fontSize+' '+style.fontFamily;
 ctx.letterSpacing=style.letterSpacing==='normal'?'0px':style.letterSpacing;
 ctx.fillStyle=style.color;
 const metrics=ctx.measureText('Mg');
 const ascent=metrics.fontBoundingBoxAscent??metrics.actualBoundingBoxAscent;
 const descent=metrics.fontBoundingBoxDescent??metrics.actualBoundingBoxDescent;
 const lineHeight=parseFloat(style.lineHeight)||parseFloat(style.fontSize)*1.4;
 // Range supplies the browser's actual line breaks, including mixed CJK/Latin.
 const rects=(from,to)=>{range.setStart(node,from);range.setEnd(node,to);return range.getClientRects();};
 let from=0;
 while(from<value.length) {
  const remaining=rects(from,value.length);
  if(!remaining.length)break;
  const first=remaining[0];
  if(first.top+first.height/2>=bounds.bottom+1)break;
  let end=value.length;
  if(remaining[remaining.length-1].top-first.top>lineHeight/2) {
   let low=from+1,high=end;
   while(low<high) {
    const mid=Math.ceil((low+high)/2),parts=rects(from,mid);
    if(parts.length&&parts[parts.length-1].top-first.top>lineHeight/2)high=mid-1;
    else low=mid;
   }
   end=low;
  }
  let line=value.slice(from,end).replace(/\s+/gu,' ').trimEnd();
  const right=bounds.right-parseFloat(style.paddingRight)-parseFloat(style.borderRightWidth);
  const available=right-first.left;
  const clipped=style.textOverflow==='ellipsis'&&ctx.measureText(line).width>available+.5;
  const lastVisible=end<value.length&&first.top+first.height/2+lineHeight>=bounds.bottom+1;
  if(clipped||lastVisible) {
   const glyphs=Array.from(line);
   while(glyphs.length&&ctx.measureText(glyphs.join('')+'…').width>available)glyphs.pop();
   line=glyphs.join('')+'…';
  }
  const baseline=first.top-origin.top+(first.height+ascent-descent)/2;
  ctx.fillText(line,first.left-origin.left,baseline);
  if(lastVisible)break;
  from=end;
 }
}

export function workflowCardTexture(card,ratio) {
 const origin=card.getBoundingClientRect(),{width,height}=origin,style=getComputedStyle(card);
 const canvas=card.ownerDocument.createElement('canvas');
 canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
 const ctx=canvas.getContext('2d');
 ctx.scale(canvas.width/width,canvas.height/height);
 const radius=parseFloat(style.borderRadius);
 ctx.beginPath();ctx.roundRect(0,0,width,height,radius);ctx.clip();
 // The two gradients use the semantic card's palette and CSS gradient geometry.
 const rad=145*Math.PI/180,dx=Math.sin(rad),dy=-Math.cos(rad);
 const length=Math.abs(width*dx)+Math.abs(height*dy);
 const base=ctx.createLinearGradient((width-dx*length)/2,(height-dy*length)/2,(width+dx*length)/2,(height+dy*length)/2);
 base.addColorStop(0,style.getPropertyValue('--card-top'));base.addColorStop(.76,style.getPropertyValue('--card-bottom'));
 ctx.fillStyle=base;ctx.fillRect(0,0,width,height);
 ctx.save();ctx.scale(width,height);
 const glow=ctx.createRadialGradient(1,0,0,1,0,Math.SQRT2*.65);
 glow.addColorStop(0,style.getPropertyValue('--card-glow'));glow.addColorStop(1,'transparent');
 ctx.fillStyle=glow;ctx.fillRect(0,0,1,1);ctx.restore();
 const edge=parseFloat(style.borderTopWidth);
 ctx.lineWidth=edge;ctx.strokeStyle=style.borderTopColor;
 ctx.beginPath();ctx.roundRect(edge/2,edge/2,width-edge,height-edge,radius-edge/2);ctx.stroke();
 for(const el of card.querySelectorAll('.workflow-card-phase,.workflow-card-phase i,.workflow-card-tags span,.workflow-step-track')) {
  const box=el.getBoundingClientRect(),s=getComputedStyle(el);
  rounded(ctx,box.x-origin.x,box.y-origin.y,box.width,box.height,parseFloat(s.borderRadius),s.backgroundColor,s.borderTopColor,parseFloat(s.borderTopWidth));
 }
 const action=card.querySelector('.workflow-card-action'),box=action.getBoundingClientRect(),separator=getComputedStyle(action);
 ctx.fillStyle=separator.borderTopColor;ctx.fillRect(box.x-origin.x,box.y-origin.y,box.width,parseFloat(separator.borderTopWidth));
 const walker=card.ownerDocument.createTreeWalker(card,NodeFilter.SHOW_TEXT);
 for(let node=walker.nextNode();node;node=walker.nextNode())paintText(ctx,node,origin);
 return {image:canvas,imageSize:{width:canvas.width,height:canvas.height}};
}
