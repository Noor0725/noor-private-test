import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {renderReferenceActivity,activityImage} from '../../public/js/reference-activity.js';
const d=JSON.parse(fs.readFileSync(new URL('../../public/data/workflow-v3.json',import.meta.url),'utf8'));
const render=(list,q='')=>renderReferenceActivity({d,q:new URLSearchParams(q),list,parts:{time:v=>v,rows:()=>'',filters:''}});
test('empty results render no invented records, media, noise or ruler',()=>{
 const html=render([]);assert.match(html,/暂无符合条件/);assert.doesNotMatch(html,/<canvas|timeline-noise|timeline-slide__media|<img/);
});
test('real records sort chronologically without mutating the data, with escaped titles',()=>{
 const records=[{...d.activities[0],id:'later',at:'2026-11-02T12:00:00Z',title:'<unsafe>'},{...d.activities[1],id:'earlier',at:'2026-10-01T12:00:00Z'}];
 const html=render(records);assert.ok(html.indexOf('data-event-id="earlier"')<html.indexOf('data-event-id="later"'));assert.equal(records[0].id,'later');assert.match(html,/&lt;unsafe&gt;/);assert.doesNotMatch(html,/<unsafe>/);
});
test('bound image links reuse the existing artifact/version page, text has no fake picture',()=>{
 const item=d.activities.find(x=>x.fileId==='prototype'),html=render([item]);
 assert.match(html,/assets\/samples\/noor-plan-v1.svg/);assert.match(html,/#\/artifacts\?selected=prototype/);assert.equal(activityImage(d,d.activities[0]),'');assert.doesNotMatch(render([d.activities[0]]),/<img/);
 const versioned={...item,versionId:'prototype-v1'};assert.match(render([versioned]),/version=prototype-v1/);
});
test('unsafe/offsite image URLs cannot become an image source',()=>{
 const data={...d,files:[{id:'x',type:'image',currentVersionId:'v',versions:[{id:'v',url:'javascript:alert(1)'}]}]};assert.equal(activityImage(data,{fileId:'x'}),'');
});
test('existing selected record fields and raw-log detail remain accessible',()=>{
 const item=d.activities[0],html=render([item],'selected='+item.id);assert.match(html,/activity-record-detail/);assert.match(html,/本条记录详情/);assert.match(html,/查看项目/);assert.match(html,/查看绑定版本/);
});
test('timeline only replaces records below the existing activity count row',()=>{
 const html=render(d.activities);assert.match(html,/<div class="night-list-heading"><h3>活动记录 <small>6<\/small><\/h3>/);
 assert.doesNotMatch(html,/stream-title-activity|activity-timeline-heading|WORK IN TIME/);
 assert.ok(html.indexOf('night-list-heading')<html.indexOf('data-activity-timeline'));
});
