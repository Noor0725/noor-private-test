// Public display only: private business endpoints deliberately fail closed.
export default {
 async fetch(request) {
  const path=new URL(request.url).pathname;
  if(path==='/api'||path.startsWith('/api/'))return Response.json({error:'公开展示版尚未接通业务接口。'},{status:503,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
  return new Response('Not found',{status:404,headers:{'Cache-Control':'no-store'}});
 }
};
