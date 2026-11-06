import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {renderNightBusiness} from '../../public/js/night-business.js';
import {dynamicAppearance} from '../../public/js/dynamic-settings.js';

const css=fs.readFileSync(new URL('../../public/css/business-mobile-lists.css',import.meta.url),'utf8').replace(/\/\*[\s\S]*?\*\//g,'');
const seed=()=>JSON.parse(fs.readFileSync(new URL('../../public/data/workflow-v3.json',import.meta.url),'utf8'));
const rule=selector=>css.slice(css.indexOf(selector),css.indexOf('}',css.indexOf(selector))+1);

test('mobile business layout is an independent, chapter-scoped geometry layer',()=>{
 assert.match(css,/^\s*@media\s*\(max-width:900px\)/);
 for(const selector of css.matchAll(/([^{}]+)\{/g)){
  if(selector[1].trim().startsWith('@'))continue;
  for(const item of selector[1].split(','))assert.match(item,/:root\[data-display-mode=dynamic\] #route-view #chapter-(?:approvals|artifacts|settings) /);
 }
 assert.doesNotMatch(css,/(?:background|border-color|box-shadow|font-family)\s*:|@font-face/);
 assert.doesNotMatch(css,/(?:display\s*:\s*none|overflow\s*:\s*hidden|text-overflow\s*:\s*ellipsis|line-clamp\s*:\s*[0-9])/);
});

test('approval title has a full row and the native detail cue retains a 44px target',()=>{
 assert.match(rule('#chapter-approvals .night-review-title {'),/grid-column:1 \/ -1/);
 assert.match(rule('#chapter-approvals .night-review-title strong {'),/overflow-wrap:anywhere/);
 const action=rule('#chapter-approvals .night-review-row .night-row-action {');
 assert.match(action,/grid-column:3/);assert.match(action,/min-height:44px/);
 const d=seed(),q=new URLSearchParams({status:'pending',project:d.projects[0].id,q:'测试'});
 const longName='完整保留的长文件名_'.repeat(10)+'<review>.md';
 const review=d.approvals[0];d.files.find(f=>f.id===review.fileId).name=longName;
 const html=renderNightBusiness({page:'approvals',d,q,list:[review],parts:{filters:''}});
 assert.ok(html.includes(longName.replace('<review>','&lt;review&gt;')));
 assert.match(html,/class="night-review-version"/);assert.match(html,/class="night-review-state"/);
 assert.match(html,/审阅详情/);assert.match(html,/selected=/);assert.match(html,/status=pending/);
});

test('artifact compact grid retains all five cells, labels, full names and timestamp values',()=>{
 assert.match(css,/content:attr\(data-label\);\s*display:inline/);
 assert.match(rule('#chapter-artifacts .night-file-ledger-row > span:nth-child(5) {'),/grid-column:2/);
 const d=seed(),file=d.files[0];file.name='论文格式整理与参考文献字段核对清单_用于测试长中文文件名的本地无敏感示例.md';
 const html=renderNightBusiness({page:'artifacts',d,q:new URLSearchParams(),list:[file],parts:{filters:''}});
 for(const label of ['文件名称','所属项目','版本','状态','更新时间'])assert.match(html,new RegExp(`role="cell" data-label="${label}"`));
 assert.ok(html.includes(file.name));assert.match(html,/class="night-file-content-link"/);
 assert.ok(html.includes(new Date(file.versions.find(v=>v.id===file.currentVersionId).at).toLocaleString('zh-CN',{hour12:false})));
 assert.equal((html.match(/role="cell"/g)||[]).length,5);
});

test('settings centres radio labels without replacing their original keyboard/change contracts',()=>{
 const centre=rule('#chapter-settings .setting-pills label > span {');
 assert.match(centre,/display:flex/);assert.match(centre,/align-items:center/);
 assert.match(centre,/justify-content:center/);assert.match(centre,/min-height:44px/);
 const html=dynamicAppearance({preferences:{density:'compact',reducedMotion:true}});
 for(const name of ['density','cursor-style','reduced-motion'])assert.match(html,new RegExp(`type="radio"[^>]+data-setting-choice="${name}"`));
 assert.match(html,/value="compact" checked/);assert.match(html,/value="true" checked/);
});
