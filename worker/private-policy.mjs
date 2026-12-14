import {projectPathHash} from '../public/js/project-route.js';
// Owner-only, text-only synthetic preview policy. No Sites-injected identity is trusted.
const noStore={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const deny=(status,error)=>Response.json({error},{status,headers:noStore});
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
  const entry=projectPathHash(p)?new Request(new URL('/',url),request):request;
  if(env.ASSETS){const a=await env.ASSETS.fetch(entry);if(a.status!==404)response=a}
  response??=await appFetch(entry,env,ctx);
 }
 const headers=new Headers(response.headers);headers.set('Cache-Control','private, no-store');headers.set('Vary','Cookie');return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
}
