// The cover also receives gestures before the inbox module finishes loading.
export function coverGestures(button){
 let origin=null;
 const down=event=>{if(event.isPrimary&&event.button===0)origin={y:event.clientY,x:event.clientX};};
 const cancel=()=>{origin=null;};
 const up=event=>{
  if(origin&&event.clientY-origin.y>42&&Math.abs(event.clientX-origin.x)<event.clientY-origin.y){
   event.preventDefault();button.click();
  }
  cancel();
 };
 const wheel=event=>{if(event.deltaY>8){event.preventDefault();button.click();}};
 button.addEventListener('pointerdown',down);button.addEventListener('pointerup',up);
 button.addEventListener('pointercancel',cancel);button.addEventListener('wheel',wheel,{passive:false});
 return ()=>{button.removeEventListener('pointerdown',down);button.removeEventListener('pointerup',up);
  button.removeEventListener('pointercancel',cancel);button.removeEventListener('wheel',wheel);};
}
