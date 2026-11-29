import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {openSqlite} from '../../lib/status/sqlite-db.mjs';
import {CONNECT_AUTH_SCHEMA} from '../../lib/noor/connect-auth.mjs';
import {CONNECT_TEXT_SCHEMA} from '../../lib/noor/connect-text.mjs';
import {createApiClient} from '../../public/connect/connect.js';
import {cloudLetters,selectLetters} from '../../public/connect/letter-inbox.js';
import worker from '../../worker/showcase.mjs';

test('one inbox keeps immutable project reviews, scoped jobs and public handoffs on their owning revisions',async t=>{
 const sqlite=openSqlite(':memory:');t.after(()=>sqlite.close());
 sqlite.sql.exec(CONNECT_AUTH_SCHEMA+CONNECT_TEXT_SCHEMA+readFileSync(new URL('../../scripts/showcase-d1-file-tables.sql',import.meta.url),'utf8'));
 const env={DB:sqlite.db,BUCKET:{}},origin='https://business.ethansilas.com';
 const client=createApiClient({shared:true,fetchImpl:(path,init)=>worker.fetch(new Request(origin+path,{...init,headers:{...init.headers,origin}}),env)});
 const letters=cloudLetters(client);
 const body=(expectedRevision,fields)=>JSON.stringify({expectedRevision,operationId:crypto.randomUUID(),...fields});
 const command=(revision,action,args)=>client.request('/api/noor/command',{method:'POST',body:body(revision,{action,args})});
 const {data}=await command(0,'projectCreate',{name:'审批测试项目',category:'个人项目'});
 const projectId=data.projects[0].id;
 for(const scope of [null,projectId]){
  const first=await letters.read(scope);
  const id=await letters.write({projectId:scope,path:'/jobs',body:body(first.revision,{title:'待核对指令',instruction:'输入版本一'})});
  const job=(await letters.read(scope)).jobs.find(job=>job.id===id);
  await letters.write({projectId:scope,path:'/jobs/'+id+'/result',job,body:body(job.revision,{name:'核对结果',content:'所绑定的版本一',summary:'待审版本'})});
 }
 const project=await letters.read(projectId);
 assert.equal(project.jobs.length,1);
 assert.equal(project.jobs[0].input.content,'输入版本一');
 assert.equal(project.jobs[0].result.content,'所绑定的版本一');
 const file=await command(project.revision,'artifactCreate',{projectId,name:'另一项产物',content:'正文',summary:'初稿'});
 const product=file.data.files.find(f=>f.name==='另一项产物');
 await command(file.revision,'reviewSubmit',{fileId:product.id,versionId:product.currentVersionId,kind:'内容审核',question:'正文是否准确'});
 const all=await letters.read(null);
 assert.equal(selectLetters(all.jobs,'pending_review').length,3);
 const task=all.jobs.find(job=>job.projectId===null),artifact=all.jobs.find(job=>job.title==='另一项产物');
 assert.equal(task.revision,2);assert.equal(artifact.revision,5);
 assert.equal(selectLetters(all.jobs,'pending_review','审批测试项目').length,2);
 const review=(job,decision,comment,revision=job.revision)=>letters.write({projectId:job.projectId,path:'/reviews/'+job.review.id,job,body:body(revision,{decision,comment})});
 await review(task,'confirmed','');
 await assert.rejects(review(artifact,'returned','请补充',artifact.revision-1),err=>err.status===409);
 await review(artifact,'returned','请补充');
 const final=await letters.read(null);
 assert.equal(selectLetters(final.jobs,'done').length,2);
 assert.equal(selectLetters(final.jobs,'pending_review').length,1);
 assert.equal(final.jobs.find(row=>row.id===artifact.id).review.comment,'请补充');
 assert.equal(final.jobs.find(row=>row.id===task.id).status,'confirmed');
 assert.equal((await letters.read(projectId)).jobs.length,2);
});
