import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {libraryResources,libraryResource,resourceHref,resourceShelves} from '../../public/js/library-resources.js';
import {resourceMarkup} from '../../public/js/library-resource-view.js';
import {libraryPage} from '../../public/js/library-index.js';
import {localProjectRoute} from '../../public/js/local-project-workspace.js';
import {readRoute} from '../../public/js/detail-navigation.js';
import {businessCategories} from '../../public/js/business-categories.js';
import {orderTemplates} from '../../public/js/order-templates.js';
import {emptyPersonalWorkspace} from '../../public/js/personal-workspace.js';

const data=emptyPersonalWorkspace();
const rows=opts=>libraryPage(data,new URLSearchParams({view:'files',...opts})).entries.map(row=>row.material.id);
const markup=id=>resourceMarkup(libraryResource(id));
const forCategory=(shelf,category)=>libraryResources.filter(item=>item.shelf===shelf&&item.categories.includes(category));

test('Mac workspace preserves built-in reading links and still drops unknown or cross-scope records',()=>{
 const before=structuredClone(data);
 const links=[...libraryResources.map(item=>resourceHref(item,item.categories[0])),
   ...orderTemplates.map(item=>'#/library?view=files&shelf=templates&selected='+item.id)];
 for(const hash of links){
   const route=readRoute(hash);
   const current=localProjectRoute(data,route);
   assert.equal(current.hash,hash);
   assert.equal(libraryPage(data,current.q).matched?.id,route.q.get('selected'));
   assert.equal(localProjectRoute(data,route,{reset:true}).hash,'#/library');
 }
 for(const hash of ['#/library?selected=prompt-missing&version=v0&tab=linked','#/library?selected=standard-missing','#/artifacts?selected=sop-order','#/agents?selected=standard-pitch']){
   assert.equal(localProjectRoute(data,readRoute(hash)).hash,hash.split('?')[0]);
 }
 assert.deepEqual(data,before);
});

test('filtered lists lead with relevant procedures without changing subsequent unfiltered queries',()=>{
 for(const {id:shelf} of resourceShelves){
   const baseline=rows({shelf});
   for(const [category] of businessCategories){
     const grouped=forCategory(shelf,category);
     const specific=grouped.filter(item=>item.categories.length<businessCategories.length);
     const shared=grouped.filter(item=>item.categories.length===businessCategories.length);
     assert.deepEqual(rows({shelf,category}),[...specific,...shared].map(item=>item.id));
     assert.deepEqual(rows({shelf}),baseline);
   }
 }
 assert.ok(rows({q:'跨页 批注'}).includes('sop-revision'));
 assert.ok(rows({q:'研究 答辩 PPT'}).includes('sop-defense'));
 assert.ok(rows({q:'开题 跨页'}).includes('format-forms'));
 assert.ok(rows({q:'述职 业绩'}).includes('sop-report'));
 assert.ok(rows({q:'代写指令',shelf:'prompt'}).includes('prompt-comment'));
 assert.ok(!rows({q:'CAD',shelf:'sop'}).includes('sop-intake'));
});

test('related reading preserves category, and internal resources do not expose client files or private source URLs',()=>{
 for(const item of libraryResources){
   assert.doesNotMatch(item.content,/feishu\.cn|\/Users\/|file:\/\/|\.mov\b|browser-use|\.docx\?token/i);
   for(const category of [undefined,...item.categories]){
     const html=resourceMarkup(item,category);
     assert.match(html,/data-resource-body/);
     const destinations=new Set();
     for(const link of html.matchAll(/href="(#\/library[^"]+)"/g)){
       const route=readRoute(link[1].replaceAll('&amp;','&'));
       const target=route.q.get('selected');
       assert.notEqual(target,item.id);
       assert.equal(destinations.has(target),false);destinations.add(target);
       assert.equal(route.q.get('category'),category??null);
       assert.equal(libraryPage(data,route.q).matched?.id,target);
     }
   }
 }
});

