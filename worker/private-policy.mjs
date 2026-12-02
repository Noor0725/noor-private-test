import {legacyProjectRoute} from '../public/js/project-route.js';
// Owner-only, text-only synthetic preview policy. No Sites-injected identity is trusted.
const allowed=new Set(['projectCreate','agentRegister','agentUpdate','agentRetry','sourceCreate','agentAttach','agentDeliver','reviewDecide']);
const noStore={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const deny=(status,error)=>Response.json({error},{status,headers:noStore});
async function boundedAction(request){
 const reader=request.clone().body?.getReader();if(!reader)throw Error('empty');let size=0,parts=[];
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>131072)throw Error('too_large');parts.push(value)}}finally{reader.releaseLock()}
 const bytes=new Uint8Array(size);let p=0;for(const b of parts){bytes.set(b,p);p+=b.length}return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
}
export async function privateFetch(request,env,ctx,{appFetch,handleNoor}){
 const email=typeof env.NOOR_OWNER_EMAIL==='string'?env.NOOR_OWNER_EMAIL.trim().toLowerCase():'';
 if(!email||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return deny(503,'private_owner_not_configured');
 if(!ctx?.access||typeof ctx.access.getIdentity!=='function')return deny(401,'access_authentication_required');
 let identity;try{identity=await ctx.access.getIdentity()}catch{return deny(401,'access_authentication_required')}
 if(typeof identity?.email!=='string'||identity.email.trim().toLowerCase()!==email)return deny(403,'owner_required');
 const url=new URL(request.url),p=url.pathname;let response;
 if(p.startsWith('/api/noor/public/')||p.startsWith('/api/noor/agent/v1/'))return deny(403,'endpoint_not_enabled_for_private_candidate');
 if(p.startsWith('/api/noor/'))response=await handleNoor(request,env,'private-test-owner');
 else if(p.startsWith('/api/'))return deny(403,'endpoint_not_enabled_for_private_candidate');
 else{
  if(!['GET','HEAD'].includes(request.method))return deny(405,'method_not_allowed');
  const redirect=legacyProjectRoute(p+url.search);
  if(redirect)response=new Response(null,{status:308,headers:{Location:'/'+redirect}});
  else if(env.ASSETS){const a=await env.ASSETS.fetch(request);if(a.status!==404)response=a}
  response??=await appFetch(request,env,ctx);
 }
 const headers=new Headers(response.headers);headers.set('Cache-Control','private, no-store');headers.set('Vary','Cookie');return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
}
