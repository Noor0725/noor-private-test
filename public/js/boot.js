import {readDisplayMode} from './display-mode.js';
import {startVisualCache} from './visual-cache-client.js';
// Bundled Pages already has its stylesheet. The unbundled entries overlap
// stylesheet loads with module evaluation, then call the same startup function.
export async function bootPresentation(mode=readDisplayMode()){
 const pending=[...document.querySelectorAll('[data-static-css],[data-dynamic-css]')]
  .map(marker=>[marker,marker.dataset[mode+'Css']])
  .filter(([,href])=>href)
  .map(([marker,href])=>new Promise((resolve,reject)=>{
   const link=document.createElement('link');
   link.rel='stylesheet';
   link.href=href;
   link.addEventListener('load',resolve,{once:true});
   link.addEventListener('error',()=>reject(new Error('页面样式加载失败')),{once:true});
   marker.before(link);
  }));
 const presentationReady=Promise.all(pending);
 try {
  const [,app]=await Promise.all([presentationReady,import('./app.js')]);
  await app.startWorkspace();
 } catch(error) {
  const notice=document.createElement('p');
  notice.setAttribute('role','alert');
  notice.textContent='页面资源加载失败，请刷新重试。';
  document.body.prepend(notice);
  throw error;
 }
 void startVisualCache();
}
