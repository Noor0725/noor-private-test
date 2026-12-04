// Cache document geometry after layout changes. Scrolling only subtracts scrollY;
// it never remeasures a transformed element and feeds that motion back into itself.
export function createScrollGeometry(elements,{win=window,request=()=>{},Observer=win.ResizeObserver}={}){
 const nodes=[...new Set(elements.filter(Boolean))],cache=new Map();let dirty=true,disposed=false;
 const invalidate=()=>{dirty=true;if(!disposed)request();};
 const observer=Observer?new Observer(invalidate):null;
 for(const node of nodes)observer?.observe(node);
 win.addEventListener('resize',invalidate,{passive:true});
 function measure(scrollY=win.scrollY){
  if(!dirty||disposed)return;dirty=false;
  // Read every bound before any subscriber writes its presentation values.
  const bounds=nodes.map(node=>{
   // Layout offsets exclude animated ancestor/element transforms, including
   // the inspector's workspace recession during its closing transition.
   if(Number.isFinite(node.offsetHeight)){let top=0;
    const next=node.dataset?.chapterCoverSource?node.nextElementSibling:null;
    const anchor=next?.dataset?.chapterCoverTarget==='true'?next:node;
    for(let parent=anchor;parent;parent=parent.offsetParent)top+=parent.offsetTop;
    if(anchor!==node)top-=node.offsetHeight+Number(node.dataset.chapterCoverGap||0);
    return [node,{top,height:node.offsetHeight}];}
   const r=node.getBoundingClientRect();return [node,{top:r.top+scrollY,height:r.height}];
  });
  for(const [node,r]of bounds)cache.set(node,r);
 }
 return {measure,invalidate,rect(node,scrollY=win.scrollY){const r=cache.get(node);return r?{top:r.top-scrollY,bottom:r.top+r.height-scrollY,height:r.height}:null;},dispose(){disposed=true;observer?.disconnect();win.removeEventListener('resize',invalidate);cache.clear();}};
}
