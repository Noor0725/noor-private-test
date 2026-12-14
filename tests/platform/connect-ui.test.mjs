import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createOperationCache,createApiClient,statusLabel,textFits,requestFits,validState,fillReturnedTaskDraft,TEXT_BYTE_LIMIT,REQUEST_BYTE_LIMIT} from '../../public/connect/connect.js';
import {cloudLetters} from '../../public/connect/letter-inbox.js';

test('returned task prefills only a new draft, focuses it, and never submits or mutates its review',()=>{
 let focused=0,submitted=0;const fields={title:{value:'未保存草稿'},instruction:{value:'旧草稿',focus(){focused++}}};
 const form={elements:{namedItem:name=>fields[name]},submit(){submitted++},requestSubmit(){submitted++}};
 const job={id:'job-returned',title:'合成文字验收',status:'returned',input:{content:'原始合成指令'},result:{content:'原结果'},review:{id:'review-v1',status:'returned',comment:'请核对依据'}};
 const snapshot=JSON.stringify(job);fillReturnedTaskDraft(form,job);
 assert.equal(fields.title.value,'合成文字验收');assert.equal(fields.instruction.value,'原始合成指令');
 assert.equal(focused,1);assert.equal(submitted,0);assert.equal(JSON.stringify(job),snapshot);
 assert.throws(()=>fillReturnedTaskDraft(form,{...job,status:'pending_review'}),/原输入/);
 const js=fs.readFileSync(new URL('../../public/connect/connect.js',import.meta.url),'utf8');
 assert.match(js,/if\(job\.status==='registered'&&job\.canSubmit!==false\)\{/);
 assert.doesNotMatch(js,/if\(job\.status==='registered'\|\|job\.status==='returned'\)/);
 assert.match(js,/button\.type='button';\s*retry\.append/);
 assert.doesNotMatch(js,/修改后重新提交/);
});

test('uncertain save keeps its operation UUID and exact body until acknowledged',()=>{
 let serial=0;const cache=createOperationCache(()=>`operation-${++serial}`);
 const initial=cache.prepare('result',{name:'合成结果',content:'268'},3);
 assert.equal(cache.prepare('result',{name:'合成结果',content:'268'},3),initial);
 assert.notEqual(cache.prepare('result',{name:'合成结果',content:'269'},3),initial,'edited text must be a new operation');
 const afterEdit=cache.prepare('result',{name:'合成结果',content:'269'},3);
 assert.notEqual(cache.prepare('result',{name:'合成结果',content:'269'},4),afterEdit,'a refreshed revision is a new CAS attempt');
 cache.complete('result');assert.equal(JSON.parse(cache.prepare('result',{content:'done'},4)).operationId,'operation-4');
 cache.clear();assert.throws(()=>cache.prepare('result',{},-1),/版本无效/);
});

test('all private reads and writes use uncached same-origin sessions and CSRF',async()=>{
 const calls=[];const client=createApiClient({fetchImpl:async(url,options)=>{calls.push({url,options});return new Response(JSON.stringify({revision:1,jobs:[]}),{status:200})}});
 await client.request('/api/noor/auth/session');
 await assert.rejects(client.request('/api/noor/connect/v1/jobs',{method:'POST',body:'{}'}),e=>e.status===401);
 assert.equal(calls.length,1,'no network write without the session CSRF value');
 client.setCsrf('synthetic-csrf');await client.request('/api/noor/connect/v1/jobs',{method:'POST',body:'{"title":"合成"}'});
 assert.equal(calls[1].options.headers['X-Noor-CSRF'],'synthetic-csrf');
 for(const {options}of calls){assert.equal(options.credentials,'same-origin');assert.equal(options.cache,'no-store');assert.equal(options.redirect,'error')}
 client.clear();await assert.rejects(client.request('/api/noor/auth/logout',{method:'POST',body:'{}'}),e=>e.status===401);
 await assert.rejects(client.request('https://elsewhere.invalid/api/noor/'),/无效/);
});

test('conflict and invalid responses remain failures rather than invented saves',async()=>{
 const client=createApiClient({csrf:'synthetic-csrf',fetchImpl:async()=>new Response(JSON.stringify({error:{code:'revision_conflict',message:'需要刷新',revision:7}}),{status:409})});
 await assert.rejects(client.request('/api/noor/connect/v1/jobs',{method:'POST',body:'{}'}),e=>e.status===409&&e.revision===7&&e.code==='revision_conflict');
 const malformed=createApiClient({fetchImpl:async()=>new Response('not-json',{status:503})});
 await assert.rejects(malformed.request('/api/noor/auth/session'),e=>e.status===503);
 const logout=createApiClient({csrf:'synthetic-csrf',fetchImpl:async()=>new Response(null,{status:204})});
 assert.equal(await logout.request('/api/noor/auth/logout',{method:'POST',body:'{}'}),null);
});

test('business letter actions post their revision directly without a login request',async()=>{
 const calls=[];
 const client=createApiClient({shared:true,fetchImpl:async(url,options)=>{
  calls.push({url,options,body:JSON.parse(options.body)});
  return Response.json({revision:8,result:{projectId:'p'}});
 }});
 const letters=cloudLetters(client);
 for(const [path,action,fields] of [
  ['/round-decision','roundDecide',{decision:'returned',comment:'请复核'}],
  ['/round-decision','roundDecide',{decision:'confirmed',fileId:'f'}],
  ['/paper-retry','roundReductionRetry',{fileId:'f',attemptId:'a',confirmCost:true}],
  ['/paper-deliver','roundReductionDeliver',{fileId:'f',attemptId:'a'}]
 ]){
  await letters.write({path,job:{projectId:'p',round:1},body:JSON.stringify({operationId:'op',expectedRevision:7,...fields})});
  const {url,options,body}=calls.at(-1);
  assert.equal(url,'/api/noor/command');
  assert.equal(options.method,'POST');
  assert.equal(options.headers['X-Noor-Request'],'1');
  assert.equal(options.headers['X-Noor-CSRF'],undefined);
  assert.deepEqual(body,{operationId:'op',expectedRevision:7,action,args:{projectId:'p',...(action==='roundDecide'?{round:1}:{}),...fields}});
 }
 assert.equal(calls.length,4);
});

test('text limits count UTF-8 bytes and unknown progress is not fabricated',()=>{
 assert.equal(textFits('a'.repeat(TEXT_BYTE_LIMIT)),true);assert.equal(textFits('a'.repeat(TEXT_BYTE_LIMIT+1)),false);
 assert.equal(textFits('合'.repeat(10000)),true);assert.equal(textFits('合'.repeat(10001)),false);
 assert.equal(statusLabel('pending_review'),'待审批');assert.equal(statusLabel('bogus'),'状态待核对');
 assert.equal(requestFits('a'.repeat(REQUEST_BYTE_LIMIT)),true);assert.equal(requestFits('a'.repeat(REQUEST_BYTE_LIMIT+1)),false);
 assert.equal(validState({revision:0,jobs:[]}),true);assert.equal(validState({revision:0,jobs:[{id:'j',title:'合成',status:'invented'}]}),false);
 assert.equal(validState({revision:-1,jobs:[]}),false);
});

test('owner-only UI reads live data; shared previews are gated and approvals require an explicit action',()=>{
 const html=fs.readFileSync(new URL('../../public/connect/index.html',import.meta.url),'utf8'),js=fs.readFileSync(new URL('../../public/connect/connect.js',import.meta.url),'utf8'),css=fs.readFileSync(new URL('../../public/connect/connect.css',import.meta.url),'utf8');
 assert.doesNotMatch(js,/localStorage|indexedDB|\.innerHTML\s*=/);
 assert.match(js,/if\(projectId&&\(local\|\|shared\)\)\{\s*try\{const preview=takeLetterPreview/);
 assert.match(js,/import \{element\} from '\.\.\/js\/markup\.js'/);
 const markup=fs.readFileSync(new URL('../../public/js/markup.js',import.meta.url),'utf8');
 assert.doesNotMatch(markup,/\.innerHTML\s*=/);
 assert.match(markup,/el\.textContent\s*=\s*text/);
 assert.match(js,/event\.submitter\?\.value/);assert.match(js,/window\.confirm/);
 assert.match(js,/decision==='returned'&&!comment/);
 assert.match(js,/name:'summary'[^\n]*required:true,maxLength:1000/);
 assert.match(js,/name:'comment'[^\n]*maxLength:2000/);
 assert.match(js,/input\.required=required/);assert.match(js,/input\.maxLength=maxLength/);
 assert.match(js,/job\.review\.status==='pending'&&job\.result/);
 assert.match(js,/jobsRoot\.replaceChildren\(\);createForm\.reset\(\)/);
 assert.match(html,/id="workspace" hidden/);assert.match(html,/id="login-panel"[^>]*hidden/);
 assert.doesNotMatch(html,/<script[^>]+src="https?:|<link[^>]+href="https?:/);
 const paper=fs.readFileSync(new URL('../../public/connect/paper.css',import.meta.url),'utf8');
 assert.match(html,/href="\/connect\/paper\.css"/);
 assert.match(paper,/@media\(max-width:850px\)/);assert.match(css,/prefers-reduced-motion:reduce/);
});

test('project handoff links keep the real project and native delivery identity across cloud and Mac',async()=>{
 const {projectHandoffLink,handoffJobId}=await import('../../public/js/project-handoff.js');
 const data={projects:[{id:'p & 2'}],agentWork:{jobs:[{id:'ct_upload_a',deliveries:[{approvalId:'approval-old',fileId:'file-a'},{approvalId:'approval-a',fileId:'file-a'}]}]}};
 assert.equal(handoffJobId(data,'approvalId','approval-a'),'ct_upload_a');
 assert.equal(handoffJobId(data,'fileId','file-a'),'ct_upload_a');
 assert.equal(handoffJobId(data,'fileId','other'),undefined);
 assert.equal(handoffJobId(data,'approvalId','approval-old'),undefined);
 const cloud=projectHandoffLink(data,'p & 2',{jobId:'ct_upload_a',hostname:'business.ethansilas.com'});
 assert.match(cloud,/\/connect\/\?projectId=p\+%26\+2&amp;jobId=ct_upload_a/);
 const mac=projectHandoffLink(data,'p & 2',{hostname:'localhost'});
 assert.match(mac,/href="\/connect\/index\.html\?projectId=p\+%26\+2"/);
 const {legacyApprovalLetter}=await import('../../public/js/project-handoff.js');
 const old='#/approvals?status=done&project=p%20%26%202&selected=a1&q=two+words';
 for(const [host,path] of [['localhost','/connect/index.html'],['business.ethansilas.com','/connect/']]){
  const target=new URL(legacyApprovalLetter(old,host),'https://'+host);
  assert.equal(target.pathname,path);
  assert.deepEqual(Object.fromEntries(target.searchParams),{projectId:'p & 2',approvalId:'a1',q:'two words',filter:'done'});
 }
 assert.equal(legacyApprovalLetter('#/workflows'),null);
 assert.equal(projectHandoffLink(data,'missing'),'');
});

test('a superseded text version keeps its identity and appears under the returned filter',async()=>{
 const {statusFilter}=await import('../../public/connect/connect.js');
 assert.equal(statusFilter('superseded'),'returned');assert.equal(statusLabel('superseded'),'版本已更新');
 assert(validState({revision:1,jobs:[{id:'ct_upload_a',title:'材料',status:'superseded',input:null}]}));
});
