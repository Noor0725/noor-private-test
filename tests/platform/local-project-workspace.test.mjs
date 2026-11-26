import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {LOCAL_PROJECT_KEY,LOCAL_PROJECT_SOURCE_KEY,LOCAL_PROJECT_FORMAT,createLocalProjectStore,readLocalProjectSource,rememberLocalProjectSource,localProjectActionAllowed,localProjectFormAllowed,localProjectRoute,resetProjectSourceContexts,revealSavedLocalProject,localProjectForm,localProjectSourceMarkup,syncLocalProjectSourceBar} from '../../public/js/local-project-workspace.js';
import {PERSONAL_STORAGE_KEY,WORKSPACE_SELECTION_KEY} from '../../public/js/personal-workspace.js';
import {readRoute} from '../../public/js/detail-navigation.js';
import {STORAGE_KEY,counts} from '../../public/js/workflow-model.js';
import {renderPage,overview} from '../../public/js/workflow-views.js';

const now='2026-11-07T15:00:00.000Z';
const input=(number=1)=>({name:`真实项目 ${number}`,category:'个人项目',owner:'本人',deadline:'2026-12-01',description:`项目目标 ${number}`,acceptance:'本人核对目标完成',stage:'需求整理',next:'明确下一步'});
function memoryStorage(initial={}){
 const values=new Map(Object.entries(initial)),reads=[],writes=[];
 return {values,reads,writes,getItem(key){reads.push(key);return values.get(key)??null;},setItem(key,value){writes.push([key,value]);values.set(key,String(value));}};
}
function serialLocks(){
 let queue=Promise.resolve();const calls=[];
 return {calls,request(name,options,callback){calls.push([name,options]);const next=queue.then(callback);queue=next.catch(()=>{});return next;}};
}
const storeFor=(storage=memoryStorage(),locks=serialLocks())=>({storage,locks,store:createLocalProjectStore({storage,locks})});
const create=(store,snapshot,n=1)=>store.saveProject({scope:'local',expectedRaw:snapshot.raw,input:input(n),now,id:`project-${n}`});

test('new namespace starts genuinely empty without reading or migrating any demo or personal data',()=>{
 const initial={[PERSONAL_STORAGE_KEY]:'private older data',[WORKSPACE_SELECTION_KEY]:'personal',[STORAGE_KEY]:'synthetic demo'};
 const {store,storage}=storeFor(memoryStorage(initial));
 assert.deepEqual(store.read().data.projects,[]);assert.equal(readLocalProjectSource(storage),'demo');
 assert.deepEqual(storage.reads,[LOCAL_PROJECT_KEY,LOCAL_PROJECT_SOURCE_KEY]);assert.deepEqual(Object.fromEntries(storage.values),initial);assert.equal(storage.writes.length,0);
});

test('zero local projects renders an honest empty workflow with no sample fallback',()=>{
 const {store}=storeFor(),data=store.read().data;
 const workflow=renderPage(data,['workflows'],new URLSearchParams());
 const controls=localProjectSourceMarkup({scope:'local',projects:data.projects});
 assert.doesNotMatch(workflow,/data-workflow-project=|data-workflow-step=|workflow-node-/);
 assert.match(controls,/0 个本地项目/);assert.match(controls,/从第一个项目开始/);assert.match(controls,/data-action="new-project"/);
 assert.match(controls,/仅保存在当前浏览器/);assert.match(controls,/清除浏览器数据可能丢失/);
 assert.deepEqual(data.projects,[]);
});

