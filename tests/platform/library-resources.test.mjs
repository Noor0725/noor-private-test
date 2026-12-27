import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {businessCategories} from '../../public/js/business-categories.js';
import {libraryResources,libraryResource,promptFields,filledPrompt,resourceHref,resourceShelves} from '../../public/js/library-resources.js';
import {promptForm,resourceMarkup} from '../../public/js/library-resource-view.js';
import {readRoute,detailPresentation,parentRoute} from '../../public/js/detail-navigation.js';
import {libraryPage} from '../../public/js/library-index.js';
import {libraryLoopItems} from '../../public/js/library-loop-view.js';
import {renderNightWorkspacePage} from '../../public/js/night-workspace.js';
import {renderPage} from '../../public/js/workflow-views.js';
import {escapeHtml,routeHref} from '../../public/js/markup.js';
import {orderTemplates} from '../../public/js/order-templates.js';
import {standardActions,templateCopyForm,orderStrip} from '../../public/js/order-views.js';
import {replySheet} from '../../public/js/order-replies.js';
import {emptyPersonalWorkspace} from '../../public/js/personal-workspace.js';
import {createSource,saveFileSource} from '../../public/js/workspace-model.js';
import {SOURCE_FILE_ACCEPT,attachmentFromBytes} from '../../public/js/local-files.js';
import {strictPersonal} from '../../public/js/personal-schema.js';

const data=emptyPersonalWorkspace();
const ui={e:escapeHtml,url:routeHref,a:(path,label,q)=>`<a href="${escapeHtml(routeHref(path,q))}">${label}</a>`,badge:escapeHtml};
const query=params=>new URLSearchParams({view:'files',...params});
const rows=(q,d=data)=>libraryPage(d,query(q)).entries.map(row=>row.material.id);
const show=(q,d=data)=>renderNightWorkspacePage(d,['library'],q,ui);

test('all shelf aliases resolve original templates and the operational catalogue without duplicating records',()=>{
  const before=structuredClone(data);
  const ids=rows({});
  assert.deepEqual(rows({shelf:'all'}),ids);
  assert.deepEqual(ids,[...orderTemplates,...libraryResources].map(t=>t.id));
  assert.equal(ids.length,new Set(ids).size);
  assert.deepEqual(rows({shelf:'templates'}),orderTemplates.map(t=>t.id));
  assert.deepEqual(rows({shelf:'incoming'}),[]);
  assert.deepEqual(rows({shelf:'final'}),[]);
  assert.equal(rows({shelf:'unknown'}).length,0);
  for(const [category] of businessCategories){
    const filtered=rows({shelf:'all',category});
    assert.deepEqual(filtered,rows({category}));
    for(const {id:shelf} of resourceShelves)assert.ok(rows({shelf,category}).length);
  }
  assert.deepEqual(data,before);
});

test('search reaches actual text and multiple normalized terms, without changing archive state',()=>{
  assert.deepEqual(rows({shelf:'format',q:'宋体   小四 摘要'}),['format-simple','format-bilingual']);
  assert.ok(rows({q:'ｗｐｓ 目录'}).includes('format-toc'));
  assert.deepEqual(rows({q:'文献综述',shelf:'prompt'}),['prompt-review']);
  const writing=rows({shelf:'prompt',q:'代写指令'});
  assert.deepEqual(rows({shelf:'prompt',q:'AI代写最新迭代指令'}),writing);
  for(const key of ['analysis','empirical','literature','opening','chapter','review','speech','report'])
    assert.ok(writing.includes('prompt-'+key));
  assert.equal(rows({shelf:'incoming',q:'小四'}).length,0);
  assert.equal(rows({shelf:'prompt',project:'absent'}).length,0);
  assert.equal(rows({shelf:'prompt',category:'video'}).includes('prompt-empirical'),false);
  const d=emptyPersonalWorkspace();
  createSource(d,{name:'手记',source:'本人',content:'查找折页内容'},'note-test');
  assert.deepEqual(rows({q:'折页',shelf:'incoming'},d),['note-test']);
});

