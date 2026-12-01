import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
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
