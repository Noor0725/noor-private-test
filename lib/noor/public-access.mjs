// Server-only fixed workspace selected by its owner. Verified via platform identity.
import {handleNoor} from './service.mjs';
import {PUBLIC_WORKSPACE_OWNER} from './public-owner.mjs';
export {PUBLIC_WORKSPACE_OWNER} from './public-owner.mjs';
import {handlePublicAdd} from './public-add.mjs';
const deny=(status,error)=>Response.json({error},{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
export function publicReadRequest(request){
 const url=new URL(request.url);
 return !request.headers.has('x-owner-id')&&!request.headers.has('x-noor-owner-id')&&[...url.searchParams.keys()].every(k=>k==='preview'&&/^\/api\/noor\/files\/f_[a-f0-9-]{36}$/.test(url.pathname)&&url.searchParams.get(k)==='1');
}
export async function handlePublicNoor(request,env,userId){
 if(!publicReadRequest(request))return deny(400,'不接受工作区身份或未知查询参数');
 if(new URL(request.url).pathname.startsWith('/api/noor/public/'))return handlePublicAdd(request,env);
 if(userId===PUBLIC_WORKSPACE_OWNER)return handleNoor(request,env,userId);
 if(!['GET','HEAD'].includes(request.method))return deny(userId?403:401,'公开工作区只读；写入需要工作区所有者登录');
 const p=new URL(request.url).pathname;
 if(!(p==='/api/noor/state'&&request.method==='GET')&&!/^\/api\/noor\/files\/f_[a-f0-9-]{36}$/.test(p))return deny(403,'此接口不对公开访问开放');
 const response=await handleNoor(request,env,PUBLIC_WORKSPACE_OWNER,{readOnly:true});
 if(p==='/api/noor/state'&&response.ok){const value=await response.json();return Response.json({...value,authenticated:!!userId,publicReadOnly:true},{status:response.status,headers:response.headers});}
 return response;
}