for(const total of [1,10,25])test(`${total} projects persist, reload, edit and render from one shared real dataset`,async()=>{
 const {store,storage}=storeFor();let snapshot=store.read();
 for(let n=1;n<=total;n++)snapshot=await create(store,snapshot,n);
 const fresh=createLocalProjectStore({storage,locks:serialLocks()}).read();
 assert.equal(fresh.revision,total);assert.equal(counts(fresh.data).projects,total);assert.equal(fresh.data.isDemo,false);
 assert.deepEqual(fresh.data.projects,snapshot.data.projects);assert.equal(fresh.data.activities.length,total);
 assert.deepEqual(fresh.data.tasks,[]);assert.deepEqual(fresh.data.files,[]);assert.deepEqual(fresh.data.approvals,[]);
 const edited=await store.saveProject({scope:'local',expectedRaw:fresh.raw,projectId:`project-${total}`,input:{...input(total),name:'已编辑项目',stage:'准备拍摄',next:'核对镜头清单'},now,id:`edit-${total}`});
 assert.equal(edited.data.projects.length,total);assert.equal(store.read().data.projects.at(-1).name,'已编辑项目');
 assert.equal(fresh.data.projects.at(-1).name,`真实项目 ${total}`,'the prior in-memory snapshot is not mutated');
 const detailed=renderPage(edited.data,['projects',`project-${total}`],new URLSearchParams());
 const workflow=renderPage(edited.data,['workflows'],new URLSearchParams({project:`project-${total}`}));
 assert.match(detailed,/已编辑项目/);assert.match(detailed,/准备拍摄/);assert.match(workflow,/已编辑项目/);assert.match(workflow,/核对镜头清单/);
 assert.match(overview(edited.data).projects,/已编辑项目/);
 const controls=localProjectSourceMarkup({scope:'local',projects:edited.data.projects});
 assert.match(controls,new RegExp(`${total} 个本地项目`));assert.equal((controls.match(/<option value="project-/g)||[]).length,total);
 assert.ok(storage.writes.every(([key])=>key===LOCAL_PROJECT_KEY));
});

test('saved source selection is independent and never changes data on toggling',async()=>{
 const {store,storage}=storeFor();await create(store,store.read());const raw=store.read().raw;
 rememberLocalProjectSource(storage,'local');assert.equal(readLocalProjectSource(storage),'local');
 rememberLocalProjectSource(storage,'demo');assert.equal(readLocalProjectSource(storage),'demo');
 assert.equal(store.read().raw,raw);assert.throws(()=>rememberLocalProjectSource(storage,'personal'),/请选择/);
});

test('demo scope rejects all local writes and cannot mutate the sample or legacy personal store',async()=>{
 const {store,storage}=storeFor(memoryStorage({[STORAGE_KEY]:'demo-untouched',[PERSONAL_STORAGE_KEY]:'personal-untouched'}));
 await assert.rejects(store.saveProject({scope:'demo',expectedRaw:null,input:input(),now,id:'project-1'}),error=>error.code==='scope');
 assert.equal(storage.writes.length,0);assert.equal(storage.values.get(STORAGE_KEY),'demo-untouched');assert.equal(storage.values.get(PERSONAL_STORAGE_KEY),'personal-untouched');
});

test('Web Locks serialize truly concurrent tabs; loser keeps its inputs and cannot overwrite winner',async()=>{
 const storage=memoryStorage(),locks=serialLocks(),a=createLocalProjectStore({storage,locks}),b=createLocalProjectStore({storage,locks});
 const aRead=a.read(),bRead=b.read(),bInput=input(2);
 const results=await Promise.allSettled([create(a,aRead,1),b.saveProject({scope:'local',expectedRaw:bRead.raw,input:bInput,now,id:'project-2'})]);
 assert.equal(results[0].status,'fulfilled');assert.equal(results[1].status,'rejected');assert.equal(results[1].reason.code,'conflict');
 assert.equal(a.read().data.projects.length,1);assert.equal(a.read().data.projects[0].name,input(1).name);assert.deepEqual(bInput,input(2));
 const retried=await create(b,b.read(),2);assert.equal(retried.data.projects.length,2);
 assert.ok(locks.calls.every(([name,options])=>name===LOCAL_PROJECT_KEY&&options.mode==='exclusive'));
});

test('stale edit and external clearing both fail before writing',async()=>{
 const {store,storage}=storeFor();const first=await create(store,store.read());
 const newer=await store.saveProject({scope:'local',expectedRaw:first.raw,projectId:'project-1',input:{...input(),stage:'最新阶段'},now,id:'event-new'});
 const writeCount=storage.writes.length;
 await assert.rejects(store.saveProject({scope:'local',expectedRaw:first.raw,projectId:'project-1',input:{...input(),stage:'旧标签页修改'},now,id:'event-old'}),error=>error.code==='conflict');
 assert.equal(storage.writes.length,writeCount);assert.equal(store.read().data.projects[0].stage,'最新阶段');
 storage.values.delete(LOCAL_PROJECT_KEY);
 await assert.rejects(create(store,newer,2),error=>error.code==='conflict');assert.equal(storage.values.has(LOCAL_PROJECT_KEY),false);
});

test('quota failure preserves prior saved record, input object and prior in-memory state',async()=>{
 const {store,storage}=storeFor();const first=await create(store,store.read());const before=JSON.stringify(first.data),incoming={...input(),name:'不能丢失的修改'};
 storage.setItem=()=>{throw Object.assign(Error('full'),{name:'QuotaExceededError'});};
 await assert.rejects(store.saveProject({scope:'local',expectedRaw:first.raw,projectId:'project-1',input:incoming,now,id:'edit-quota'}),error=>error.code==='storage'&&/空间不足/.test(error.message));
 assert.equal(store.read().raw,first.raw);assert.equal(JSON.stringify(first.data),before);assert.equal(incoming.name,'不能丢失的修改');
});

test('denied storage and unsupported locks fail closed with useful feedback',async()=>{
 const bad={getItem(){throw Object.assign(Error('denied'),{name:'SecurityError'});},setItem(){throw Error('must not write');}};
 const store=createLocalProjectStore({storage:bad,locks:serialLocks()});assert.throws(()=>store.read(),/存储权限/);assert.equal(readLocalProjectSource(bad),'demo');
 const storage=memoryStorage(),unsupported=createLocalProjectStore({storage});
 await assert.rejects(create(unsupported,unsupported.read()),error=>error.code==='lock');assert.equal(storage.writes.length,0);
});

test('damaged or wrong-kind local records are never replaced; raw backup stays exportable',async()=>{
 for(const raw of ['{not-json',JSON.stringify({isDemo:true}),JSON.stringify({format:LOCAL_PROJECT_FORMAT,revision:1,data:{isDemo:true}})]){
  const {store,storage}=storeFor(memoryStorage({[LOCAL_PROJECT_KEY]:raw}));assert.throws(()=>store.read(),error=>error.code==='invalid');
  assert.equal(store.backup(),raw);await assert.rejects(create(store,{raw},2),error=>error.code==='invalid');assert.equal(storage.writes.length,0);
 }
});

test('backup contains all saved project records, with no API request or storage mutation',async()=>{
 const {store,storage}=storeFor();let snapshot=store.read();for(let n=1;n<=10;n++)snapshot=await create(store,snapshot,n);
 const writes=storage.writes.length,backup=JSON.parse(store.backup());assert.equal(backup.format,LOCAL_PROJECT_FORMAT);assert.deepEqual(backup.data,snapshot.data);assert.equal(storage.writes.length,writes);
});

test('invalid values never produce a partial write and user strings are HTML escaped in controls and details',async()=>{
 const {store,storage}=storeFor();const snapshot=store.read();
 await assert.rejects(store.saveProject({scope:'local',expectedRaw:null,input:{...input(),name:''},now,id:'bad'}),/项目名称/);assert.equal(storage.writes.length,0);
 const hostile='"><img src=x onerror=alert(1)> & </textarea><script>bad()</script>';
 const saved=await store.saveProject({scope:'local',expectedRaw:snapshot.raw,input:{...input(),name:hostile,description:hostile},now,id:'safe-project'});
 for(const html of [localProjectForm(saved.project),localProjectSourceMarkup({scope:'local',projects:saved.data.projects}),renderPage(saved.data,['projects','safe-project'],new URLSearchParams())]){
  assert.doesNotMatch(html,/<img src=x|<script>bad|<\/textarea><script>/);assert.match(html,/&lt;img/);
 }
});

test('only the local project form and create/edit actions are enabled; all cloud and agent mutations stay closed',()=>{
 for(const scope of ['demo','personal','local'])for(const action of ['new-project','edit-project','file-source','agent-register','agent-report','handoff','submit-version','new-task','export','reset','confirm-reset','import-backup']){
  assert.equal(localProjectActionAllowed(scope,action),scope==='local'&&['new-project','edit-project'].includes(action));
 }
 for(const id of ['local-project-form','personal-project-form','file-source-form','personal-review-form','agent-report-form','template-form'])assert.equal(localProjectFormAllowed('local',id),id==='local-project-form');
 assert.equal(localProjectFormAllowed('demo','local-project-form'),false);
 const sourceCode=fs.readFileSync(new URL('../../public/js/local-project-workspace.js',import.meta.url),'utf8');
 assert.doesNotMatch(sourceCode,/\b(?:fetch|cloudCommand|cloudRequest|uploadFile|restoreCloud|XMLHttpRequest|sendBeacon)\s*\(/);
 assert.doesNotMatch(sourceCode,/removeItem\s*\(|clear\s*\(/);
 const app=fs.readFileSync(new URL('../../public/js/app.js',import.meta.url),'utf8');
 assert.match(app,/if\(localProjectFormAllowed\(state\.scope,form\.id\)\)\{await saveLocalProjectForm\(form\);return;\}/);
 assert.match(app,/async function cloudMutate\(action,args\)\{if\(state\.scope!=='personal'\)throw/);
 const formBranch=app.slice(app.indexOf('async function saveLocalProjectForm'),app.indexOf('function mountLocalProjectControls'));
 assert.doesNotMatch(formBranch,/cloudCommand|cloudMutate|cloudForm|uploadFile|fetch\(/);
 assert.doesNotMatch(app,/mountLocalProjectPanel|local-project-panel/);
});

function retainedBusinessBody(){
 const business={identity:'unchanged workflow body'};
 const host={business,bar:null,insertions:0,replacements:0,querySelector(selector){assert.equal(selector,':scope > [data-project-source-bar]');return this.bar;},insertAdjacentHTML(position,html){assert.equal(position,'afterbegin');assert.equal(this.bar,null,'never insert a duplicate source bar');this.insertions++;this.bar=node(html);}};
 const node=html=>({html,set outerHTML(next){host.replacements++;host.bar=node(next);}});
 return host;
}

test('retained business body gets loading/error source updates and unchanged refresh keeps the same bar',()=>{
 const host=retainedBusinessBody(),business=host.business,projects=[{id:'p1',name:'项目一'}];
 const first=syncLocalProjectSourceBar(host,{scope:'local',projects});
 assert.equal(syncLocalProjectSourceBar(host,{scope:'local',projects}),first);
 assert.equal(host.replacements,0);assert.equal(host.insertions,1);
 syncLocalProjectSourceBar(host,{scope:'local',projects,loading:true});
 assert.match(host.bar.html,/读取中/);assert.match(host.bar.html,/data-project-source="local" aria-pressed="true" disabled/);
 syncLocalProjectSourceBar(host,{scope:'local',projects,error:true});
 assert.match(host.bar.html,/data-action="new-project" disabled/);assert.match(host.bar.html,/data-local-project-editor[^>]* disabled/);
 assert.match(host.bar.html,/data-action="local-project-backup">/,'backup stays available on read error');
 syncLocalProjectSourceBar(host,{scope:'local',projects,error:false});
 assert.match(host.bar.html,/data-action="new-project">/);assert.doesNotMatch(host.bar.html,/data-action="new-project" disabled/);
 assert.equal(host.business,business);assert.equal(host.insertions,1);assert.equal(host.replacements,3);
});

test('retained business body updates project count, edited names, picker options and source without duplicates',()=>{
 const host=retainedBusinessBody(),business=host.business;
 syncLocalProjectSourceBar(host,{scope:'demo',projects:[{id:'sample',name:'只读示例'}]});
 assert.match(host.bar.html,/只读合成示例/);assert.doesNotMatch(host.bar.html,/data-action="new-project"/);
 syncLocalProjectSourceBar(host,{scope:'local',projects:[]});
 assert.match(host.bar.html,/0 个本地项目/);assert.match(host.bar.html,/从第一个项目开始/);
 const projects=Array.from({length:25},(_,n)=>({id:`p${n}`,name:`本地项目 ${n}`}));
 syncLocalProjectSourceBar(host,{scope:'local',projects});
 assert.match(host.bar.html,/25 个本地项目/);assert.equal((host.bar.html.match(/<option value="p/g)||[]).length,25);
 projects[0].name='已编辑名称';syncLocalProjectSourceBar(host,{scope:'local',projects});
 assert.match(host.bar.html,/<option value="p0">已编辑名称<\/option>/);
 syncLocalProjectSourceBar(host,{scope:'demo',projects:[{id:'sample',name:'只读示例'}]});
 assert.match(host.bar.html,/1 个示例项目/);assert.match(host.bar.html,/data-project-source="demo" aria-pressed="true"/);assert.doesNotMatch(host.bar.html,/已编辑名称|data-local-project-editor/);
 assert.equal(host.business,business);assert.equal(host.insertions,1);assert.equal(host.replacements,4);
 const app=fs.readFileSync(new URL('../../public/js/app.js',import.meta.url),'utf8');
 assert.doesNotMatch(app,/local-project-source-bar/);
});

test('source changes drop every record route context even when an ID happens to exist in both sources',async()=>{
 const {store}=storeFor(),snapshot=await create(store,store.read());
 for(const hash of ['#/workflows?project=ppt&step=draft&selected=demo-file&task=t1&version=v1&template=lesson&page=4','#/projects/project-1?tab=tasks&selected=demo-task','#/library?selected=demo-source&version=old&project=ppt']){
  const before=readRoute(hash),safe=localProjectRoute(snapshot.data,before,{reset:true});
  assert.deepEqual(safe.path,[before.path[0]]);assert.equal(safe.q.size,0);assert.equal(safe.hash,'#/'+before.path[0]);assert.equal(before.hash,hash);assert.equal(readRoute(hash).q.toString(),before.q.toString());
 }
});

test('reload repairs stale local deep links and preserves valid local project selection',async()=>{
 const {store}=storeFor(),empty=store.read().data;
 const cleared=localProjectRoute(empty,readRoute('#/workflows?project=ppt&step=draft&task=demo-task&selected=demo-file&version=v1'));
 assert.equal(cleared.hash,'#/workflows');
 const saved=await create(store,store.read());
 const repaired=localProjectRoute(saved.data,readRoute('#/workflows?project=ppt&step=draft'));
 assert.equal(repaired.hash,'#/workflows');
 const html=renderPage(saved.data,repaired.path,repaired.q);assert.match(html,/真实项目 1/);assert.match(html,/data-reference-workflow/);assert.doesNotMatch(html,/未找到指定项目/);
 const valid=localProjectRoute(saved.data,readRoute('#/workflows?project=project-1&step=inputs&density=compact'));
 assert.equal(valid.hash,'#/workflows?project=project-1&step=inputs&density=compact');
 assert.equal(localProjectRoute(saved.data,readRoute('#/projects/ppt?tab=tasks')).hash,'#/projects');
});

test('Back to an old local ID while viewing demo also returns safely to the demo chapter',()=>{
 const {store}=storeFor(),demo={...store.read().data,projects:[{id:'ppt',name:'只读示例'}]};
 assert.equal(localProjectRoute(demo,readRoute('#/projects/project-local-only?tab=tasks')).hash,'#/projects');
 assert.equal(localProjectRoute(demo,readRoute('#/workflows?project=project-local-only&step=inputs')).hash,'#/workflows');
 assert.equal(localProjectRoute(demo,readRoute('#/workflows?project=ppt&step=inputs')).hash,'#/workflows?project=ppt&step=inputs');
 const app=fs.readFileSync(new URL('../../public/js/app.js',import.meta.url),'utf8');
 assert.match(app,/\['local','demo'\]\.includes\(state\.scope\)&&state\.hasLoaded/);
});

test('actual stream drops stale hidden chapter contexts when switching to empty local then creating the first project',async()=>{
 const stream=await import('../../public/js/dynamic-stream.js');
 const blankOverview=()=>({c:{pending:0,projects:0,blocked:0,files:0}});
 for(const [chapter] of stream.chapters)stream.streamMarkup({},chapter==='projects'?['projects','demo-project']:[chapter],new URLSearchParams('project=ppt&selected=demo-file&task=demo-task&version=old'),()=>'',blankOverview);
 resetProjectSourceContexts(stream);
 const {store}=storeFor();
 const emptyMarkup=stream.streamMarkup(store.read().data,['workflows'],new URLSearchParams(),renderPage,overview);
 assert.doesNotMatch(emptyMarkup,/project%3Dppt|selected%3Ddemo-file|projects%2Fdemo-project/);
 const first=await create(store,store.read());
 const markup=stream.streamMarkup(first.data,['projects'],new URLSearchParams(),renderPage,overview);
 assert.doesNotMatch(markup,/project%3Dppt|selected%3Ddemo-file|task%3Ddemo-task|未找到指定项目/);
 assert.match(markup,/data-context="workflows%3F"/);assert.match(markup,/data-reference-workflow/);assert.match(markup,/真实项目 1/);
 assert.deepEqual(store.read().data.projects,first.data.projects);
 resetProjectSourceContexts(stream);
});

test('actual source-switch handler clears URL and stream contexts before the first local load/render',async()=>{
 const app=fs.readFileSync(new URL('../../public/js/app.js',import.meta.url),'utf8');
 const implementation=app.slice(app.indexOf('async function switchProjectSource('),app.indexOf('function localProjectDialog('));
 const {store}=storeFor(),events=[];let hash='#/workflows?project=ppt&step=draft',cleared=false;
 const context={state:{scope:'demo',loading:false,data:store.read().data},localSaving:false,localSnapshot:null,navigationGeneration:0,queuedRender:true,
  route:()=>readRoute(hash),localProjectRoute,localProjectStorage:{},rememberLocalProjectSource:()=>{},blank:()=>store.read().data,
  captureStream:()=>events.push('stop'),pageTransition:{cancel:()=>events.push('cancel')},close:options=>{assert.equal(options.restoreFocus,false);events.push('close');},
  stream:{},resetProjectSourceContexts:()=>{cleared=true;events.push('clear-contexts');},replaceProjectLocation:next=>{hash=next;events.push('replace-url');},
  load:async()=>{assert.equal(hash,'#/workflows');assert.equal(cleared,true);assert.equal(context.state.scope,'local');events.push('load');},requestAnimationFrame:()=>{},toast:()=>{}};
 vm.runInNewContext(implementation,context);await context.switchProjectSource('local');
 assert.ok(events.indexOf('clear-contexts')<events.indexOf('load'));assert.ok(events.indexOf('replace-url')<events.indexOf('load'));
 assert.equal(context.state.scope,'local');assert.equal(hash,'#/workflows');
});

test('successful local save stops old observers, suppresses old dialog focus and commits detail without animation frames',()=>{
 const app=fs.readFileSync(new URL('../../public/js/app.js',import.meta.url),'utf8');
 const implementation=app.slice(app.indexOf('function navigatePage('),app.indexOf('function render(){'));
 const events=[],context={navigationGeneration:0,queuedRender:true,pageTransition:{cancel:()=>events.push('cancel-curtain'),run:()=>{throw Error('local save must not wait for RAF');}},renderView:()=>events.push('render-detail')};
 vm.runInNewContext(implementation,context);
 let destination;
 revealSavedLocalProject('project-new',{capture:()=>events.push('stop-stream'),close:options=>{assert.equal(options.restoreFocus,false);events.push('close-no-focus');},navigate:(href,options)=>{destination=href;events.push('navigate');context.navigatePage(options);}});
 assert.equal(destination,'#/projects/project-new');assert.deepEqual(events,['stop-stream','close-no-focus','navigate','cancel-curtain','render-detail']);assert.equal(context.queuedRender,false);
 assert.match(app,/if\(shouldRestore\)restoreFocus\(\)/);
 assert.match(app,/revealSavedLocalProject\(result\.project\.id/);
});

 test('portable backups merge new projects, reject duplicate IDs, and never partially import',async()=>{
  const a=storeFor(),b=storeFor();await create(a.store,a.store.read(),1);await create(b.store,b.store.read(),2);
  const imported=await a.store.importProjects({expectedRaw:a.store.read().raw,text:b.store.backup(),now});
  assert.deepEqual(imported.data.projects.map(p=>p.id),['project-1','project-2']);
  const raw=imported.raw;
  await assert.rejects(a.store.importProjects({expectedRaw:raw,text:b.store.backup(),now}),/相同项目标识/);
  assert.equal(a.store.read().raw,raw);
  const corrupt=JSON.parse(b.store.backup());corrupt.data.projects[0].name=null;
  await assert.rejects(a.store.importProjects({expectedRaw:raw,text:JSON.stringify(corrupt),now}));assert.equal(a.store.read().raw,raw);
  await assert.rejects(a.store.importProjects({expectedRaw:null,text:b.store.backup(),now}),/其他标签页/);
 });
