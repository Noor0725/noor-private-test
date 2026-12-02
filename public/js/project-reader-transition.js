import {chapterPreviews} from './chapter-previews.js';

// Both readers use the project photograph while the full-resolution image decodes.
export function projectPhotoURL(image){
 if(!image)return '';
 const url=image.dataset.chapterSrc||image.currentSrc||image.src;
 if(!url)return '';
 if(image.complete&&image.naturalWidth&&(!image.dataset.chapterSrc||image.getAttribute('src')===image.dataset.chapterSrc))return image.currentSrc||image.src;
 const key=new URL(url,image.ownerDocument.baseURI).pathname.replace(/^\/assets\/(?:v-[a-f\d]+\/)?/,'');
 const preview=chapterPreviews[key];
 return preview?'data:image/webp;base64,'+preview[2]:image.currentSrc||image.src;
}

// Older browsers can fade the visible text and panels over the same photograph.
// The copies carry their measured appearance, without IDs or interactive controls.
function copyForeground(doc,source){
 const rect=source.getBoundingClientRect();
 const clone=source.cloneNode(true);
 const nodes=[source,...source.querySelectorAll('*')],copies=[clone,...clone.querySelectorAll('*')];
 for(let i=0;i<nodes.length;i++){
  const style=doc.defaultView.getComputedStyle(nodes[i]);
  const css=Array.from(style,name=>name+':'+style.getPropertyValue(name)).join(';');
  copies[i].removeAttribute('id');copies[i].style.cssText=css;
 }
 Object.assign(clone.style,{position:'absolute',top:rect.top+'px',left:rect.left+'px',width:rect.width+'px',height:rect.height+'px',margin:'0',transform:'none'});
 return clone;
}

export function mountProjectReaderTransition(doc){
 const html=doc.documentElement,win=doc.defaultView;
 let current=null;
 function cancel(){
  if(!current)return;
  current.transition?.skipTransition();current.animations.forEach(animation=>animation.cancel());
  current.cover?.remove();current=null;
  delete html.dataset.projectFade;html.style.removeProperty('--project-transition-photo');
 }
 async function run({id,returning,commit}){
  cancel();
  const job={animations:[]};current=job;
  const row=doc.querySelector('#chapter-projects .bt-home-bg img[data-bg-project="'+CSS.escape(id)+'"]');
  const image=returning?doc.querySelector('#detail-page .round-scene img'):row;
  const url=projectPhotoURL(image),photo=url?'url('+JSON.stringify(url)+')':'';
  const duration=returning?220:300;
  if(photo)html.style.setProperty('--project-transition-photo',photo);
  html.dataset.projectFade=returning?'return':'enter';
  let committed=false;
  const update=()=>{
   if(current!==job||committed)return false;
   committed=true;return commit(photo);
  };
  try{
   if(html.dataset.reducedMotion==='true'||win.matchMedia('(prefers-reduced-motion:reduce)').matches){await update();return;}
   if(doc.startViewTransition){
    job.transition=doc.startViewTransition(update);
    // Rapid history traversal can skip a visual snapshot while the route still commits.
    job.transition.ready.catch(()=>{});
    await job.transition.finished;
   }else{
    const cover=doc.createElement('div');cover.className='project-photo-transition';cover.inert=true;cover.setAttribute('aria-hidden','true');
    const selectors=returning?'#detail-page .round-project > :not(.round-scene)':'#chapter-projects .demo-heading,#chapter-projects .bt-home';
    for(const el of doc.querySelectorAll(selectors)){
     const rect=el.getBoundingClientRect();
     if(rect.bottom>0&&rect.top<win.innerHeight)cover.append(copyForeground(doc,el));
    }
    doc.body.append(cover);job.cover=cover;
    await update();if(current!==job)return;
    const timing={duration,easing:'cubic-bezier(.2,0,0,1)',fill:'both'};
    job.animations.push(cover.animate([{opacity:1},{opacity:0}],timing));
    const targets=returning?'#chapter-projects .demo-heading,#chapter-projects .bt-home':'#detail-page .round-project > :not(.round-scene)';
    for(const el of doc.querySelectorAll(targets))job.animations.push(el.animate([{opacity:0},{opacity:1}],timing));
    await Promise.allSettled(job.animations.map(animation=>animation.finished));
   }
  }catch(error){
   if(current===job&&!committed)await update();
   else if(current===job)throw error;
  }finally{if(current===job)cancel();}
 }
 return {run,cancel,get busy(){return current!==null;}};
}
