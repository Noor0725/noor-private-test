import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {CURRENT_AGENT_ROLES} from '../../public/js/agent-roles.js';
import {renderAgentEntry as dynamicEntry} from '../../public/js/dynamic-agent-entry.js';
import {renderAgentEntry as staticEntry} from '../../public/js/static-agent-entry.js';
import {renderAgentCards,agentEntryRecords,latestEntryRecord,renderEntrySummary,mountAgentStatus} from '../../public/js/agent-status.js';
import {overview,renderPage} from '../../public/js/workflow-views.js';
import {emptyPersonalWorkspace} from '../../public/js/personal-workspace.js';
import {REPORT_AGENTS} from '../../public/js/agent-work.js';
import {AGENTS as SOURCE_AGENTS} from '../../lib/status/contract.mjs';
const e=s=>String(s??'').replace(/&/g,'&amp;').replace(/"/g,'&quot;');
const url=(path,q)=>'#/'+path+'?'+new URLSearchParams(q);
const parts={e,url,agentEntryRecords,latestEntryRecord,renderEntrySummary};
const dynamicSeats=['ANTIGRAVITY','CLAUDE-CODE','CODEX','DEEPSEEK','GEMINI','GROK','HERMES','LOVABLE'];
const cardIds=html=>Array.from(html.matchAll(/data-agent-entry="([^"]+)"/g),match=>match[1]).sort();
function historical(){
 const d=emptyPersonalWorkspace();
 d.workspace.materials.push({id:'history',name:'Grok original report',source:'公开浏览器状态自报 · 未核验',currentVersionId:'v1',versions:[{id:'v1',content:'自称来源：GROK BOT\n自报状态：completed\n任务标识：original-grok-task\n说明：original evidence\n观察时间：2026-10-25T10:00:00Z\n接收时间：2026-10-25T10:00:01Z'}]});
 return d;
}
test('both directories separate the active and reserve seats while keeping the legacy reporting identities',()=>{
 const d=historical(),before=JSON.stringify(d);
 assert.deepEqual(CURRENT_AGENT_ROLES.map(a=>a.id),['HERMES','CODEX','GENSPARK']);
 const dynamic=dynamicEntry(d,parts),legacy=staticEntry(d,parts);
 assert.deepEqual(cardIds(dynamic),dynamicSeats);
 assert.doesNotMatch(dynamic,/GROK BOT · 历史记录|agent=GENSPARK/);
 assert.match(dynamic,/assets\/motion\/agent-grok-source-hq-20261028\.jpg/);
 assert.deepEqual(cardIds(legacy),dynamicSeats);
 for(const html of [dynamic,legacy]){
  assert.doesNotMatch(html,/<details|储备席位/);
  assert.equal((html.match(/data-spotlight="standby"/g)||[]).length,5);
 }
 for(const html of [dynamic,legacy])assert.doesNotMatch(html,/original-grok-task|data-agent-entry="GROK BOT"/);
 assert.equal(agentEntryRecords(d)[0].agent,'GROK BOT');
 assert.equal(JSON.stringify(d),before);
});
test('retired GENSPARK detail returns to the role directory while Grok history remains readable',()=>{
 const d=historical(),role=renderAgentCards(d,new URLSearchParams({agent:'GENSPARK'}));
 assert.deepEqual(cardIds(role),dynamicSeats);
 assert.match(role,/data-agent-entry=/);assert.doesNotMatch(role,/agent-detail-heading|reference-agent-detail-media/);assert.doesNotMatch(role,/href="#[^"]*agent=GENSPARK/);
 assert.doesNotMatch(role,/data-source-status|data-source-refresh|data-action=|original-grok-task/);
 const history=renderAgentCards(d,new URLSearchParams({agent:'GROK BOT'}));
 assert.match(history,/data-upload-workspace="GROK"/);
 assert.match(history,/历史自报 · 未核验/);
 assert.match(history,/original-grok-task/);
 assert.match(history,/selected=history&amp;version=v1/);
});
test('role-only cards never fetch status and existing reporting identities remain unchanged',()=>{
 let calls=0;
 const root=Object.assign(new EventTarget(),{querySelectorAll:()=>['GENSPARK','GEMINI','KIMI','DEEPSEEK'].map(agentEntry=>({dataset:{agentEntry,roleOnly:'true'}})),querySelector:()=>null});
 const dispose=mountAgentStatus(root,{fetcher:()=>{calls++;throw Error('unexpected connection');}});
 assert.equal(calls,0);dispose();
 for(const identities of [REPORT_AGENTS,SOURCE_AGENTS]){
  assert.ok(identities.includes('GROK BOT'));
  assert.ok(!identities.includes('GENSPARK'));
 }
});
test('overview shows active seats and settings keep the historical role configuration',()=>{
 const d=emptyPersonalWorkspace(),summary=overview(d).agents;
 assert.match(summary,/Grok Bot/);assert.match(summary,/Codex/);assert.match(summary,/Antigravity/);
 assert.doesNotMatch(summary,/GENSPARK|Hermes/);
 const settings=renderPage(d,['settings'],new URLSearchParams({section:'connections'}));
 assert.match(settings,/GENSPARK/);assert.match(settings,/不提供连接或自动调度/);
 assert.doesNotMatch(settings,/GROK BOT/);
 const css=fs.readFileSync(new URL('../../public/css/night-agents.css',import.meta.url),'utf8');
 assert.match(css,/data-agent-entry="GENSPARK"[^}]*object-position:53% 50%/);
});
