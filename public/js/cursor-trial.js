import {VortexRenderer} from './vortex-renderer.js';
import {sourceImage,texture} from './cursor-palettes.js';
const KEY='noor.cursor-trial.v1',root=document.documentElement;
const finePointer=matchMedia('(hover:hover) and (pointer:fine)'),reducedMotion=matchMedia('(prefers-reduced-motion:reduce)');
// Historical 'silver' was the retired green variant. It now follows the new default.
const DEFAULT='color';
const normalize=value=>value==='system'?'system':value==='champagne'?'champagne':DEFAULT;
const paletteName={color:'低饱和彩色',champagne:'冷银 × 香槟金'};
const previewImages=new WeakMap(),paletteCache=new Map();
let sourcePromise=null,rendererPalette=null;
function getTexture(kind){
 if(!sourcePromise)sourcePromise=sourceImage(new URL('/assets/cursors/locked-vortex-96-v1.png',import.meta.url).href).then(original=>{if(original.naturalWidth!==96||original.naturalHeight!==83)throw new Error('Unexpected source dimensions');return original;}).catch(error=>{sourcePromise=null;throw error;});
 if(!paletteCache.has(kind))paletteCache.set(kind,sourcePromise.then(original=>texture(original,kind==='champagne'?0:1)).catch(error=>{paletteCache.delete(kind);throw error;}));
 return paletteCache.get(kind);
}
let preference=DEFAULT,renderer=null,loading=null,fault='',saveFailed=false,focused=document.hasFocus(),nativeDrag=false,lastPoint=null,inside=false,keyboard=false,pressed=false,scrollFrame=0;
try{preference=normalize(localStorage.getItem(KEY))}catch{saveFailed=true}
const eligible=()=>preference!=='system'&&rendererPalette===preference&&renderer&&!fault&&finePointer.matches&&!reducedMotion.matches&&root.dataset.reducedMotion!=='true'&&focused&&document.hasFocus()&&!document.hidden;
const nativeTarget=target=>!(target instanceof Element)||!!target.closest('input,textarea,select,option,dialog,iframe,object,embed,[contenteditable]:not([contenteditable=false]),[draggable=true],[data-native-cursor],:disabled,[aria-disabled=true],[aria-busy=true]');
function deactivate(){delete root.dataset.noorCursor;renderer?.stop()}
function statusText(){
 if(preference==='system')return saveFailed?'当前为系统指针；本次选择无法持久保存。':'当前为系统指针。可随时切换漩涡配色。';
 if(fault)return fault;
 if(!finePointer.matches)return '偏好已保留；触屏及非精细指针设备使用系统指针。';
 if(reducedMotion.matches||root.dataset.reducedMotion==='true')return '偏好已保留；减少动态效果开启时使用系统指针。';
 if(!renderer||rendererPalette!==preference)return '正在载入指针配色；准备完成前使用系统指针。';
 return '当前：'+paletteName[preference]+'。移动或拖动时直接显示饱满漏斗与细颗粒，并带短促同色拖尾；最后一次移动后约 0.4 秒平滑恢复静止形态，仅点击播放 1.5 秒的展开、聚合动画。滚动时仍保留。输入、选字、原生拖放和弹窗使用系统指针。'+(saveFailed?' 本地存储不可用，刷新后可能恢复原选择。':'');
}
function renderPreviews(){
 document.querySelectorAll('[data-cursor-palette-preview]').forEach(node=>{
  if(node.closest('[hidden],[aria-hidden=true]'))return;
  const kind=node.dataset.cursorPalettePreview;
  if(!Object.hasOwn(paletteName,kind)||previewImages.get(node)===kind)return;
  previewImages.set(node,kind);
  void getTexture(kind).then(image=>{if(node.isConnected&&node.dataset.cursorPalettePreview===kind){node.src=image.src;node.hidden=false;}}).catch(()=>{previewImages.delete(node);});
 });
}
function renderPreference(){renderPreviews();if(!eligible())deactivate();const select=document.getElementById('cursor-style');if(select&&select.value!==preference)select.value=preference;document.querySelectorAll('[data-setting-choice="cursor-style"]').forEach(radio=>{radio.checked=radio.value===preference;});const status=document.getElementById('cursor-status'),text=statusText();if(status&&status.textContent!==text)status.textContent=text}
function safeFallback(){fault='动态指针暂不可用，已恢复系统指针。可切换配色后重新试用。';deactivate();renderer?.destroy();renderer=null;rendererPalette=null;renderPreference()}
function showAtPoint(moving=false){
 if(!lastPoint||!inside||keyboard||nativeDrag||!eligible()||document.querySelector('dialog[open]')||!window.getSelection()?.isCollapsed||nativeTarget(document.elementFromPoint(lastPoint.x,lastPoint.y))){deactivate();return}
 try{if(moving)renderer.move(lastPoint.x,lastPoint.y,performance.now(),pressed);else renderer.place(lastPoint.x,lastPoint.y);root.dataset.noorCursor='vortex'}catch{safeFallback()}
}
function queuePositionCheck(){if(!scrollFrame)scrollFrame=requestAnimationFrame(()=>{scrollFrame=0;showAtPoint()})}
async function prepare(){
 const requested=preference;
 if(requested==='system'||rendererPalette===requested||loading===requested)return;
 loading=requested;
 try {
  const image=await getTexture(requested);
  if(loading!==requested||preference!==requested)return;
  renderer?.destroy();renderer=null;rendererPalette=null;
  renderer=new VortexRenderer(image,safeFallback);rendererPalette=requested;
 }catch {
  if(loading===requested&&preference===requested)safeFallback();
 }finally {
  if(loading===requested)loading=null;
  renderPreference();showAtPoint();
 }
}
function refresh(){
 renderPreference();
 if(preference!=='system'&&finePointer.matches&&!reducedMotion.matches&&root.dataset.reducedMotion!=='true'&&!fault&&rendererPalette!==preference)void prepare();
 else showAtPoint();
}
function choose(value){preference=normalize(value);fault='';saveFailed=false;deactivate();try{localStorage.setItem(KEY,preference)}catch{saveFailed=true}refresh()}
function remember(event){if(typeof event.buttons==='number')pressed=event.buttons!==0;lastPoint={x:event.clientX,y:event.clientY};inside=true;keyboard=false}
document.addEventListener('pointermove',event=>{if(event.pointerType!=='mouse'){inside=false;lastPoint=null;deactivate();return}remember(event);showAtPoint(true)},{passive:true});
document.addEventListener('pointerover',event=>{if(event.pointerType==='mouse'){remember(event);showAtPoint()}else{inside=false;lastPoint=null;deactivate()}},{passive:true});
document.addEventListener('pointerout',event=>{if(!event.relatedTarget){inside=false;deactivate()}},{passive:true});
document.addEventListener('pointerdown',event=>{if(event.pointerType!=='mouse'){inside=false;lastPoint=null;deactivate();return}remember(event);showAtPoint();if(root.dataset.noorCursor)renderer.gather()},{passive:true});
window.addEventListener('pointerup',()=>{pressed=false;nativeDrag=false;showAtPoint()});
window.addEventListener('pointercancel',event=>{nativeDrag=false;if(event.pointerType==='mouse')showAtPoint();else{inside=false;deactivate()}});
document.addEventListener('dragstart',()=>{nativeDrag=true;deactivate()});document.addEventListener('dragend',()=>{nativeDrag=false;queuePositionCheck()});
document.addEventListener('keydown',()=>{keyboard=true;deactivate()});
document.addEventListener('selectionchange',()=>{if(!window.getSelection()?.isCollapsed)deactivate()});
// Trackpad wheel/scroll are mouse input, not touch. Re-hit-test under the stationary
// pointer as content scrolls; do not cancel the renderer or prevent native gestures.
document.addEventListener('wheel',event=>{if(finePointer.matches){remember(event);queuePositionCheck()}},{passive:true});
document.addEventListener('scroll',queuePositionCheck,{capture:true,passive:true});
document.addEventListener('change',event=>{if(event.target?.id==='cursor-style')choose(event.target.value)});
document.addEventListener('click',event=>{if(event.target instanceof Element&&event.target.closest('#cursor-reset'))choose('system')});
window.addEventListener('storage',event=>{if(event.key===KEY||event.key===null){try{preference=normalize(localStorage.getItem(KEY));saveFailed=false}catch{preference=DEFAULT;saveFailed=true}fault='';refresh()}});
window.addEventListener('focus',()=>{focused=true;refresh()});window.addEventListener('blur',()=>{focused=false;nativeDrag=false;deactivate()});document.addEventListener('visibilitychange',refresh);
window.addEventListener('pagehide',deactivate);window.addEventListener('pageshow',refresh);window.addEventListener('hashchange',()=>{renderPreference();queuePositionCheck()});window.addEventListener('resize',()=>{renderer?.resize();queuePositionCheck()});
finePointer.addEventListener('change',refresh);reducedMotion.addEventListener('change',refresh);
new MutationObserver(()=>{renderPreference();queuePositionCheck()}).observe(document.getElementById('route-view'),{childList:true,subtree:true});new MutationObserver(refresh).observe(root,{attributes:true,attributeFilter:['data-reduced-motion']});new MutationObserver(queuePositionCheck).observe(document.getElementById('detail-dialog'),{attributes:true,attributeFilter:['open']});
refresh();
