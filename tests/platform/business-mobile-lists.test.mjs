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

test('artifact card groups and filters deliveries, and keeps both agent lanes aligned',()=>{
 const d=seed(),project=d.projects.find(p=>p.category==='论文'),at='2026-11-28T10:20:00.000Z';
 d.isDemo=false;
 d.workspace={materials:[],references:[],handoffs:[]};
 d.projectRounds=[{projectId:project.id,finalRound:null,rounds:[{decision:null,assignments:[
  {agent:'codex',jobId:'codex-job'},{agent:'antigravity',jobId:'anti-job'},
 ]}]}];
 const names=['论文格式整理与参考文献字段核对清单_用于保留完整中文名称.md','分析数据.json','浏览器视口测试日志.log'];
 const [codex,antigravity,noise]=names.map((name,index)=>({id:'delivery-'+index,projectId:project.id,type:'text',name,currentVersionId:'out-'+index,
  versions:[{id:'out-'+index,at,content:'客户交付正文'}]}));
 const delivery=file=>({fileId:file.id,versionId:file.currentVersionId,approvalId:'review-'+file.id});
 d.files.push(codex,antigravity,noise);
 d.approvals.push(...[codex,antigravity].map(file=>({id:'review-'+file.id,projectId:project.id,fileId:file.id,versionId:file.currentVersionId,status:'pending'})));
 d.agentWork={jobs:[{id:'codex-job',projectId:project.id,deliveries:[delivery(codex)]},{id:'anti-job',projectId:project.id,deliveries:[delivery(antigravity)]}]};
 const before=JSON.stringify(d);
 const html=renderNightBusiness({page:'artifacts',d,q:new URLSearchParams('category=paper')});
 assert.match(html,/aria-label="业务品类"/);
 assert.match(html,/category=paper" aria-current="page"/);
 assert.match(html,/Codex 交付[\s\S]*论文格式整理[\s\S]*Antigravity 交付[\s\S]*分析数据\.json/);
 assert.ok(html.includes(names[0]));assert.ok(html.includes(at));
 assert.match(html,/jobId=round%3A1">拆信审阅并批注/);
 assert.match(html,/data-artifact-final[^>]+data-round="1">选定终版/);
 assert.match(html,/data-download="delivery-1" data-version="out-1" data-scope="output" data-artifact-original-name/);
 assert.doesNotMatch(html,/查看轮次|视口测试日志|night-file-ledger|登记文字产物/);
 const suffix=encodeURIComponent(project.id);
 assert.ok(html.includes(`aria-labelledby="delivery-title-${suffix}" aria-expanded="true" aria-controls="delivery-rounds-${suffix}"`));
 assert.ok(html.includes(`data-noor-route="#/artifacts?category=paper&amp;project=${suffix}&amp;collapsed=1"`));
 const collapsed=renderNightBusiness({page:'artifacts',d,q:new URLSearchParams({category:'paper',project:project.id,collapsed:'1'})});
 assert.ok(collapsed.includes(`aria-labelledby="delivery-title-${suffix}" aria-expanded="false" aria-controls="delivery-rounds-${suffix}"`));
 assert.ok(collapsed.includes(`id="delivery-rounds-${suffix}" hidden></div>`));
 assert.ok(collapsed.includes(`data-noor-route="#/artifacts?category=paper&amp;project=${suffix}"`));
 assert.ok(collapsed.includes(`data-artifact-final data-project="${project.id}"`));
 assert.doesNotMatch(collapsed,/查看轮次|data-download="delivery-1"/);
 assert.equal(JSON.stringify(d),before);
});

test('settings centres radio labels without replacing their original keyboard/change contracts',()=>{
 const centre=rule('#chapter-settings .setting-pills label > span {');
 assert.match(centre,/display:flex/);assert.match(centre,/align-items:center/);
 assert.match(centre,/justify-content:center/);assert.match(centre,/min-height:44px/);
 const html=dynamicAppearance({preferences:{density:'compact',reducedMotion:true}});
 for(const name of ['density','cursor-style','reduced-motion'])assert.match(html,new RegExp(`type="radio"[^>]+data-setting-choice="${name}"`));
 assert.match(html,/value="compact" checked/);assert.match(html,/value="true" checked/);
});
