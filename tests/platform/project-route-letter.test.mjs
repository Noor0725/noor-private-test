import test from 'node:test';
import assert from 'node:assert/strict';
import {legacyProjectRoute,letterReturnTarget} from '../../public/js/project-route.js';
import {saveLetterPreview,takeLetterPreview} from '../../public/js/letter-transfer.js';
import {emptyPersonalWorkspace,createPersonalProject} from '../../public/js/personal-workspace.js';
import {startProjectRounds} from '../../public/js/project-rounds.js';

test('physical and hash bookmarks use the same encoded project and round',()=>{
 for(const prefix of ['/','#/']){
  assert.equal(legacyProjectRoute('#workflows'),'#/workflows');
 assert.equal(legacyProjectRoute(prefix+'projects/p%20%26%202/?tab=old&round=2'),'#/workflows?project=p+%26+2&round=2');
  assert.equal(legacyProjectRoute(prefix+'projects'),null);
 }
 assert.equal(legacyProjectRoute('/projects/%ZZ'),null);
 assert.equal(letterReturnTarget(new URLSearchParams('projectId=p&from=activity')).href,'/#/activity');
 assert.equal(letterReturnTarget(new URLSearchParams('projectId=p&from=control')).href,'/#/workflows?project=p');
 assert.equal(letterReturnTarget(new URLSearchParams('from=control')).href,'/#/control');
});
test('a project-scoped, single-use round preview expires after 60 seconds and carries no write authority',()=>{
 const data=emptyPersonalWorkspace(),at='2026-12-02T00:00:00Z',id='test-round';
 createPersonalProject(data,{name:'本地验收',category:'软件开发'},at,id);
 startProjectRounds(data,id,'本轮需求',at);
 const values=new Map(),storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
 const target=new URL('https://business.ethansilas.com/connect/?projectId=test-round&jobId=round%3A1');
 const put=()=>saveLetterPreview(storage,target,data,4,100);
 put();assert.equal(takeLetterPreview(storage,target,60100),null);
 put();assert.equal(takeLetterPreview(storage,new URL('/connect/?projectId=other',target),101),null);
 put();assert.equal(takeLetterPreview(storage,new URL('/connect/?projectId=test-round&jobId=round:2',target),101),null);
 put();const value=takeLetterPreview(storage,target,60099);
 assert.equal(value.readOnly,true);assert.equal(value.canCompose,false);assert.equal(value.jobs[0].id,'round:1');
 assert.equal(value.jobs[0].input.content,'本轮需求');assert.equal(value.jobs[0].canDecide,false);
 assert.deepEqual(value.project,{id,name:'本地验收'});assert.equal(takeLetterPreview(storage,target,101),null);
});
