// Only the activity background uses this independent, real-source cover.
// Native poster can disappear before iOS has presented a decoded video frame.
export function mountVideoFrameCover(video,figure){
 let disposed=false,pending=null;
 const reset=()=>{if(pending!==null)video.cancelVideoFrameCallback?.(pending);pending=null;figure.dataset.videoFrame='pending';};
 const show=()=>{pending=null;if(!disposed&&video.readyState>=2&&!video.error)figure.dataset.videoFrame='ready';};
 const ready=()=>{
  if(disposed||pending!==null||video.readyState<2)return;
  if(video.requestVideoFrameCallback)pending=video.requestVideoFrameCallback(show);
  else show();
 };
 const events={loadeddata:ready,playing:ready,seeked:ready,waiting:reset,stalled:reset,emptied:reset,error:reset};
 for(const [type,fn]of Object.entries(events))video.addEventListener(type,fn);
 reset();ready();
 return()=>{disposed=true;reset();for(const [type,fn]of Object.entries(events))video.removeEventListener(type,fn);};
}
