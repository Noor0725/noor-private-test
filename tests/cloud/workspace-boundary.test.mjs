import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyPersonalWorkspace} from '../../public/js/personal-workspace.js';
import {validatePersonalWorkspace} from '../../public/js/personal-schema.js';
import {replaceFromPreview, PERSONAL_STORAGE_KEY} from '../../public/js/backup.js';

test('disk validation keeps scope, schema, and nested agent checks', () => {
 const data=emptyPersonalWorkspace();
 assert.equal(validatePersonalWorkspace(data),data);
 assert.throws(()=>validatePersonalWorkspace({...data,isDemo:true}),/个人工作区/);
 assert.throws(()=>validatePersonalWorkspace({...data,workspace:null}),/资料结构缺失/);
 assert.throws(()=>validatePersonalWorkspace({...data,agentWork:{schema:1,jobs:[{}]}}));
});

test('restoring the v2 personal key compares again before committing a validated snapshot', () => {
 const data=emptyPersonalWorkspace();
 const confirmed={downloaded:true,confirmed:true};
 const writes=[];
 let reads=0;
 const storage={getItem:key=>{assert.equal(key,'noor.personal.workspace.v2');return ++reads===1?'before':'newer';},
  setItem:(key,raw)=>writes.push([key,raw])};
 assert.throws(()=>replaceFromPreview(storage,data,confirmed,'before'),/其他标签页/);
 assert.throws(()=>replaceFromPreview(storage,{...data,surprise:true},confirmed,'newer'));
 assert.deepEqual(writes,[]);
 const raw=replaceFromPreview(storage,data,confirmed,'newer');
 assert.deepEqual(JSON.parse(raw),data);
 assert.deepEqual(writes,[[PERSONAL_STORAGE_KEY,raw]]);
});
