import {composeLetterState} from '../js/letter-state.js';
export {workspaceLetters,composeLetterState,selectLetters} from '../js/letter-state.js';
const workspaceError=()=>Error('工作区回执不完整，请刷新后重试。');

export function cloudLetters(client){
 const root='/api/noor/connect/v1';
 return {
  async read(projectId){
   const [biz,general]=await Promise.all([
    client.request('/api/noor/state'),
    projectId?null:client.request(root+'/state')
   ]);
   return composeLetterState(biz,general,projectId);
  },
  async write({path,projectId,body,job}){
   if(path==='/round-decision'&&job?.projectId){
    const session=await client.request('/api/noor/auth/session');
    if(!session.authenticated)throw Object.assign(Error('请登录后审核轮次。'),{status:401});
    client.setCsrf(session.csrf);
    const {decision,comment,operationId,expectedRevision}=JSON.parse(body);
    const receipt=await client.request('/api/noor/command',{method:'POST',body:JSON.stringify({operationId,expectedRevision,action:'roundDecide',args:{projectId:job.projectId,round:job.round,decision,comment}})});
    if(!Number.isSafeInteger(receipt.revision)||receipt.result?.projectId!==job.projectId)throw workspaceError();
    return;
   }
   if(path.startsWith('/reviews/')&&job?.projectId){
    const {decision,comment,operationId,expectedRevision}=JSON.parse(body);
    const receipt=await client.request('/api/noor/command',{method:'POST',body:JSON.stringify({operationId,expectedRevision,action:'reviewDecide',args:{approvalId:job.review.id,decision,comment}})});
    if(receipt?.result?.id!==job.review.id||!Number.isSafeInteger(receipt.revision))throw workspaceError();
    return;
   }
   const suffix=projectId?'?'+new URLSearchParams({projectId}):'';
   const receipt=await client.request(root+path+suffix,{method:'POST',body});
   if(!Number.isSafeInteger(receipt?.revision)||!Array.isArray(receipt.jobs))throw workspaceError();
   if(path==='/jobs')return 'ct_job_'+JSON.parse(body).operationId;
  }
 };
}
