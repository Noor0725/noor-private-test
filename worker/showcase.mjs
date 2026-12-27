import {READ_ONLY_MAINTENANCE} from '../lib/noor/write-policy.mjs';
import {UPLOAD_ROOT} from '../public/js/upload-contract.js';
import {serveOfficeLink} from '../lib/noor/letter-preview.mjs';
import {projectPathHash,letterReturnTarget,letterStartsOpen} from '../public/js/project-route.js';
import {handlePptLibrary} from '../lib/noor/ppt-reader.mjs';
import {handleRoundDispatch} from '../lib/noor/round-dispatch.mjs';
import {handlePaperReduction} from '../lib/noor/paper-reduction.mjs';
import {handleConnectAuth,ownerSession,verifyOwnerCsrf,verifyOwnerWrite,CONNECT_ORIGIN,BUSINESS_ORIGIN,CONNECT_OWNER_ID} from '../lib/noor/connect-auth.mjs';
import {handleActivity,handleUpload} from '../lib/noor/agent-upload.mjs';
import {handleConnectText} from '../lib/noor/connect-text.mjs';
import {handleNoor} from '../lib/noor/service.mjs';
import {kickCloudReduction} from '../lib/noor/cloud-reduction.mjs';
import {retiredStaticEntry,retiredStaticClient} from '../lib/noor/showcase-dynamic-only.mjs';
// Text handoffs and business projects use separate workspace rows. The text
// workspace keeps its existing owner key and can read its historical project.
import {BUSINESS_OWNER_ID} from '../lib/noor/upload-workspace.mjs';
export {BUSINESS_OWNER_ID};
if(BUSINESS_OWNER_ID===CONNECT_OWNER_ID)throw Error('business_owner_collides_with_connect');
const deny=(status,code,message)=>Response.json({error:{code,message}},{status,headers:{'Cache-Control':'private, no-store','Vary':'Cookie','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
const closed=()=>Response.json({error:'此接口尚未开放。'},{status:503,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const closedPath=path=>path==='/api/status-report'||path.startsWith('/api/status-report/')||path.startsWith('/api/noor/public/')||path.startsWith('/api/noor/agent/')||path==='/api/noor/maintenance-backup';
const businessPath=path=>path.startsWith('/api/noor/')&&!path.startsWith('/api/noor/auth/')&&!path.startsWith('/api/noor/connect/')&&!closedPath(path);
const sameOriginTextWrite=(request,origin)=>request.method==='POST'
 &&request.headers.get('origin')===origin
 &&request.headers.get('sec-fetch-site')!=='cross-site'
 &&request.headers.get('x-noor-request')==='1';
const showcase = {
 async fetch(request,env,ctx) {
  const url=new URL(request.url),path=url.pathname;
  const shared=url.origin===BUSINESS_ORIGIN;
  // Stop all mutation routes, including upload status writes, before resolving services.
  if(READ_ONLY_MAINTENANCE && path.startsWith('/api/') && !['GET','HEAD'].includes(request.method)){
   return deny(423,'maintenance','只读维护中');
  }
  if(path===UPLOAD_ROOT||path.startsWith(UPLOAD_ROOT+'/')){
   const route=path.slice(UPLOAD_ROOT.length+1).split('/');
   try{
    if(route.length===3&&route[1]==='ppt'){
     if(!shared)return deny(403,'origin_required','请使用业务站入口');
     return await handlePptLibrary(request,env,route[0],route[2]);
    }
    if(route.length===1&&route[0]==='activity')return await handleActivity(request,env,{ownerSession,allowSharedRead:shared});
    if(route.length===3&&route[0]==='grok-bot'&&route[1]==='reductions'){
     if(!shared)return deny(403,'origin_required','请使用业务站入口');
     return await handlePaperReduction(request,env,route[2]);
    }
    if(route.length===2&&['rounds','dispatch'].includes(route[1]))return await handleRoundDispatch(request,env,...route);
    if(route.length===2&&route.every(Boolean))return await handleUpload(request,env,...route);
    return deny(404,'not_found','未知的上传路径');
   }catch{return deny(503,'upload_unavailable','上传服务暂时无法读取记录');}
  }
  if(path.startsWith('/api/noor/auth/')){
   if(shared)return deny(404,'not_found','没有此接口');
   try{return await handleConnectAuth(request,env);}catch{return deny(503,'unavailable','本人登录暂不可用，请稍后重试');}
  }
  if(path.startsWith('/api/noor/connect/v1/')){
   if(!shared&&url.origin!==CONNECT_ORIGIN)return deny(403,'origin_required','请使用正式网站入口');
   if(!['GET','POST'].includes(request.method))return deny(405,'method_not_allowed','接口方法无效');
   try{
    if(shared)return await handleConnectText(request,env,{ownerId:CONNECT_OWNER_ID,businessOwnerId:BUSINESS_OWNER_ID,csrfVerified:sameOriginTextWrite(request,url.origin)});
    const session=await ownerSession(request,env);
    if(!session)return deny(401,'not_authenticated','请先完成本人登录');
    const csrfVerified=request.method==='POST'&&verifyOwnerWrite(request,session);
    return await handleConnectText(request,env,{ownerId:session.ownerId,businessOwnerId:BUSINESS_OWNER_ID,csrfVerified});
   }catch{return deny(503,'unavailable','文字工作区暂不可用，已保存记录保持不变');}
  }
  if(path.startsWith('/api/noor/letter-preview/office/')){
   if(!shared&&url.origin!==CONNECT_ORIGIN)return deny(403,'origin_required','预览域名无效');
   try{return await serveOfficeLink(request,env,BUSINESS_OWNER_ID);}catch{return deny(503,'preview_unavailable','附件预览暂不可用');}
  }
  if(closedPath(path))return closed();
  if(businessPath(path)){
   if(!shared&&url.origin!==CONNECT_ORIGIN)return deny(403,'origin_required','请使用正式网站入口');
   if(!['GET','HEAD','POST'].includes(request.method))return deny(405,'method_not_allowed','接口方法无效');
   try{
    let roundAuthority=shared?'owner':'guest';
    if(!shared){
     const session=await ownerSession(request,env);
     if(!session||session.ownerId!==CONNECT_OWNER_ID)return deny(401,'not_authenticated','请先完成本人登录');
     if(request.method==='POST'&&!verifyOwnerCsrf(request,session))return deny(403,'csrf_required','写入校验未通过');
     if(request.method==='POST'&&verifyOwnerWrite(request,session))roundAuthority='owner';
    }
    const response=await handleNoor(request,env,BUSINESS_OWNER_ID,{roundAuthority});
    const background=kickCloudReduction(response,env);
    if(typeof ctx?.waitUntil==='function')ctx.waitUntil(background);
    else background.catch(()=>{});
    return response;
   }catch{return deny(503,'unavailable','云端工作区暂不可用，已保存记录保持不变');}
  }
  if(path==='/api'||path.startsWith('/api/'))return closed();
  if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405,headers:{'Allow':'GET, HEAD','Cache-Control':'no-store'}});
  if(shared&&(path==='/public-submit'||path==='/public-submit.html'))return new Response(null,{status:302,headers:{Location:'/#/library','Cache-Control':'no-store'}});
  if(retiredStaticClient(path))return new Response(null,{status:404,headers:{'Cache-Control':'no-store'}});
  if(retiredStaticEntry(path)||((path==='/'||path==='/index.html')&&url.searchParams.get('display')==='static')){
   url.searchParams.delete('display');
   // An empty fragment on Location would replace a previous hash route.
   return new Response(null,{status:308,headers:{Location:'/'+url.search,'Cache-Control':'no-store'}});
  }
  const projectRoute=projectPathHash(path);
  if(projectRoute)return new Response(null,{status:308,headers:{Location:'/'+projectRoute+url.search,'Cache-Control':'no-store'}});
  if(path==='/connect')return new Response(null,{status:308,headers:{Location:'/connect/'+url.search,'Cache-Control':'no-store'}});
  if(path==='/connect/'||path==='/connect/index.html'){
   const response=await env.ASSETS.fetch(request),headers=new Headers(response.headers);
   headers.set('Cache-Control',shared?'private, max-age=60':'private, no-store');headers.set('Referrer-Policy','no-referrer');
   headers.set('Content-Security-Policy',"default-src 'self'; script-src 'self' 'sha256-+wmDaOcAMsG9fW8XEr+J8ntTe1EruTmHtGEbIiYkJuM='; style-src 'self' 'sha256-SREix9zPMZHrSuo8zRSjb672r1gsHIh96MJuaZq6iJo=' https://fonts.googleapis.com; img-src 'self' data: blob:; font-src 'self' https://fonts.gstatic.com; media-src 'self' blob:; frame-src 'self' blob: https://*.officeapps.live.com; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'");
   headers.set('X-Frame-Options','DENY');
   const page=new Response(response.body,{status:response.status,headers});
   if(request.method==='HEAD'||!response.ok||!headers.get('Content-Type')?.includes('text/html'))return page;
   const {href,label}=letterReturnTarget(url.searchParams);
   const html=new HTMLRewriter()
    .on('#back-link',{element(link){link.setAttribute('href',href);link.setAttribute('aria-label',label);}})
    .on('#back-label',{element(span){span.setInnerContent(label);}});
   if(shared)html.on('#login-panel, #logout',{element(node){node.remove();}});
   if(url.searchParams.get('projectId'))html.on('body',{element(body){body.setAttribute('data-project-letter','');}});
   if(letterStartsOpen(url.searchParams)){
    // A direct review opens on paper. Reserve the full-resolution photo for folding the letter.
    html.on('link[rel="preload"][as="image"]',{element(link){link.remove();}})
     .on('body',{element(body){body.setAttribute('data-letter','open');}})
     .on('.letter-room, #open-letter',{element(layer){layer.setAttribute('hidden','');}})
     .on('#letter-paper, #close-letter',{element(layer){layer.removeAttribute('hidden');}})
     .on('.envelope-photo',{element(photo){
      photo.setAttribute('data-cover-src',photo.getAttribute('src'));
      photo.removeAttribute('src');photo.setAttribute('fetchpriority','low');
     }});
   }else if(url.searchParams.get('screen')!=='1'){
    html.on('link[href="/connect/paper.css"]',{element(link){link.setAttribute('data-paper-css','/connect/paper.css');link.removeAttribute('href');}})
     .on('link[rel="modulepreload"]',{element(link){link.remove();}})
     .on('script[type="module"][src]',{element(script){
      script.setAttribute('data-letter-app',script.getAttribute('src'));
      script.setAttribute('src',script.getAttribute('data-cover-entry')||'/connect/letter-cover.js');
      script.removeAttribute('data-cover-entry');
     }});
   }
   return html.transform(page);
  }
  const versioned=/^\/assets\/v-[a-f\d]{16}\//.test(path);
  let assetRequest=request;
  if(versioned){const physical=new URL(request.url);physical.pathname=path.replace(/^\/assets\/v-[a-f\d]{16}\//,'/assets/');assetRequest=new Request(physical,request);}
  const response=await env.ASSETS.fetch(assetRequest);
  const headers=new Headers(response.headers);
  if(headers.get('Content-Type')?.includes('text/html'))headers.set('Cache-Control','no-store');
  else if(response.ok&&(path==='/connect/connect.css'||path==='/connect/paper.css'))headers.set('Cache-Control','public, max-age=60');
  else if(path==='/noor-visual-sw.js')headers.set('Cache-Control','private, no-store');
  else if((response.ok||response.status===304)&&(/^\/noor-visual\/[a-f\d]{24}\//.test(path)||path.startsWith('/assets/')||path.startsWith('/connect/bundles/')||path==='/connect/letter/envelope-v1.webp'))headers.set('Cache-Control','public, max-age=31536000, immutable');
  return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
 }
};
export default showcase;
