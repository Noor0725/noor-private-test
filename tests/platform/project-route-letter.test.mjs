import test from 'node:test';
import assert from 'node:assert/strict';
import {projectPathHash,projectHref,letterReturnTarget,letterStartsOpen} from '../../public/js/project-route.js';
import {saveLetterPreview,takeLetterPreview,selectProjectLetter} from '../../public/js/letter-transfer.js';
import {emptyPersonalWorkspace,createPersonalProject} from '../../public/js/personal-workspace.js';
import {startProjectRounds} from '../../public/js/project-rounds.js';
import {cacheProjectEntry,readProjectEntry,projectEntryId,validProjectPalette} from '../../public/js/project-entry.js';
import {projectScenePalette} from '../../public/js/round-scene.js';

test('project paths resolve to their own chapter or detail',()=>{
 for(const path of ['/projects','/projects/','/projects/index.html'])assert.equal(projectPathHash(path),'#/projects');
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
 assert.equal(back({projectId:'p'}),'/#/projects/p');
 assert.equal(back({from:'workflow',projectId:'p',fromQuery:'project=p&round=1'}),'/#/workflows?project=p&round=1');
 assert.equal(back({from:'activity',projectId:'p',fromQuery:'project=p&selected=event-2'}),'/#/activity?project=p&selected=event-2');
 assert.equal(back({from:'control',projectId:'p'}),'/#/control');
});
test('project links start on the cover and choose the addressed letter or latest round',()=>{
 for(const query of ['','jobId=round%3A1','approvalId=pending','screen=1','queue=1&filter=registered']){
  const scoped=new URLSearchParams(query);scoped.set('projectId','p');
  assert.equal(letterStartsOpen(scoped,'#round:1'),false);
 }
 assert.equal(letterStartsOpen(new URLSearchParams('jobId=general')),true);
 const old={id:'round:1',round:1,at:'2026-12-01'},latest={id:'round:2',round:2,at:'2026-11-30'};
 const review={id:'review',review:{id:'pending'},at:'2026-12-03'};
 const jobs=[review,old,latest];
 assert.equal(selectProjectLetter(jobs,{}),latest);
 assert.equal(selectProjectLetter(jobs,{id:'round:1',approval:'pending'}),old);
 assert.equal(selectProjectLetter(jobs,{id:'missing',approval:'pending'}),undefined);
 assert.equal(selectProjectLetter(jobs,{approval:'pending'}),review);
 assert.equal(selectProjectLetter([review],{}),review);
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
test('the cached first paint uses the selected project records and photograph palette',()=>{
 const data=emptyPersonalWorkspace(),at='2026-12-02T00:00:00Z';
 for(const [id,name] of [['p-2','当前项目'],['other','其他项目']]){
  createPersonalProject(data,{name,category:'软件开发'},at,id);
  startProjectRounds(data,id,'本轮需求',at);
 }
 const memory=new Map(),storage={getItem:key=>memory.get(key),setItem:(key,value)=>memory.set(key,value)};
 const id=projectEntryId(projectHref('p-2',1)),scene='/assets/projects/revelation/clean-05.png';
 const palette=projectScenePalette(scene);
 cacheProjectEntry(storage,id,data,scene,palette);
 const entry=readProjectEntry(storage,id);
 assert.equal(id,'p-2');assert.equal(projectEntryId(projectHref('p & 2',1)),'p & 2');assert.equal(entry.scene,scene);
 assert(validProjectPalette(entry.palette));
 assert.deepEqual(entry.palette,{rgb:'78 107 140',opacity:'0.815'});
 assert.deepEqual(entry.data.projectRounds.map(record=>record.projectId),[id]);
 assert(entry.data.activities.every(row=>row.projectId===id));
 assert.equal(readProjectEntry(storage,'other'),null);
 assert.equal(readProjectEntry(storage,id,entry.at+30*60*1000),null);
});
