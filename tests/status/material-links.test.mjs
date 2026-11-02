import test from 'node:test';
import assert from 'node:assert/strict';
import {relatedSourceMaterials,renderSourceReports} from '../../public/js/source-status.js';
const report={taskId:'task-a',eventId:'event-a',status:'completed',verifiedAgent:false,sourceBound:true,observedAt:'2026-10-26T00:00:00Z',receivedAt:'2026-10-26T00:00:01Z'};
const material={id:'m-a',name:'<untrusted>',versions:[{id:'v-a',attachment:{fileId:'f-a'},content:'- 任务标识：task-a\n- 完成事件：event-a'}]};
test('artifact declaration requires exact task and event, and an attachment',()=>{
 assert.equal(relatedSourceMaterials(report,[material]).length,1);
 for(const r of [{...report,taskId:'task-ab'},{...report,eventId:'event-b'}])assert.equal(relatedSourceMaterials(r,[material]).length,0);
 assert.equal(relatedSourceMaterials(report,[{...material,versions:[{...material.versions[0],attachment:null}]}]).length,0);
});
test('declared artifact link is escaped and never described as verified or automatic',()=>{
 const html=renderSourceReports({enabled:true,reports:[report]},[material]);
 assert.match(html,/selected=m-a&amp;version=v-a/);assert.match(html,/&lt;untrusted&gt;/);assert.match(html,/未经核验，不代表自动上传/);
});
