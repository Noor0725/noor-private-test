import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {setup} from '../upload/harness.mjs';
import worker,{BUSINESS_OWNER_ID} from '../../worker/showcase.mjs';
import {machineWorkspace} from '../../lib/noor/service.mjs';
import {workspaceLetters} from '../../public/connect/letter-inbox.js';
import {projectPhase} from '../../public/js/project-rounds.js';
import {projectRoundMarkup} from '../../public/js/project-round-view.js';

const origin='https://business.ethansilas.com';
const agents=['codex','antigravity','grok-bot'];
const keys=Object.fromEntries(agents.map(agent=>[agent,crypto.randomUUID()]));
const assignments=[{agent:'codex',instruction:'核对计算结果'},{agent:'antigravity',instruction:'提交图像结果'}];

test('Bearer dispatch and uploads support anonymous review and preserve the round specification',async()=>{
 const {env,sql}=setup();
 sql.exec(readFileSync(new URL('../../drizzle/0101_agent_uploads.sql',import.meta.url),'utf8'));
 Object.assign(env,{NOOR_DB:env.DB,NOOR_UPLOADS:env.BUCKET,NOOR_UPLOAD_TOKEN_CODEX:keys.codex,
  NOOR_UPLOAD_TOKEN_ANTIGRAVITY:keys.antigravity,NOOR_UPLOAD_TOKEN_GROK_BOT:keys['grok-bot']});
 async function agentRequest(agent,operation,body,token=keys[agent]){
  const resp=await worker.fetch(new Request(origin+'/api/noor/agent-upload/v1/'+agent+'/'+operation,{
   method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body&&JSON.stringify(body)
  }),env);
  return {status:resp.status,body:await resp.json()};
 }
 const read=()=>machineWorkspace(env,BUSINESS_OWNER_ID);
 const intake={operationId:crypto.randomUUID(),name:'轮次链路验收',category:'软件开发',brief:'核对首轮两份交付',assignments,model:'Grok 4',reasoningEffort:'high'};
 const first=await agentRequest('grok-bot','dispatch',intake);
 assert.equal(first.status,201,JSON.stringify(first.body));
 assert.equal(first.body.reasoningEffort,'HIGH');
 assert.equal((await agentRequest('grok-bot','dispatch',intake)).status,200);
 assert.equal((await agentRequest('codex','dispatch',intake)).status,403);
 const {projectId}=first.body;
 async function upload(agent,round,label,assigned,spec={}){
  return agentRequest(agent,'artifact',{projectId,visibility:'workspace',round,jobId:assigned,title:label,content:label+'原文',idempotencyKey:label.includes('01')?'round-01-'+agent:'round-02-'+agent,...spec});
 }
 async function decide(round,decision,comment,originHeader=origin){
  const {revision}=await read();
  const request=new Request(origin+'/api/noor/command',{method:'POST',headers:{Origin:originHeader,'X-Noor-Request':'1','Content-Type':'application/json'},body:JSON.stringify({operationId:crypto.randomUUID(),expectedRevision:revision,action:'roundDecide',args:{projectId,round,decision,comment}})});
  const r=await worker.fetch(request,env);
  return {status:r.status,body:await r.json()};
 }
 assert.equal((await agentRequest('codex','rounds',undefined,keys.antigravity)).status,401);
 const firstCodex=(await agentRequest('codex','rounds')).body.queue[0];
 const firstAnti=(await agentRequest('antigravity','rounds')).body.queue[0];
 const specs={model:'GPT-5.4',reasoningEffort:'xhigh'};
 const one=await upload('codex',1,'Round 01 Codex',firstCodex.jobId,specs);
 assert.equal(one.status,201,JSON.stringify(one.body));
 assert.equal(one.body.upload.reasoningEffort,'XHIGH');
 const duplicate=await upload('codex',1,'Round 01 Codex',firstCodex.jobId,{...specs,reasoningEffort:'XHIGH'});
 assert.equal(duplicate.status,200);
 assert.equal(duplicate.body.upload.model,'GPT-5.4');
 assert.equal((await upload('codex',1,'Round 01 Codex',firstCodex.jobId,{...specs,model:'GPT-5'})).status,409);
 let data=(await read()).data;
 assert.equal(projectPhase(data,data.projects[0]),'working');
 assert.equal(workspaceLetters(data,projectId)[0].status,'registered');
 assert.equal((await upload('antigravity',1,'Round 01 Antigravity',firstAnti.jobId)).status,201);
 data=(await read()).data;
 assert.equal(projectPhase(data,data.projects[0]),'review');
 assert.equal(workspaceLetters(data,projectId).filter(letter=>letter.status==='pending_review').length,1);
 const [letter]=workspaceLetters(data,projectId);
 assert.equal(letter.documents.length,2);
 assert.equal(letter.documents[0].model,'GPT-5.4');
 assert.equal(letter.documents[0].reasoningEffort,'XHIGH');
 assert.equal(letter.documents[1].model,undefined);
 assert.ok(data.activities.some(row=>row.projectId===projectId&&row.model==='Grok 4'));
 const markup=projectRoundMarkup(data,data.projects[0]);
 const [header,sections]=markup.split('<ol class="round-agents">');
 const pipeline=sections.split('</ol>')[0];
 assert.doesNotMatch(header,/GPT-5\.4|Grok 4/);
 assert.match(pipeline,/Grok 4 · <b>HIGH<\/b>[\s\S]*GPT-5\.4 · <b>XHIGH<\/b>/);
 assert.match(pipeline,/已上传 Round 01 Codex · \d+ 字/);
 assert.doesNotMatch(pipeline,/核对首轮两份交付/);
 assert.match(markup,/round-disclosure-body/);
 assert.match(projectRoundMarkup(data,data.projects[0],{workflow:true}),/Codex · GPT-5\.4 · <b>XHIGH<\/b>/);
 assert.equal((await decide(1,'confirmed','','https://ethansilas.com')).status,403);
 const returned=await decide(1,'returned','请修改数值与尺寸');
 assert.equal(returned.status,200,JSON.stringify(returned.body));
 const next=(await agentRequest('grok-bot','rounds')).body.queue[0];
 assert.equal(next.round,2);assert.equal(next.brief,'请修改数值与尺寸');
 assert.equal((await agentRequest('grok-bot','dispatch',{operationId:crypto.randomUUID(),projectId,round:2,assignments})).status,201);
 for(const agent of agents.slice(0,2)){
  const job=(await agentRequest(agent,'rounds')).body.queue[0];
  const step='ISO-10303-21;\nHEADER;\nENDSEC;\nDATA;\nENDSEC;\nEND-ISO-10303-21;';
  const second=agent==='antigravity'
   ?await agentRequest(agent,'artifact',{projectId,visibility:'workspace',round:2,jobId:job.jobId,title:'模型',file:{name:'housing.step',mime:'application/octet-stream',base64:btoa(step)},idempotencyKey:'browser-step-round2'})
   :await upload(agent,2,'Round 02 '+agent,job.jobId);
  assert.equal(second.status,201,JSON.stringify(second.body));
  if(agent==='antigravity'){
   const attachment=second.body.upload.workspace.attachmentId;
   const response=await worker.fetch(new Request(origin+'/api/noor/files/'+attachment),env);
   assert.equal(response.status,200);
   assert.match(response.headers.get('Content-Disposition'),/^attachment/);
   assert.equal(await response.text(),step);
  }
 }
 const final=await decide(1,'confirmed','');
 assert.equal(final.status,200,JSON.stringify(final.body));
 data=(await read()).data;
 assert.equal(projectPhase(data,data.projects[0]),'delivered');
 const letters=workspaceLetters(data,projectId);
 assert.equal(letters.find(letter=>letter.round===1).status,'confirmed');
 assert.equal(letters.find(letter=>letter.round===1).roundNote,'请修改数值与尺寸');
 assert.equal(letters.find(letter=>letter.round===2).documents.length,2);
 assert.equal((await agentRequest('grok-bot','rounds')).body.queue.length,0);
});
