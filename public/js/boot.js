import {readDisplayMode} from './display-mode.js';
import {startVisualCache} from './visual-cache-client.js';
// Fetch/evaluate the app graph alongside CSS; its first render still waits for
// styles, so concurrency does not introduce an unstyled page or a second boot.
export let presentationReady=Promise.resolve();
// The data and command layer is shared. Each entry loads only its presentation.
export async function bootPresentation(mode=readDisplayMode()){
const pending=[...document.querySelectorAll('[data-static-css],[data-dynamic-css]')].filter(marker=>marker.dataset[`${mode}Css`]).map(marker=>new Promise((resolve,reject)=>{
 const link=document.createElement('link');link.rel='stylesheet';link.href=marker.dataset[`${mode}Css`];
 link.addEventListener('load',resolve,{once:true});link.addEventListener('error',()=>reject(new Error('页面样式加载失败')),{once:true});marker.before(link);
}));
presentationReady=Promise.all(pending);
try{await Promise.all([presentationReady,import('./app.js')]);}catch(error){const notice=document.createElement('p');notice.setAttribute('role','alert');notice.textContent='页面资源加载失败，请刷新重试。';document.body.prepend(notice);throw error;}
// Optional cache preparation never gates the first render or a workspace read.
void startVisualCache();
}
