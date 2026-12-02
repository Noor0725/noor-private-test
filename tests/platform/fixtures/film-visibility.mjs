// Deliver the same clipped rectangles as a viewport IntersectionObserver.
export function filmVisibility(entries, viewport = 800) {
 let instance;
 class Observer {
  constructor(callback) { instance = this; this.callback = callback; this.targets = new Set(); }
  observe(target) { this.targets.add(target); }
  unobserve(target) { this.targets.delete(target); }
  disconnect() { this.targets.clear(); }
 }
 const update = () => {
  if (!instance) return;
  const changes = entries.filter(entry => instance.targets.has(entry.video)).map(({video,stage}) => {
   const bounds = stage.getBoundingClientRect();
   const top = Math.max(0,bounds.top), bottom = Math.min(viewport,bounds.bottom);
   const height = Math.max(0,bottom-top);
   return {target:video,isIntersecting:height>0,intersectionRatio:height/bounds.height,intersectionRect:{top,bottom,height}};
  });
  if (changes.length) instance.callback(changes);
 };
 return {Observer,update};
}
