import test from 'node:test';
import assert from 'node:assert/strict';
import {renderNightBusiness} from '../../public/js/night-business.js';
import {streamMarkup} from '../../public/js/dynamic-stream.js';
import {demoHeading} from '../../public/js/demo-story.js';
const list=Array.from({length:8},(_,i)=>({id:'event-'+i,title:'事件 '+i,detail:'完整说明 <raw>',at:'2026-11-05',projectId:'p',actor:'本人',result:'已记录',source:'personal'}));
const d={projects:[{id:'p',name:'项目'}]};
const render=q=>renderNightBusiness({page:'activity',d,q:new URLSearchParams(q),list,parts:{time:x=>x,rows:()=>'',filters:'<form data-filter="activity"></form>'}});
test('projects retain the selected original frame while neighboring chapters keep video',()=>{
 const html=demoHeading('projects',1);
 assert.match(html,/<img class="project-selected-frame" src="\/assets\/motion\/projects-source-hq-20261028\.jpg" width="3456" height="1948"/);
 assert.doesNotMatch(html,/<video\b|data-chapter-video-media|\.mp4|role="button"/);
 assert.match(html,/id="stream-title-projects"/);assert.match(html,/从故事到世界/);
 for(const id of ['library','approvals','settings'])assert.match(demoHeading(id,2),/<video\b/);
});
test('activity cards retain every record, filter context, safe details and close links',()=>{
 const html=render('project=p&source=personal&selected=event-7');
 assert.equal((html.match(/data-event-id=/g)||[]).length,8);
 assert.match(html,/reference-activity-grid/);assert.doesNotMatch(html,/night-event-timeline/);
 assert.match(html,/href="#\/activity\?project=p&amp;source=personal" aria-expanded="true"/);
 assert.match(html,/完整说明 &lt;raw&gt;/);assert.doesNotMatch(html,/<raw>/);
 assert.match(html,/data-filter="activity"/);assert.match(html,/本条记录详情/);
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

test('activity starts with its original movie, then the title, without the old still collage',()=>{
 const html=demoHeading('activity',7);assert.equal((html.match(/<video\b/g)||[]).length,1);assert.doesNotMatch(html,/assets\/study-media\/activity-|study-gallery|study-secondary|study-tertiary/);assert.ok(html.indexOf('reference-activity-film')<html.indexOf('reference-activity-title'));assert.match(html,/id="stream-title-activity"/);
});
