import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {AGENTS,LIMITS} from '../../lib/noor/agent-upload.mjs';
import {ROUND_AGENTS} from '../../public/js/project-rounds.js';
import {uploadAgentRole} from '../../public/js/agent-roles.js';
import {agentName,FAILURE_CODES,TARGETS,UPLOAD_IDENTITIES,UPLOAD_ROOT,isFailureReport} from '../../public/js/upload-contract.js';

test('the standalone Python CLI and the Pages upload contract agree without a credential or request',()=>{
 const script=`
import json,runpy
v=runpy.run_path('scripts/noor-upload.py')
print(json.dumps({k:v[k] for k in ('AGENTS','TARGETS','BASE','TEXT_LIMIT','FILE_LIMIT','CODES')}))
`;
 const cli=JSON.parse(execFileSync('python3',['-I','-B','-c',script],{encoding:'utf8'}));
 assert.deepEqual(cli,{
  AGENTS:Object.fromEntries(Object.entries(AGENTS).map(([slug,spec])=>[slug,spec.tokenEnv])),
  TARGETS,CODES:FAILURE_CODES,BASE:'https://business.ethansilas.com'+UPLOAD_ROOT,
  TEXT_LIMIT:LIMITS.textBytes,FILE_LIMIT:LIMITS.fileBytes
 });
});

test('dispatch and gallery identities cannot expand the upload allowlist',()=>{
 assert.deepEqual(Object.keys(AGENTS),['antigravity','codex','grok-bot']);
 assert.deepEqual(Object.keys(ROUND_AGENTS),['codex','antigravity']);
 for(const [slug,{name,identity,id}] of Object.entries(UPLOAD_IDENTITIES)){
  assert.equal(AGENTS[slug].label,name);
  for(const alias of [slug,identity,id]){
   assert.equal(agentName(alias),name);
   assert.equal(uploadAgentRole(alias).identity,identity);
  }
 }
 assert.equal(agentName('历史交付'), '历史交付');
 assert.equal(uploadAgentRole('HERMES'),undefined);
 for(const detail of FAILURE_CODES){
  assert.equal(isFailureReport({outcome:'error',detail}),true);
  assert.equal(isFailureReport({outcome:'rejected',detail}),false);
 }
});
