import {handleConnectAuth,ownerSession,verifyOwnerCsrf,verifyOwnerWrite,CONNECT_ORIGIN,CONNECT_OWNER_ID} from '../lib/noor/connect-auth.mjs';
import {handleConnectText} from '../lib/noor/connect-text.mjs';
import {handleNoor} from '../lib/noor/service.mjs';
import {retiredStaticEntry,retiredStaticClient} from '../public/js/showcase-dynamic-only.js';
// Anonymous visitors stay on the public demo. handleNoor trusts its owner
// argument, so this worker is the only authentication boundary and always
// passes the fixed business key below.
//
// /connect/ and the main workspace both persist strictPersonal JSON in
// noor_workspaces. Connect text additionally requires the whole document to
// stay synthetic (checkSynthetic) and already owns the row
// owner_id = github:298165262. Writing the main workspace into that row would
// replace the live revision and make /connect/ return workspace_conflict.
// The business document therefore uses a different primary key in the same
// table. No column is altered and the connect row is never updated here.
export const BUSINESS_OWNER_ID=CONNECT_OWNER_ID+'#business';
const BUSINESS_SITE_HOST='business.ethansilas.com';
if(BUSINESS_OWNER_ID===CONNECT_OWNER_ID)throw Error('business_owner_collides_with_connect');
const deny=(status,code,message)=>Response.json({error:{code,message}},{status,headers:{'Cache-Control':'private, no-store','Vary':'Cookie','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
const closed=()=>Response.json({error:'公开展示版尚未开放此接口。'},{status:503,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const closedPath=path=>path==='/api/status-report'||path.startsWith('/api/status-report/')||path.startsWith('/api/noor/public/')||path.startsWith('/api/noor/agent/')||path==='/api/noor/maintenance-backup';
const businessPath=path=>path.startsWith('/api/noor/')&&!path.startsWith('/api/noor/auth/')&&!path.startsWith('/api/noor/connect/')&&!closedPath(path);
const publicRedirect=location=>new Response(null,{status:302,headers:{Location:location,'Cache-Control':'no-store'}});
export default {
 async fetch(request,env) {
  const url=new URL(request.url),path=url.pathname;
  if(url.hostname===BUSINESS_SITE_HOST){
   // Retire the login surface before any request can access owner storage.
   if(path==='/api'||path.startsWith('/api/'))return deny(404,'not_found','此接口未开放');
   if(request.method==='GET'||request.method==='HEAD'){
    if(['/connect','/connect/','/connect/index','/connect/index.html'].includes(path))return publicRedirect('/#/agents?agent=HERMES');
    if(path==='/public-submit'||path==='/public-submit.html')return publicRedirect('/#/library');
   }
   if(path.startsWith('/connect/'))return new Response(null,{status:404,headers:{'Cache-Control':'no-store'}});
  }
  if(path.startsWith('/api/noor/auth/')){
   try{return await handleConnectAuth(request,env);}catch{return deny(503,'unavailable','本人登录暂不可用，请稍后重试');}
  }
  if(path.startsWith('/api/noor/connect/v1/')){
   if(url.origin!==CONNECT_ORIGIN)return deny(403,'origin_required','请使用正式网站入口');
   try{
    const session=await ownerSession(request,env);
    if(!session)return deny(401,'not_authenticated','请先完成本人登录');
    const csrfVerified=request.method==='POST'&&verifyOwnerWrite(request,session);
    if(!['GET','POST'].includes(request.method))return deny(405,'method_not_allowed','接口方法无效');
    return await handleConnectText(request,env,{ownerId:session.ownerId,csrfVerified});
   }catch{return deny(503,'unavailable','文字工作区暂不可用，已保存记录保持不变');}
  }
  if(closedPath(path))return closed();
  if(businessPath(path)){
   if(url.origin!==CONNECT_ORIGIN)return deny(403,'origin_required','请使用正式网站入口');
   if(!['GET','HEAD','POST'].includes(request.method))return deny(405,'method_not_allowed','接口方法无效');
   try{
    const session=await ownerSession(request,env);
    if(!session||session.ownerId!==CONNECT_OWNER_ID)return deny(401,'not_authenticated','请先完成本人登录');
    if(request.method==='POST'&&!verifyOwnerCsrf(request,session))return deny(403,'csrf_required','写入校验未通过');
    return await handleNoor(request,env,BUSINESS_OWNER_ID);
   }catch{return deny(503,'unavailable','云端工作区暂不可用，已保存记录保持不变');}
  }
  if(path==='/api'||path.startsWith('/api/'))return closed();
  if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405,headers:{'Allow':'GET, HEAD','Cache-Control':'no-store'}});
  if(retiredStaticClient(path))return new Response(null,{status:404,headers:{'Cache-Control':'no-store'}});
  if(retiredStaticEntry(path)||((path==='/'||path==='/index.html')&&url.searchParams.get('display')==='static')){
   url.searchParams.delete('display');
   // An empty fragment on Location would replace a previous hash route.
   return new Response(null,{status:308,headers:{Location:'/'+url.search,'Cache-Control':'no-store'}});
  }
  if(path==='/connect')return new Response(null,{status:308,headers:{Location:'/connect/','Cache-Control':'no-store'}});
  if(path==='/connect/'||path==='/connect/index.html'){
   const response=await env.ASSETS.fetch(request),headers=new Headers(response.headers);
   headers.set('Cache-Control','private, no-store');headers.set('Referrer-Policy','no-referrer');
   headers.set('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'");
   headers.set('X-Frame-Options','DENY');
   return new Response(response.body,{status:response.status,headers});
  }
  return env.ASSETS.fetch(request);
 }
};
