// One existing scroll clock, one chapter-scoped pointer handler. No video seeking.
export function mountWorkflowGallery(root,clock,{gsap,ScrollTrigger}){
 const canvas=root.querySelector('.workflow-gallery-canvas');if(!canvas)return()=>{};
 const section=canvas.closest('.stream-layout-workflows'),scenes=[...canvas.querySelectorAll('.workflow-scene')];
 const reduced=matchMedia('(prefers-reduced-motion: reduce)'),coarse=matchMedia('(pointer: coarse)');
 let context,visible=false,dead=false,targetX=0,targetY=0,x=0,y=0;
 const quiet=()=>reduced.matches||coarse.matches||document.documentElement.dataset.reducedMotion==='true';
 function configure(){context?.revert();targetX=targetY=x=y=0;canvas.dataset.visible=String(visible&&!quiet());
  for(const scene of scenes){scene.style.removeProperty('--pointer-x');scene.style.removeProperty('--pointer-y');scene.style.removeProperty('--tilt-x');scene.style.removeProperty('--tilt-y');}
  context=gsap.context(()=>{if(quiet())return;
   scenes.forEach((scene,index)=>{
    const depth=Number(scene.dataset.depth),content=scene.querySelector('.workflow-scene-content'),grid=scene.querySelector('.workflow-reveal-grid');
    gsap.fromTo(scene,{y:-depth*60,rotation:0},{y:depth*60,rotation:0,ease:'none',scrollTrigger:{trigger:section,start:'top bottom',end:'bottom top',scrub:true}});
    gsap.fromTo(content,{scale:1.25},{scale:1.05,duration:1.15,ease:'power2.out',delay:index*.12,scrollTrigger:{trigger:section,start:'top 82%',once:true}});
    gsap.set(grid,{visibility:'visible'});
    gsap.to([...grid.children],{scaleY:0,opacity:0,yPercent:-24,stagger:{each:.025,from:'random'},duration:.65,ease:'power2.inOut',delay:index*.12,scrollTrigger:{trigger:section,start:'top 82%',once:true}});
   });
  },canvas);clock.request();
 }
 function move(e){if(!visible||quiet()||e.target.closest('video'))return;const r=canvas.getBoundingClientRect();targetX=(e.clientX-r.left)/r.width-.5;targetY=(e.clientY-r.top)/r.height-.5;clock.request();}
 function leave(){targetX=targetY=0;clock.request();}
 const stop=clock.subscribe(()=>{if(dead||!visible||quiet())return;const dx=targetX-x,dy=targetY-y;if(Math.abs(dx)+Math.abs(dy)<.001)return;x+=dx*.15;y+=dy*.15;
  for(const scene of scenes){const depth=Number(scene.dataset.depth);scene.style.setProperty('--pointer-x',`${(-x*depth*130).toFixed(2)}px`);scene.style.setProperty('--pointer-y',`${(-y*depth*90).toFixed(2)}px`);scene.style.setProperty('--tilt-x',`${(y*depth*14).toFixed(2)}deg`);scene.style.setProperty('--tilt-y',`${(-x*depth*14).toFixed(2)}deg`);}clock.request();
 });
 const observer=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;canvas.dataset.visible=String(visible&&!quiet());if(!visible)leave();},{threshold:0});observer.observe(canvas);
 const prefs=new MutationObserver(configure);prefs.observe(document.documentElement,{attributes:true,attributeFilter:['data-reduced-motion']});
 canvas.addEventListener('pointermove',move,{passive:true});canvas.addEventListener('pointerleave',leave);reduced.addEventListener('change',configure);coarse.addEventListener('change',configure);configure();
 return()=>{dead=true;stop();context?.revert();observer.disconnect();prefs.disconnect();canvas.removeEventListener('pointermove',move);canvas.removeEventListener('pointerleave',leave);reduced.removeEventListener('change',configure);coarse.removeEventListener('change',configure);};
}
