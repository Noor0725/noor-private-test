import test from 'node:test';
import assert from 'node:assert/strict';
import {projectPathHash,projectHref,letterReturnTarget} from '../../public/js/project-route.js';
import {saveLetterPreview,takeLetterPreview} from '../../public/js/letter-transfer.js';
import {emptyPersonalWorkspace,createPersonalProject} from '../../public/js/personal-workspace.js';
import {startProjectRounds} from '../../public/js/project-rounds.js';

test('project paths resolve to their own chapter or detail',()=>{
 for(const path of ['/projects','/projects/'])assert.equal(projectPathHash(path),'#/projects');
 assert.equal(projectPathHash('/projects/p%20%26%202/'),'#/projects/p%20%26%202');
 assert.equal(projectHref('p & 2',2),'#/projects/p%20%26%202?round=2');
 for(const path of ['/projects/%ZZ','/projects/a/b','/other'])assert.equal(projectPathHash(path),null);
});
test('letter origins survive direct entry, round selection and inbox scope changes',()=>{
 const back=query=>letterReturnTarget(new URLSearchParams(query)).href;
 assert.equal(back({from:'project',projectId:'p & 2',projectQuery:'tab=files&round=2'}),'/#/projects/p%20%26%202?tab=files&round=2');
 assert.equal(back({from:'project',projectId:'other',fromProject:'p'}),'/#/projects/p');
 assert.equal(back({from:'workflow',projectId:'p & 2'}),'/#/workflows?project=p+%26+2');
 assert.equal(back({from:'workflow',fromProject:'original',projectId:'other'}),'/#/workflows?project=original');
 assert.equal(back({from:'activity',projectId:'p'}),'/#/activity');
 assert.equal(back({from:'control'}),'/#/control');
 assert.equal(back({projectId:'p'}),'/#/workflows?project=p');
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