test('catalogue searches find compact headings, working terms and local examples without reordering the default list',()=>{
  const original=rows({});
  const direct={
    'PPT制作':'sop-ppt','ｐｐｔ　制作':'sop-ppt','PPT  SOP':'sop-ppt','PPT制作SOP':'sop-ppt',
    '制作PPT':'sop-ppt','制作 PPT 的 SOP':'sop-ppt','PPT的SOP':'sop-ppt','制作PPT流程':'sop-ppt',
    '全流程SOP':'sop-order','检查PPT':'sop-ppt-check',
    'Word字号':'format-styles','WPS字体':'format-styles','Word排版规范':'format-styles',
    '图表编辑':'format-charts','图表底表':'format-charts','PPT排练':'format-show',
    '制作PPT提示词':'prompt-ppt-build','PPT制作提示词':'prompt-ppt-build','排版提示词':'prompt-format',
    'PPT提示词':'prompt-ppt-brief',
    'PPT排版':'format-slides','PPT图表':'format-charts','PPT验收单':'sop-ppt-check','PPT返修':'sop-ppt-check',
    'Word 排版':'format-styles','排版规范':'format-styles','字号字体':'format-styles','字体字号':'format-styles',
    '全流程':'sop-order','SOP':'sop-order','接单SOP':'sop-order','写作流程':'sop-writing','演讲稿报价':'sop-brief',
  };
  for(const [q,first] of Object.entries(direct))assert.equal(rows({q})[0],first,q);
  assert.deepEqual(rows({q:'论文格式'}),['format-styles','format-simple','format-bilingual']);
  const slideCards=rows({q:'PPT模板'});
  assert.deepEqual(slideCards.slice(0,8),['standard-pitch','standard-proposal','standard-defense','standard-lesson','standard-performance','standard-retrospective','standard-product','standard-portfolio']);
  assert.deepEqual(slideCards.slice(8),['standard-self-intro','standard-school-report','standard-finance']);
  assert.deepEqual(rows({q:'PPT制作',shelf:'prompt'}),['prompt-ppt-build']);
  assert.deepEqual(rows({q:'制作PPT',shelf:'prompt'}),['prompt-ppt-build']);
  assert.deepEqual(rows({q:'制作PPT',shelf:'incoming'}),[]);
  assert.equal(rows({q:'答辩PPT',shelf:'sop'})[0],'sop-defense');
  assert.deepEqual(rows({q:'PPT制作',category:'cad'}),[]);
  assert.deepEqual(rows({q:'PPT制作',project:'absent'}),[]);
  assert.deepEqual(rows({q:'PPT制作',shelf:'incoming'}),[]);
  assert.deepEqual(rows({q:'PPT制作 缺少的材料'}),[]);
  assert.deepEqual(rows({}),original);
});

test('each resource works as an isolated deep link, in static and dynamic readers, with a safe route back',()=>{
  for(const item of libraryResources){
    const href=resourceHref(item,item.categories[0]);
    const route=readRoute(href);
    assert.equal(detailPresentation(route),'page');
    const list=readRoute(parentRoute(route));
    assert.equal(detailPresentation(list),'page');
    const record=libraryPage(data,route.q).matched;
    assert.equal(record.id,item.id);
    assert.equal(record.versions[0].content,item.content);
    assert.ok(libraryLoopItems(data,list.q).some(row=>row.link===href));
    for(const html of [show(route.q),renderPage(data,['library'],route.q)]){
      assert.ok(html.includes(escapeHtml(item.name)),item.id);
      assert.match(html,/data-action="copy-resource"/);
      assert.ok(!html.includes('data-action="link-material"'));
      assert.ok(!html.includes('data-action="source-version"'));
      assert.ok(!html.includes('data-action="save-template"'));
      assert.ok(html.includes(encodeURIComponent(item.content).replaceAll("'",'&#39;')));
    }
    const related=resourceMarkup(item,item.categories[0]);
    for(const link of related.matchAll(/href="(#\/library[^"]+)"/g)){
      const q=readRoute(link[1].replaceAll('&amp;','&')).q;
      assert.ok(libraryPage(data,q).matched,q.toString());
    }
  }
  assert.equal(detailPresentation(readRoute('#/library?shelf=all')),'page');
  assert.equal(detailPresentation(readRoute('#/library?view=categories&category=cad')),'chapter');
});

test('prompts interpolate literal field values only once, retain empty fields, and never submit to the workspace',()=>{
  for(const item of libraryResources.filter(item=>item.shelf==='prompt')){
    const fields=promptFields(item);
    assert.ok(fields.length>=2);
    assert.equal(filledPrompt(item,[]),item.body);
    const raw='【'+fields[1]+'】 & <data> $1';
    const text=filledPrompt(item,[raw,'范围']);
    assert.ok(text.includes(raw));
    assert.ok(text.includes('范围'));
    const form=promptForm(item);
    assert.match(form,/data-ephemeral/);
    assert.equal((form.match(/name="v\d+"/g)||[]).length,fields.length);
    assert.doesNotMatch(form,/type="submit"/);
    assert.match(form,/data-action="copy-prompt"/);
  }
  const a=libraryResource('format-simple').body,b=libraryResource('format-bilingual').body;
  assert.match(a,/“摘要”标题用黑体小二/);
  assert.match(b,/“摘要”标题用黑体三号/);
  assert.match(b,/普通正文\n中文用宋体小四.*Times New Roman.*1\.5 倍.*段前和段后均为 0/);
  assert.match(b,/目录页不印页码/);
  assert.match(libraryResource('sop-revision').body,/跨页批注/);
  assert.match(libraryResource('prompt-teaching').body,/前后测或分组数据/);
  assert.match(libraryResource('format-toc').body,/分节符/);
});

