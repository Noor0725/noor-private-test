import test from 'node:test';import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';import fs from 'node:fs';import zlib from 'node:zlib';
import {handleNoor} from '../../lib/noor/service.mjs';
import {emptyPersonalWorkspace} from '../../public/js/personal-workspace.js';
import {runForProject} from '../../public/js/workspace-model.js';
const migration=fs.readFileSync(new URL('../../drizzle/0000_pretty_punisher.sql',import.meta.url),'utf8');
function setup(){
 const sql=new DatabaseSync(':memory:');sql.exec(migration);
 const db={
  failBatch:false,
  prepare(query){return {bind(...args){return {
   first(){return sql.prepare(query).get(...args)||null;},
   all(){return {results:sql.prepare(query).all(...args)};},
   run(){return {meta:{changes:sql.prepare(query).run(...args).changes}};}
  };}};},
  async batch(items){sql.exec('BEGIN');try{const results=items.map(item=>item.run());if(db.failBatch){db.failBatch=false;throw Error('test write failure');}sql.exec('COMMIT');return results;}catch(e){sql.exec('ROLLBACK');throw e;}}
 };
 const objects=new Map();const bucket={fail:false,async put(k,v){if(this.fail)throw Error('test R2 unavailable');objects.set(k,new Uint8Array(v));},async get(k){return objects.has(k)?{body:objects.get(k)}:null;}};
 return {env:{DB:db,BUCKET:bucket},sql,objects};
}
const origin='https://noor.example';const id=()=>crypto.randomUUID();
async function req(env,path,body,owner='a',extra={}){const request=new Request(origin+'/api/noor/'+path,{method:body===undefined?'GET':'POST',headers:{origin,'Content-Type':'application/json','X-Noor-Request':'1',...extra.headers},...(body===undefined?{}:{body:JSON.stringify(body)}),...extra});const response=await handleNoor(request,env,owner);let value;try{value=await response.clone().json();}catch{value=new Uint8Array(await response.clone().arrayBuffer());}return {status:response.status,value,response};}
async function command(env,action,args={},revision,operationId=id(),owner='a'){if(revision===undefined)revision=(await req(env,'state',undefined,owner)).value.revision;return req(env,'command',{action,args,expectedRevision:revision,operationId},owner);}
const project={name:'合成项目',category:'软件开发',owner:'本人'};
const file=async(env,name='source.txt',bytes=new TextEncoder().encode('合成来源'),owner='a',uploadId=id())=>req(env,'files',undefined,owner,{method:'POST',headers:{origin,'X-Noor-Request':'1','X-Upload-Id':uploadId,'X-File-Name':encodeURIComponent(name),'Content-Type':name.endsWith('.png')?'image/png':'text/plain'},body:bytes});

import {streamMarkup,matchesStreamField} from '../../public/js/dynamic-stream.js';
import {renderPage,overview} from '../../public/js/workflow-views.js';
import {createDraftStore} from '../../public/js/form-drafts.js';
globalThis.document={documentElement:{dataset:{dynamicOnly:"true"}},getElementById:()=>null,querySelectorAll:()=>[]};
const render=(d,section='overview',q={})=>streamMarkup(d,[section],new URLSearchParams(q),renderPage,overview);
function validStream(html){const ids=[...html.matchAll(/\sid="([^"]+)"/g)].map(x=>x[1]);assert.equal(ids.length,new Set(ids).size,'duplicate DOM ids');assert.deepEqual([...html.matchAll(/<section class="dynamic-chapter[^"]*" id="chapter-([^"]+)"/g)].map(m=>m[1]),['overview','projects','workflows','activity','artifacts','library','agents']);}
test('isolated writes render the chapter stream: edit, source, version, reviews, handoff, settings and backup',async()=>{
 const {env,sql}=setup();const run=async(a,args)=>{const r=await command(env,a,args);assert.equal(r.status,200,JSON.stringify(r.value));validStream(render(r.value.data));return r.value.result;};
 try{
 const p=await run('projectCreate',project);
 await run('projectEdit',{projectId:p.id,values:{...project,description:'动态隔离编辑',acceptance:'合成验收'}});
 const m=await run('sourceCreate',{name:'动态隔离需求',source:'合成测试',content:'原始输入'});
 await run('referenceSave',{projectId:p.id,materialId:m.id,versionId:m.currentVersionId});
 const f=await run('artifactCreate',{projectId:p.id,name:'动态隔离结果.md',content:'初版',summary:'合成'});
 const v=await run('versionCreate',{fileId:f.id,content:'动态版本正文',summary:'修改版'});
 for(const kind of ['内容审核','初稿定版']){const a=await run('reviewSubmit',{fileId:f.id,versionId:v.id,kind,question:'仅合成核对'});validStream(render((await req(env,'state')).value.data,'approvals',{selected:a.id,project:p.id}));await run('reviewDecide',{approvalId:a.id,decision:'confirmed',comment:'隔离验收'});}
 await run('handoffSave',{projectId:p.id,recipient:'本人',note:'仅记录，不外发'});
 await run('preferences',{density:'compact',reducedMotion:true});
 const snap=(await req(env,'state')).value;assert.ok(runForProject(snap.data,p.id).currentHandoff);assert.equal(snap.data.projects[0].description,'动态隔离编辑');assert.equal(snap.data.preferences.reducedMotion,true);
 const backup=await req(env,'backup',{expectedRevision:snap.revision});assert.equal(backup.status,200);assert.equal(backup.value.data.projects[0].id,p.id);
 const ahtml=render(snap.data,'artifacts',{q:'动态隔离结果',selected:f.id,version:v.id});validStream(ahtml);assert.match(ahtml,/动态版本正文/);
 const lhtml=render(snap.data,'library',{q:'动态隔离需求',selected:m.id});validStream(lhtml);assert.match(lhtml,/原始输入/);
 for (const [chapter,keyword] of [['artifacts','动态隔离结果'],['library','动态隔离需求']]) {
   const encoded=lhtml.match(new RegExp('id="chapter-'+chapter+'"[^>]*data-context="([^"]+)"'))[1];
   assert.equal(new URLSearchParams(decodeURIComponent(encoded).split('?')[1]).get('q'),keyword);
 }
 assert.match(render(snap.data,'library',{view:'files',q:'动态隔离需求'}),/name="q"[^>]*value="动态隔离需求"/);
 }finally{sql.close();}
});
test('review and modal drafts are identity scoped and returned copies cannot alter stored drafts',()=>{
 const d=createDraftStore();d.save('review-comment',{aid:'first'},{comment:'first only'});assert.equal(d.read('review-comment',{aid:'second'}),null);
 d.save('personal-project-form',{project:'one'},{description:'keep after cancel'});assert.equal(d.read('personal-project-form',{project:'two'}),null);const copy=d.read('personal-project-form',{project:'one'});copy.description='changed';assert.equal(d.read('personal-project-form',{project:'one'}).description,'keep after cancel');
 const saved={key:'q',context:'library?selected=one',form:'library'},field={name:'q',form:{dataset:{filter:'library'}}};assert.equal(matchesStreamField(saved,{dataset:{context:'library?selected=one'}},field),true);assert.equal(matchesStreamField(saved,{dataset:{context:'library?selected=two'}},field),false);assert.equal(matchesStreamField(saved,{dataset:{context:saved.context}},{...field,form:{dataset:{filter:'artifacts'}}}),false);assert.equal(matchesStreamField({...saved,key:'review-comment'},{dataset:{context:saved.context}},{...field,id:'review-comment'}),false);
});
