import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {auditEvents} from '../../public/js/audit-record.js';
import {renderReferenceActivity} from '../../public/js/reference-activity.js';
const d=JSON.parse(fs.readFileSync(new URL('../../public/data/workflow-v3.json',import.meta.url),'utf8'));
const render=(list,q='')=>renderReferenceActivity({d,q:new URLSearchParams(q),list,parts:{time:v=>v,rows:()=>'',filters:''}});
test('empty results render no invented records, media, noise or ruler',()=>{
 const html=render([]);assert.match(html,/暂无符合条件/);assert.doesNotMatch(html,/<canvas|timeline-noise|timeline-slide__media|<img/);
});
test('real records sort chronologically without mutating the data, with escaped titles',()=>{
 const records=[{...d.activities[0],id:'later',at:'2026-11-02T12:00:00Z',title:'<unsafe>'},{...d.activities[1],id:'earlier',at:'2026-10-01T12:00:00Z'}];
 const html=render(records);assert.ok(html.indexOf('data-event-id="earlier"')<html.indexOf('data-event-id="later"'));assert.equal(records[0].id,'later');assert.match(html,/&lt;unsafe&gt;/);assert.doesNotMatch(html,/<unsafe>/);
});
test('selecting two events in the same minute shows their own time, slider position and dossier',()=>{
 const records=['05','48'].map(seconds=>({...d.activities[0],id:'event-'+seconds,at:`2026-11-29T02:15:${seconds}Z`}));
 for(const [index,event] of records.entries()){
  const html=render(records,'selected='+event.id);
  assert.ok(html.includes(`aria-valuemax="2" aria-valuenow="${index+1}"`));
  assert.ok(html.includes(`<time class="audit-readout" datetime="${event.at}">2026.11.29 10:15:${event.at.slice(17,19)}</time>`));
  assert.ok(html.includes(`class="activity-record-detail audit-dossier" data-event-id="${event.id}"`));
 }
});
test('a dossier opens the bound artifact version and keeps external preview URLs out of cards',()=>{
 const item={...d.activities.find(x=>x.fileId==='prototype'),versionId:'prototype-v1'};
 const html=render([item]);
 assert.match(html,/#\/artifacts\?selected=prototype&amp;version=prototype-v1/);
 assert.doesNotMatch(html,/<img/);
});
test('selected events expose their dossier, project review and refresh action',()=>{
 const item=d.activities[0],html=render([item],'selected='+item.id);
 assert.match(html,/class="activity-record-detail audit-dossier"/);
 assert.match(html,/拆开信纸审阅与批注/);assert.match(html,/data-action="agent-activity-retry"/);
 assert.ok(html.includes(item.projectId));assert.ok(html.includes(item.actor));
});
test('timeline omits the count row and visible operation hint',()=>{
 const html=render(d.activities);
 assert.doesNotMatch(html,/night-list-heading|night-tools|activity-timeline-hint|左右拖动 · 滚轮浏览|stream-title-activity|activity-timeline-heading|WORK IN TIME/);
 assert.match(html,/data-activity-timeline/);
});
test('cards and ruler share the scroll track and opt out of site-wide decorative effects',()=>{
 const html=render(d.activities);
 assert.match(html,/data-reference-activity data-reference-text-motion="off" data-native-cursor/);
 assert.match(html,/<div class="timeline-track"><div class="timeline-slides">[\s\S]*?<\/article><\/div>\s*<div class="timeline-sticks is-on" role="slider"/);
});

test('delivery versions group their submission, save, and upload rows while preserving review decisions and old links',()=>{
 const project={id:'p',lifecycle:'active',name:'演示验收',category:'PPT'};
 const at='2026-11-29T02:15:00Z';
 const versions=['v1','v2'].map(id=>({id,at,content:'文件',summary:'验收'}));
 const file={id:'file',projectId:'p',name:'slides.pptx',currentVersionId:'v2',versions};
 const job={id:'job',projectId:'p',agent:'CODEX',provenance:'upload',deliveries:versions.map(({id})=>({fileId:'file',versionId:id,approvalId:'review-'+id}))};
 const approvals=versions.map(({id})=>({id:'review-'+id,projectId:'p',fileId:'file',versionId:id,status:id==='v2'?'pending':'returned'}));
 const events=versions.flatMap(({id})=>{
  const base={projectId:'p',actor:'Codex',at,fileId:'file',versionId:id,source:'personal'};
  const approvalId='review-'+id;
  return [
   {...base,id:'handoff-'+id,title:'交接结果到待审核',type:'任务',result:'待我审批',approvalId},
   {...base,id:'review-event-'+id,title:'主动送审 · 内容审核',type:'审批',result:'待处理',approvalId},
   {...base,id:'file-'+id,title:id==='v1'?'登记首次文字产物':'保存文字新版本',type:'文件',result:'未送审'},
   {id:'upload-'+id,projectId:'p',actor:'Codex',at,source:'agent-upload',title:'slides.pptx',type:'项目产物',result:'已保存',outcome:'saved',workspace:{fileId:'file',versionId:id,approvalId}},
  ];
 });
 const decision={...events[1],id:'owner-return',type:'审批',actor:'本人',title:'退回 · 内容审核',result:'已退回'};
 const workspace={projects:[project],files:[file],approvals,activities:[...events,decision],workspace:{materials:[],references:[]},
  agentWork:{jobs:[job]},projectRounds:[{projectId:'p',finalRound:null,rounds:[{assignments:[{agent:'codex',jobId:'job'}]}]}]};
 const rendered=auditEvents(workspace);
 assert.equal(rendered.length,3);
 assert.deepEqual(rendered.filter(row=>row.deliveryEvent).map(row=>row.eventIds.length),[4,4]);
 assert.ok(rendered.some(row=>row.id===decision.id));
 assert.equal(workspace.activities.length,9);
 const html=renderReferenceActivity({d:workspace,q:new URLSearchParams({selected:'upload-v2'})});
 assert.match(html,/共 3 条记录/);
 assert.match(html,/待我审批 1 个项目/);
 assert.match(html,/Codex 交付 slides\.pptx · Round 01/);
 assert.match(html,/class="activity-record-detail audit-dossier" data-event-id="handoff-v2"/);
 assert.doesNotMatch(html,/主动送审 · 内容审核|登记首次文字产物/);
});

test('a numbered delivery keeps its model and copyable archive ID inside the selected dossier',()=>{
 const at='2026-11-29T14:51:00Z',id='NOOR-2026-1463f9ab-1111-2222-3333-123456789abc';
 const file={id:'f',projectId:id,name:'Round 01 论文正文 test-paper.txt',type:'text',currentVersionId:'v',versions:[{id:'v',at,content:'原稿'}]};
 const event={id:'upload',projectId:id,actor:'Codex',at,source:'agent-upload',outcome:'saved',title:file.name,type:'项目产物',result:'已保存',
  model:'GPT-5.4',reasoningEffort:'XHIGH',sizeBytes:6,workspace:{fileId:'f',versionId:'v',round:1}};
 const workspace={projects:[{id,name:'论文',lifecycle:'active',category:'paper'}],files:[file],approvals:[],activities:[event],workspace:{materials:[]}};
 const html=renderReferenceActivity({d:workspace,q:new URLSearchParams({selected:event.id})});
 const [cards,dossier]=html.split('class="activity-record-detail audit-dossier"');
 assert.match(cards,/Codex 交付 Round 01 论文正文 test-paper\.txt/);
 assert.doesNotMatch(cards,/txt · Round 01|GPT-5\.4|XHIGH/);
 assert.match(dossier,/<h3>01 \/ Codex 交付 Round 01 论文正文 test-paper\.txt<\/h3>/);
 assert.match(dossier,new RegExp('data-copy-identifier="'+id+'"'));
 assert.match(dossier,/>NOOR-2026 · #1463f9<\/button>/);
 assert.match(dossier,/CODEX[\s\S]*GPT-5\.4 · <b>XHIGH<\/b>/);
 assert.match(dossier,/Round 01 · TXT · 6 B/);
});