test('each paper format downloads its own editable style sheet alongside the reading copy',()=>{
 const paths=new Set();
 for(const id of ['format-simple','format-bilingual']){
   const html=markup(id);
   assert.match(html,/\.md" href="data:text\/markdown/);
   const download=html.match(/download="[^"]+\.docx" href="(\/assets\/library\/[a-z-]+-([a-f\d]{8})\.docx)"/);
   assert.ok(download,id);paths.add(download[1]);
   const bytes=readFileSync(new URL('../../public'+download[1],import.meta.url));
   assert.equal(createHash('sha256').update(bytes).digest('hex').slice(0,8),download[2]);
   assert.equal(bytes.slice(0,2).toString(),'PK');
   for(const part of ['word/document.xml','word/styles.xml','word/footer1.xml'])
     assert.ok(bytes.includes(part),part);
   assert.equal(bytes.includes('word/header1.xml'),id==='format-bilingual');
   assert.ok(!bytes.includes('vbaProject.bin'));
 }
 assert.equal(paths.size,2);
 assert.doesNotMatch(markup('format-forms'),/\.docx" href=/);
});

import {standardActions,orderStrip} from '../../public/js/order-views.js';
import {escapeHtml} from '../../public/js/markup.js';

test('matching order templates and their active projects open the same production procedure',()=>{
 for(const [kind,flow] of [['defense','defense'],['report','report'],['paper','revision']]){
   const t=orderTemplates.find(t=>t.id==='standard-'+kind);
   const item=libraryResource('sop-'+flow);
   assert.ok(item.categories.includes(t.category));
   const href=escapeHtml(resourceHref(item,t.category));
   const project={id:'test-only',category:t.label,order:{templateId:t.id}};
   assert.ok(standardActions(t.id,true).includes(href));
   assert.ok(orderStrip(project,null,0,{active:true}).tools.includes(href));
   assert.equal(libraryPage(data,readRoute(resourceHref(item,t.category)).q).matched?.id,item.id);
 }
});

import {hasChecks,inspection,checkForm} from '../../public/js/library-checks.js';

test('acceptance checks require a version and an individual evidence record even for scope exclusions',()=>{
 assert.equal(inspection('__proto__'),null);
 assert.equal(checkForm(libraryResource('prompt-brief')),'');
 for(const id of ['sop-handoff','format-preflight'])assert.ok(hasChecks(id));
 for(const item of libraryResources){
   const id=item.id;
   assert.equal(markup(id).includes('data-action="fill-inspection"'),hasChecks(id));
   if(!hasChecks(id))continue;
   const form=checkForm(item);
   assert.match(form,/id="library-check"[^>]*data-ephemeral/);
   assert.match(form,/autocomplete="off"/);
   const states=Array.from(form.matchAll(/<select name="state(\d+)"[^>]*>([\s\S]+?)<\/select>/g));
   assert.equal(inspection(id).pending,states.length);
   const values={version:'  '};
   let core=0,exclusions=0;
   for(const [,index,options] of states){
     values['state'+index]='不适用';
     values['note'+index]='对照件 '+index;
     if(options.includes('不适用'))exclusions++;
     else core++;
   }
   assert.ok(core>=2&&exclusions>=1);
   assert.equal(inspection(id,values).pending,core);
   for(const [,index,options] of states)if(!options.includes('不适用'))values['state'+index]='通过';
   assert.equal(inspection(id,values).status,'缺少版本');
   values.version='验收件 R3';
   assert.equal(inspection(id,values).status,'核验通过');
   assert.match(inspection(id,values).text,/验收件 R3/);
   for(const [,index] of states){
     const bad={...values,['note'+index]:' \n '};
     assert.equal(inspection(id,bad).pending,1);
     const fail=inspection(id,{...bad,['state'+index]:'返修'});
     assert.equal(fail.failed,1);
     assert.match(fail.status,/需返修/);
     assert.doesNotMatch(fail.text,/核验通过/);
   }
 }
});
