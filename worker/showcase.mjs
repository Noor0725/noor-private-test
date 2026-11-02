// Public display only: private business endpoints deliberately fail closed.
export default {
 async fetch(request,env) {
  const path=new URL(request.url).pathname;
  if(path==='/api'||path.startsWith('/api/'))return Response.json({error:'公开展示版尚未接通业务接口。'},{status:503,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
  if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405,headers:{'Allow':'GET, HEAD','Cache-Control':'no-store'}});
  return env.ASSETS.fetch(request);
 }
};
