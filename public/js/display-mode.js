export const DISPLAY_MODE_KEY='noor.display-mode.v1';
// Explicit URLs are independent per tab; old URLs retain the saved preference.
export function readDisplayMode(storage){try{if(typeof location!=='undefined'&&location.href){const mode=new URL(location.href).searchParams.get('display');if(['static','dynamic'].includes(mode))return mode;}}catch{}try{return (storage??globalThis.localStorage).getItem(DISPLAY_MODE_KEY)==='dynamic'?'dynamic':'static';}catch{return 'static';}}
export function saveDisplayMode(value,storage){if(!['static','dynamic'].includes(value))throw Error('请选择静态或动态');(storage??globalThis.localStorage).setItem(DISPLAY_MODE_KEY,value);return value;}
export function navigateDisplayMode(value,hash){if(!['static','dynamic'].includes(value))throw Error('请选择静态或动态');const target=new URL(location.href);target.searchParams.set('display',value);if(hash)target.hash=hash;location.assign(target.href);}
export function displayModeSetting(){return `<div class="setting-row"><div><label for="display-mode"><strong>静态 / 动态</strong></label><p>同一内容与功能。动态将九章串成连续画面，滚动改变图片与卡片表面的层次；当前入口记住显示方式，两种入口共用同一工作区。</p><p id="display-mode-status" role="status">连续九章 · 可随时切回静态显示。</p><a class="outline-button" href="#/agents">查看智能体卡片 →</a></div><select id="display-mode"><option value="static">静态</option><option value="dynamic">动态</option></select></div>`;}
let cleanup=()=>{};
export function mountDisplayMode(onChange=()=>{}){
 cleanup();const root=document.documentElement,select=document.querySelector('#display-mode');
 const apply=()=>{const mode=readDisplayMode();root.dataset.displayMode=mode;if(select)select.value=mode;return mode;};
 const change=()=>{const desired=select.value;apply();try{navigateDisplayMode(desired);}catch{const status=document.querySelector('#display-mode-status');if(status)status.textContent='无法切换，请检查浏览器设置后重试。';}};
 const storage=e=>{if((e.key===DISPLAY_MODE_KEY||e.key===null)&&!['static','dynamic'].includes(new URL(location.href).searchParams.get('display'))){if(readDisplayMode()!==root.dataset.displayMode)location.reload();else apply();}};
 select?.addEventListener('change',change);window.addEventListener('storage',storage);apply();
 cleanup=()=>{select?.removeEventListener('change',change);window.removeEventListener('storage',storage);};
}
