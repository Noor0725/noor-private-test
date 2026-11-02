// A bounded lens move, using the existing GSAP/Lenis clock. Never seek the video.
export function animateProjectOculus(section,{gsap,coarse=false}){
 const aperture=section.querySelector('.demo-media'),image=section.querySelector('.demo-parallax-media');
 if(aperture&&image&&!coarse){
  const range={trigger:section,start:'top 95%',end:'top top',scrub:true};
  gsap.fromTo(aperture,{scale:.88,force3D:true},{scale:1,force3D:true,ease:'none',scrollTrigger:{...range}});
  gsap.fromTo(image,{scale:1.22,yPercent:-2.5,force3D:true},{scale:1,yPercent:0,force3D:true,ease:'none',scrollTrigger:{...range}});
 }
 const ledger=section.querySelector('.night-project-ledger');if(!ledger)return;
 const rules=[...ledger.querySelectorAll('.night-project-columns,.night-project-row')];
 const rows=[...ledger.querySelectorAll('.night-project-row')];
 const reveal=gsap.timeline({scrollTrigger:{trigger:ledger,start:'top 96%',once:true}});
 reveal.fromTo(rules,{'--project-rule-scale':0},{'--project-rule-scale':1,duration:.5,stagger:.045,ease:'power2.out'});
 reveal.fromTo(rows,{y:14,opacity:0,force3D:true},{y:0,opacity:1,force3D:true,duration:.46,stagger:.07,ease:'power4.out',clearProps:'transform,opacity'},.22);
}