test('all order templates, project tools and WeCom responses resolve the same business category',()=>{
  for(const t of orderTemplates){
    const item=libraryResource(t.id.replace('standard-','prompt-'));
    assert.ok(item.categories.includes(t.category));
    const href=escapeHtml(resourceHref(item,t.category));
    const order=orderStrip({id:'p1',category:t.label,order:{templateId:t.id}},null,0,{active:true});
    assert.ok(order.tools.includes(href));
    assert.ok(standardActions(t.id,true).includes(href));
    assert.ok(replySheet(null,null,'',t.label).includes('value="'+t.label+'" selected'));
    assert.ok(templateCopyForm(t).includes('name="archiveCategory" value="'+t.category+'"'));
  }
  const home=show(new URLSearchParams());
  assert.equal((home.match(/class="library-atlas-entry archive-shelf"/g)||[]).length,3);
  assert.ok(home.includes('另有 '+(orderTemplates.length-3)+' 套'));
  const one=show(new URLSearchParams('view=categories&category=paper'));
  assert.doesNotMatch(one,/<small>论文<\/small>|已归档规程|待智能体领用/);
  assert.match(one,/data-action="reply-sheet" data-category="paper"/);
  assert.doesNotMatch(show(query({selected:'standard-pitch'})),/business 接单格式|关联项目 <span>0|正在查看/);
});

test('new uploads and template copies keep the chosen category even with an uninformative file name',()=>{
  const d=emptyPersonalWorkspace();
  const common={name:'首版',source:'本人',content:'正文',archiveCategory:'paper'};
  const {content,...attachment}=attachmentFromBytes('test.txt','text/plain',new TextEncoder().encode('正文'));
  createSource(d,{...common,archiveShelf:'templates'},'t1');
  saveFileSource(d,{...common,summary:'首版',content,attachment,archiveShelf:'incoming'},'i1');
  strictPersonal(d);
  assert.deepEqual(rows({shelf:'incoming',category:'paper'},d),['i1']);
  assert.ok(rows({shelf:'templates',category:'paper'},d).includes('t1'));
  assert.deepEqual(rows({shelf:'incoming',category:'cad'},d),[]);
  assert.throws(()=>createSource(d,{...common,archiveCategory:'other'},'t2'),/品类/);
  assert.throws(()=>saveFileSource(d,{...common,content,attachment,archiveCategory:'other'},'i2'),/品类/);
  assert.ok(SOURCE_FILE_ACCEPT.split(',').includes('.xlsx'));
  assert.ok(SOURCE_FILE_ACCEPT.split(',').includes('.mp4'));
  assert.doesNotMatch(SOURCE_FILE_ACCEPT,/\.exe|\.zip|\.docm/);
  assert.doesNotMatch(readFileSync('public/js/library-loop-engine.js','utf8'),/ title="/);
});

test('archive readers and search stay on the approved version when a newer draft exists',()=>{
  const d=emptyPersonalWorkspace();
  d.projects.push({id:'p',category:'CAD',name:'模型'});
  d.files.push({id:'f',name:'工程图',projectId:'p',type:'text',currentVersionId:'v3',
    versions:[{id:'v1',content:'第一版确认内容',label:'v1.0'},{id:'v2',content:'第二版确认内容',label:'v2.0'},
      {id:'v3',content:'第三版未交付',label:'v3.0'}]});
  for(const versionId of ['v1','v2'])d.workspace.handoffs.push({projectId:'p',outputs:[{fileId:'f',versionId}]});
  const q=query({shelf:'final',selected:'f',version:'v2'});
  assert.equal(libraryPage(d,q).selectedEntry.version.id,'v2');
  assert.equal(rows({shelf:'final',q:'第三版'},d).length,0);
  assert.equal(rows({shelf:'final',q:'第二版'},d).length,1);
  const helpers={...ui,preview:(_d,m,id)=>m.versions.find(v=>v.id===id).content};
  for(const html of [renderNightWorkspacePage(d,['library'],q,helpers),renderPage(d,['library'],q)]){
    assert.match(html,/第二版确认内容/);
    assert.doesNotMatch(html,/第三版未交付|第一版确认内容/);
    assert.match(html,/#\/artifacts\?selected=f&amp;version=v2/);
  }
});
