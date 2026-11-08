// All subscribers read geometry before this clock frame applies presentation.
// Initial mounts outside a shared frame still flush immediately.
let frameWrites=null;
export function withMotionStyleFrame(read){
 if(frameWrites)return read();
 frameWrites=[];
 try{return read();}
 finally{
  const writes=frameWrites;frameWrites=null;
  for(const [element,name,value] of writes)element.style.setProperty(name,value);
 }
}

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
   flush(){
    const writes=pending.splice(0);
    if(frameWrites)frameWrites.push(...writes);
    else for(const [element,name,value] of writes)element.style.setProperty(name,value);
   }
  };
 };
}
