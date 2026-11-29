import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalLetters} from '../../public/connect/letter-local.js';
import {emptyPersonalWorkspace,createPersonalProject} from '../../public/js/personal-workspace.js';

test('local text and version reviews share one letter and preserve local revision and receipt checks',async()=>{
 let snapshot={revision:0,data:emptyPersonalWorkspace()};
 const now=new Date().toISOString();
 createPersonalProject(snapshot.data,{name:'来信',category:'个人项目'},now,'p');
 const letters=createLocalLetters({read:async()=>structuredClone({...snapshot,raw:String(snapshot.revision)}),
  saveData:async({expectedRaw,data})=>{assert.equal(expectedRaw,String(snapshot.revision));snapshot={revision:snapshot.revision+1,data};}});
 const message=(path,fields,operationId)=>({path,projectId:'p',body:JSON.stringify({expectedRevision:snapshot.revision,operationId,...fields})});
 const instruction=message('/jobs',{title:'确认版本',instruction:'检查文字'},'first');
 const taskId=await letters.write(instruction);
 assert.equal(await letters.write(instruction),taskId);
 const submit=message('/jobs/'+taskId+'/result',{name:'正文',content:'实际提交的版本',summary:'首稿'},'send');
 await letters.write(submit);await letters.write(submit);
 const state=await letters.read(null);
 assert.equal(state.revision,2);assert.equal(state.jobs.length,1);
 assert.equal(state.jobs[0].id,taskId);assert.equal(state.jobs[0].status,'pending_review');
 assert.equal(state.jobs[0].input.content,'检查文字');assert.equal(state.jobs[0].result.content,'实际提交的版本');
 const approve=message('/reviews/'+state.jobs[0].review.id,{decision:'confirmed',comment:'核对完毕'},'review');
 await assert.rejects(letters.write({...approve,body:approve.body.replace('"expectedRevision":2','"expectedRevision":1')}),err=>err.status===409);
 await letters.write(approve);await letters.write(approve);
 assert.equal(snapshot.revision,3);assert.equal(snapshot.data.tasks[0].status,'done');assert.equal(snapshot.data.approvals[0].comment,'核对完毕');
 assert.equal((await letters.read('p')).jobs[0].status,'confirmed');assert.equal(snapshot.data.agentWork,undefined);
 const second=await letters.write(message('/jobs',{title:'校对第二稿',instruction:'保留此指令'},'second'));
 await letters.write(message('/jobs/'+second+'/result',{name:'第二稿',content:'待核正文',summary:'修订版'},'second-send'));
 const pending=(await letters.read('p')).jobs.find(job=>job.id===second);
 await letters.write(message('/reviews/'+pending.review.id,{decision:'returned',comment:'需要修订'},'return'));
 const returned=(await letters.read('p')).jobs.find(job=>job.id===second);
 assert.equal(returned.status,'returned');assert.equal(returned.canSubmit,true);
 assert.equal(returned.input.content,'保留此指令');
 await assert.rejects(letters.write(message('/jobs/'+second+'/result',{name:'覆盖历史版本',content:'修改',summary:'修订'},'resend')),err=>err.status===409);
});
