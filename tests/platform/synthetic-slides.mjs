import assert from 'node:assert/strict';
import {pdf} from '../upload/harness.mjs';

// Run both stages in the isolated Worker. A text-only first round cannot stand
// in for a reviewed slide order when testing the no-paper-service boundary.
export async function reviewedDeck(agent,command,category){
  const request={name:'合成验收 '+category,category,brief:'按评审要求制作演示课件'};
  const assignments=[{agent:'codex',instruction:'提交同版样稿和预览'}];
  const dispatch=async input=>{
    const result=await agent('grok-bot','dispatch',{operationId:crypto.randomUUID(),...input});
    assert.equal(result.status,201,JSON.stringify(result.payload));
    return result.payload;
  };
  const first=await dispatch({...request,assignments});
  const {projectId}=first;
  const submit=async response=>{
    const {round,assignments:[{jobId}]}=response;
    for(const role of ['main','preview']){
      const main=role==='main',name=role+(main?'.txt':'.pdf');
      const file={name,mime:main?'text/plain':'application/pdf',
        base64:main?Buffer.from('演示提纲 '+round).toString('base64'):pdf(900,'preview '+round).toString('base64')};
      const result=await agent('codex','artifact',{visibility:'workspace',projectId,round,role,jobId,
        title:name,idempotencyKey:crypto.randomUUID(),file});
      assert.equal(result.status,201,JSON.stringify(result.payload));
    }
  };
  await submit(first);
  const early=await command('roundDecide',{projectId,round:1,decision:'confirmed'});
  assert.equal(early.status,400);
  const approval=await command('roundDecide',{projectId,round:1,decision:'advanced'});
  assert.equal(approval.status,200,JSON.stringify(approval.payload));
  const full=await dispatch({projectId,round:2,assignments:[{agent:'codex',instruction:'按样稿完成全稿'}]});
  assert.equal(full.plan.stage,'full');
  await submit(full);
  return {projectId,round:full.round};
}
