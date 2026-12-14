import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyPersonalWorkspace} from '../../public/js/personal-workspace.js';
import {renderNightBusiness} from '../../public/js/night-business.js';
import {streamMarkup} from '../../public/js/dynamic-stream.js';
import {demoHeading} from '../../public/js/demo-story.js';
const list=Array.from({length:8},(_,i)=>({id:'event-'+i,title:'事件 '+i,detail:'完整说明 <raw>',at:'2026-11-05',projectId:'p',actor:'本人',result:'已记录',source:'personal'}));
const d={...emptyPersonalWorkspace(),projects:[{id:'p',name:'项目'}]};
const render=q=>renderNightBusiness({page:'activity',d,q:new URLSearchParams(q),list,parts:{time:x=>x,rows:()=>'',filters:'<form data-filter="activity"></form>'}});
test('project headings leave the full photograph to the project list',()=>{
 const html=demoHeading('projects',1);
 assert.match(html,/id="stream-title-projects" role="heading" aria-level="2"/);
 assert.doesNotMatch(html,/<img|<video|<figure/);
 const body=renderNightBusiness({page:'projects',d,list:d.projects,q:new URLSearchParams(),parts:{filters:''}});
 assert.match(body,/data-bg-project="p"/);assert.match(body,/data-noor-route="#\/projects\/p"/);
});
test('the timeline keeps every record, filter scope, selected dossier and escaped content',()=>{
 const html=render('project=p&source=personal&selected=event-7');
 assert.equal((html.match(/data-select-node=/g)||[]).length,8);
 assert.match(html,/data-initial="7" data-requested="7" data-identity="project=p&amp;source=personal"/);
 assert.match(html,/role="slider"[^>]*aria-valuemin="1" aria-valuemax="8" aria-valuenow="8"/);
 assert.match(html,/audit-dossier" data-event-id="event-7"/);
 assert.match(html,/完整说明 &lt;raw&gt;/);assert.doesNotMatch(html,/<raw>/);
 assert.match(html,/data-audit-controls/);
 assert.match(render('selected=event-2'),/audit-dossier" data-event-id="event-2"/);
});
test('legacy activity remains callable with its original drawer and routes',()=>{
 const html=render('view=list&selected=event-7');
 assert.match(html,/night-event-timeline/);assert.match(html,/data-activity-selected-extra="true"/);
 assert.match(html,/data-activity-toggle/);assert.equal((html.match(/data-event-id=/g)||[]).length,8);
});
test('stream goes directly from opening to projects and settings is a separate hidden dialog',()=>{
 const view=()=>({c:{pending:0,projects:1,blocked:0,files:0},approvals:'',projects:'',agents:'',files:'',activity:''});
 const html=streamMarkup(d,['projects'],new URLSearchParams(),(_d,path)=>`<p>content-${path[0]}</p>`,view);
 assert.equal((html.match(/<section class="dynamic-chapter /g)||[]).length,7);
 assert.doesNotMatch(html,/id="chapter-approvals"|data-stream-jump="approvals"/);
 assert.match(html,/data-stream-jump="settings"/);
 assert.match(html,/id="chapter-settings" class="reference-settings stream-layout-settings"[^>]*role="dialog"[^>]*hidden/);
 assert.doesNotMatch(html,/night-overview-disclosure|data-narrative-statement|stream-overview-grid/);
 assert.ok(html.indexOf('id="chapter-projects"')>html.indexOf('id="chapter-overview"'));
 assert.match(html,/content-settings/);assert.match(html,/personal-signature/);
});

test('activity places the approved still before the title and timeline',()=>{
 const html=streamMarkup(d,['activity'],new URLSearchParams(),(_,path)=>'<p>'+path[0]+'</p>',()=>({c:{}}));
 const section=html.split('id="chapter-activity"')[1].split('id="chapter-artifacts"')[0];
 assert.match(section,/activity-gloria-selected-20261108\.jpg/);
 assert.doesNotMatch(section,/<video|study-gallery/);
 assert.ok(section.indexOf('activity-selected-still')<section.indexOf('id="stream-title-activity"'));
 assert.ok(section.indexOf('id="stream-title-activity"')<section.indexOf('<p>activity</p>'));
});
