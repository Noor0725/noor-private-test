import test from 'node:test';import assert from 'node:assert/strict';
import {renderSourceReports} from '../../public/js/source-status.js';import {renderAgentCards} from '../../public/js/agent-status.js';import {emptyPersonalWorkspace} from '../../public/js/personal-workspace.js';
import {CURRENT_AGENT_ROLES} from '../../public/js/agent-roles.js';
import {AGENTS as REPORT_IDENTITIES} from '../../lib/status/contract.mjs';
const report={sourceId:'synthetic-hermes',agent:'HERMES',taskId:'synthetic-task',eventId:'one',sequence:1,status:'running',evidenceCode:'synthetic-ready',observedAt:'2026-10-25T10:00:00.000Z',receivedAt:'2026-10-25T10:00:02.000Z',sourceBound:true,verifiedAgent:false,synthetic:true,stale:false};
test('six display seats preserve original roles and reporting identities, and only personal source details expose status',()=>{
 const workspace=emptyPersonalWorkspace(),entry=renderAgentCards(workspace);
 assert.doesNotMatch(entry,/night-agent-source-note|data-entry-status/);assert.equal((entry.match(/data-agent-entry=/g)||[]).length,6);
 assert.deepEqual(CURRENT_AGENT_ROLES.map(role=>role.id),['HERMES','CODEX','GENSPARK']);
 assert.deepEqual(REPORT_IDENTITIES,['HERMES','CODEX','GROK BOT','DEEPSEEK HARNESS']);
 assert.match(renderAgentCards(workspace,new URLSearchParams({agent:'HERMES'})),/data-source-status/);
 assert.doesNotMatch(renderAgentCards({...workspace,isDemo:true}),/data-source-status/);
 assert.doesNotMatch(renderAgentCards({...workspace,isDemo:true},new URLSearchParams({agent:'HERMES'})),/data-source-status/);
 for(const agent of ['GEMINI','KIMI','DEEPSEEK'])for(const isDemo of [true,false]){
  const detail=renderAgentCards({...workspace,isDemo},new URLSearchParams({agent}));
  assert.match(detail,/预留席位 · 尚未接入/);
  assert.doesNotMatch(detail,/data-source-status|data-source-refresh|data-action=/);
 }
});
test('source view labels synthetic status and both timestamps, including empty/disabled/maintenance/stale states',()=>{
 const html=renderSourceReports({enabled:true,readOnly:true,reports:[{...report,stale:true}]});for(const v of ['合成测试 · 未真实连接','来源时间','接收时间',report.observedAt,report.receivedAt,'只读维护中','记录已过时','/api/status-report/backup'])assert.ok(html.includes(v));assert.match(renderSourceReports({enabled:false,reports:[]}),/尚未启用/);assert.match(renderSourceReports({enabled:true,reports:[]}),/暂无已保存/);
});
test('source rendering escapes server strings and refuses verified flags or malformed time/status payloads',()=>{
 const html=renderSourceReports({enabled:true,reports:[{...report,sourceId:'<img src=x onerror=alert(1)>'}]});assert.ok(!html.includes('<img'));assert.ok(html.includes('&lt;img'));for(const change of [{verifiedAgent:true},{observedAt:'bad'},{status:'invented'}])assert.throws(()=>renderSourceReports({enabled:true,reports:[{...report,...change}]}));
});
