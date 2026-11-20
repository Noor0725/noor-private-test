export const DISPLAY_MODE_KEY='noor.display-mode.v1';
const valid=value=>['dynamic','static'].includes(value);
export const publicDynamicOnly=()=>globalThis.document?.documentElement.dataset.dynamicOnly==='true';
export function readDisplayMode(){
 if(publicDynamicOnly())return 'dynamic';
 try{const url=new URL(location.href),mode=url.searchParams.get('display');if(valid(mode))return mode;if(url.pathname.endsWith('/static.html'))return 'static';}catch{}
 return 'dynamic';
}
export function saveDisplayMode(value,storage){if(!valid(value))throw Error('请选择静态或动态');(storage??globalThis.localStorage).setItem(DISPLAY_MODE_KEY,value);return value;}
function entryURL(value,hash){
 if(!valid(value))throw Error('请选择静态或动态');
 if(publicDynamicOnly())value='dynamic';
 const target=new URL(globalThis.location?.href||'http://localhost/');
 target.searchParams.set('display',value);if(hash)target.hash=hash;
 if(globalThis.document?.documentElement.dataset.showcase==='true'){
  const directory=target.pathname.endsWith('/')?target.pathname:target.pathname.slice(0,target.pathname.lastIndexOf('/')+1);
  target.pathname=value==='static'?directory+'static.html':directory;
 }
 return target;
}
export function navigateDisplayMode(value,hash){location.assign(entryURL(value,hash).href);}
const escape=value=>String(value).replace(/[&"<>]/g,c=>({'&':'&amp;','"':'&quot;','<':'&lt;','>':'&gt;'}[c]));
export function displayModeSetting(){
 if(publicDynamicOnly())return '';
 const current=readDisplayMode();
 return `<nav class="display-mode-switch" aria-label="显示方式">${[['dynamic','动态画布'],['static','静态工作台']].map(([value,label])=>`<a href="${escape(entryURL(value,'#/settings').href)}" data-display-choice="${value}" ${current===value?'aria-current="true"':''}>${label}</a>`).join('')}</nav>`;
}
export function mountDisplayMode(){document.documentElement.dataset.displayMode=readDisplayMode();}
