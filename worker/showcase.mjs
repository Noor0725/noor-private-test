import {handleConnectAuth,ownerSession,verifyOwnerWrite} from '../lib/noor/connect-auth.mjs';
import {handleConnectText} from '../lib/noor/connect-text.mjs';
// The existing display remains public. Only this owner's synthetic text work
// has an authenticated API; the legacy business/upload endpoints stay closed.
const deny=(status,code,message)=>Response.json({error:{code,message}},{status,headers:{'Cache-Control':'private, no-store','Vary':'Cookie','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
export default {
 async fetch(request,env) {
  const url=new URL(request.url),path=url.pathname;
  if(path.startsWith('/api/noor/auth/')){
   try{return await handleConnectAuth(request,env);}catch{return deny(503,'unavailable','本人登录暂不可用，请稍后重试');}
  }
  if(path.startsWith('/api/noor/connect/v1/')){
   if(url.origin!=='https://ethansilas.com')return deny(403,'origin_required','请使用正式网站入口');
   try{
    const session=await ownerSession(request,env);
    if(!session)return deny(401,'not_authenticated','请先完成本人登录');
    const csrfVerified=request.method==='POST'&&verifyOwnerWrite(request,session);
    if(!['GET','POST'].includes(request.method))return deny(405,'method_not_allowed','接口方法无效');
    return await handleConnectText(request,env,{ownerId:session.ownerId,csrfVerified});
   }catch{return deny(503,'unavailable','文字工作区暂不可用，已保存记录保持不变');}
  }
  if(path==='/api'||path.startsWith('/api/'))return Response.json({error:'公开展示版尚未接通业务接口。'},{status:503,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
  if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405,headers:{'Allow':'GET, HEAD','Cache-Control':'no-store'}});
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
