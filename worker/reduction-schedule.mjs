import {runCloudReductions} from '../lib/noor/cloud-reduction.mjs';

// Pages does not invoke scheduled handlers. This worker shares the business
// D1 and R2 bindings and continues a paper reduction after the request isolate ends.
const schedule = {
 async scheduled(_controller,env){
  await runCloudReductions(env,{budgetMs:50_000});
 },
 async fetch(){
  return new Response(null,{status:404,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
 }
};
export default schedule;
