// Gather geometry before changing styles, and avoid reapplying identical values.
// Each mount owns its cache; detached/recreated chapters receive fresh values.
export function createMotionStyleBatch(){
 const values=new WeakMap();
 return ()=>{
  const pending=[];
  return {
   set(element,name,value){
    let map=values.get(element);
    if(!map){map=new Map();values.set(element,map);}
    if(map.get(name)===value)return;
    map.set(name,value);pending.push([element,name,value]);
   },
   flush(){for(const [element,name,value] of pending)element.style.setProperty(name,value);}
  };
 };
}
