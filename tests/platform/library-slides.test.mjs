import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {slidePlan,readSlidePlan} from '../../public/js/library-slide-plan.js';
import {slidePlanForm} from '../../public/js/library-slide-form.js';
import {exampleViewer,libraryExample} from '../../public/js/library-examples.js';
import {resourceMarkup} from '../../public/js/library-resource-view.js';
import {libraryResource,promptFields,filledPrompt,resourceHref} from '../../public/js/library-resources.js';
import {libraryPage} from '../../public/js/library-index.js';
import {emptyPersonalWorkspace} from '../../public/js/personal-workspace.js';
import {standardActions,orderStrip} from '../../public/js/order-views.js';
import {orderTemplate} from '../../public/js/order-templates.js';
import {escapeHtml} from '../../public/js/markup.js';
import {inspection,hasChecks} from '../../public/js/library-checks.js';
import {renderNightMarkdown} from '../../public/js/night-markdown.js';

const rows=(opts={})=>libraryPage(emptyPersonalWorkspace(),new URLSearchParams({view:'files',category:'slides',...opts})).entries.map(row=>row.material.id);
const main=libraryResource('sop-ppt');
const check=libraryResource('sop-ppt-check');

test('PPT filter leads with the procedure, layout and intake prompt; each template keeps its own procedure',()=>{
  for(const [shelf,id] of [['sop','sop-ppt'],['format','format-slides'],['prompt','prompt-ppt-brief']]){
    assert.equal(rows({shelf})[0],id);
  }
  for(const [q,id] of [['逐页单 备查','sop-ppt'],['编辑数据 堆叠柱','format-charts'],['拆图 可编辑','format-slides'],['动画 触发器','format-show'],['融资 路演','sop-pitch'],['比较 预算','sop-proposal'],['讲稿 答辩','sop-defense']])
    assert.ok(rows({q}).includes(id),q);
  for(const slug of ['defense','pitch','proposal']){
    const template=orderTemplate('standard-'+slug);
    const project={id:'example',category:template.label,order:{templateId:template.id}};
    const href=escapeHtml(resourceHref(libraryResource('sop-'+slug),'slides'));
    assert.ok(standardActions(template.id,true).includes(href));
    assert.ok(orderStrip(project,null,1,{active:true}).tools.includes(href));
    assert.match(template.acceptance,/PPTX/);
    assert.match(template.acceptance,/试改/);
  }
  const generic=orderStrip({id:'example',category:'PPT'},null,0,{active:true});
  assert.ok(generic.tools.includes(escapeHtml(resourceHref(main,'slides'))));
  assert.match(orderTemplate('standard-pitch').outline,/若约定 14 页/);
});

test('the guide exposes staged actions without inserting controls into copied text or client-supplied Markdown',()=>{
  const body=resourceMarkup(main,'slides');
  assert.match(body,/data-action="fill-slide-plan"/);
  const ids=Array.from(body.matchAll(/data-action="fill-prompt" data-resource="([^"]+)"/g),m=>m[1]);
  assert.deepEqual(ids,['brief','plan','reference','sample','build','chart','rehearse','check'].map(key=>'prompt-ppt-'+key));
  for(const id of ids){
    const item=libraryResource(id);
    const names=promptFields(item);
    assert.ok(names.length>=3);
    assert.ok(!filledPrompt(item,names.map((_,i)=>'模拟资料 '+i)).includes('【'));
    assert.ok(item.categories.includes('slides'));
  }
  assert.ok(body.includes(escapeHtml(resourceHref(check,'slides'))));
  assert.doesNotMatch(main.content,/data-action|填写提示词/);
  assert.doesNotMatch(renderNightMarkdown(main.body),/data-action|<button/);
  assert.doesNotMatch(resourceMarkup(libraryResource('sop-order')),/library-step-actions/);
  const form=slidePlanForm();
  assert.match(form,/id="library-plan" data-ephemeral/);
  assert.match(form,/autocomplete="off"/);
  assert.doesNotMatch(form,/type="submit"|action="http/);
});

const timedPlan=()=>({
  version:'v1',mode:'live',minutes:'8',qa:'90',reserve:'30',
  pages:[25,40,70,45,60,75,45,0].map((planned,i)=>({title:'标题 '+i,source:'原件 '+i,visual:'内容 '+i,planned:planned||'',backup:!planned}))
});

test('only live, non-backup slides spend the net budget and actuals never default to the plan',()=>{
  const example=timedPlan();
  const report=slidePlan(example);
  assert.deepEqual([report.budget,report.planned,report.actual],[360,360,null]);
  assert.match(report.status,/7 页主讲 · 1 页备查/);
  assert.doesNotMatch(report.status,/通过|实测|超时/);
  const backup=example.pages.at(-1);
  backup.planned=backup.actual=90;
  assert.equal(slidePlan(example).text,report.text);
  example.pages[0].actual=57;
  assert.match(slidePlan(example).status,/实测待补 6 页/);
  for(const row of example.pages.slice(1))row.actual=row.planned;
  const late=slidePlan(example);
  assert.deepEqual([late.planned,late.actual],[360,392]);
  assert.match(late.status,/实测 392 秒，超时 32 秒/);
  assert.doesNotMatch(late.text,/核验通过/);
  const read=slidePlan({...example,mode:'read'});
  assert.deepEqual([read.budget,read.planned,read.actual],[null,null,null]);
  assert.doesNotMatch(read.text,/实测秒数|计划秒数|净讲|超时|总时长|含问答/);
  assert.equal(slidePlan(readSlidePlan(read.text)).text,read.text);
});

test('partial, fractional and invalid times remain observable and cannot be mistaken for a full rehearsal',()=>{
  const x=timedPlan();
  assert.equal(slidePlan({...x,minutes:'８.５'}).budget,390);
  for(const key of ['qa','minutes','reserve'])for(const v of ['-60','1e2','Infinity','1/2','9秒']){
    assert.equal(slidePlan({...x,[key]:v}).budget,null);
  }
  assert.match(slidePlan({...x,minutes:2}).status,/净讲时间不足/);
  x.pages[0].planned='0';x.pages[3].planned=500;
  const p=slidePlan(x);
  assert.equal(p.planned,null);
  assert.match(p.status,/计划待补 1 页/);
  assert.match(p.status,/至少超时/);
  assert.match(slidePlan({...x,pages:[x.pages.at(-1)]}).status,/缺主讲页/);
  assert.match(slidePlan().status,/待填版本/);
});

test('local text round-trips multiline notes and untrusted strings, and recalculates any edited totals',()=>{
  const x=timedPlan();
  x.version='文件 & ① v1.0';
  x.pages[1].visual='请看附件。\n\n换页　<b>测试</b> & 【值】\n第 8 页　备查';
  x.pages[1].source='计算表 B2:D4\n第二行 $1';
  const t=slidePlan(x).text;
  for(const s of [t,'\uFEFF'+t.replaceAll('\n','\r\n')+'\r\n',t.replace('净讲 360 秒','净讲 3000 秒')]){
    const opened=readSlidePlan(s);
    assert.equal(opened.pages[1].visual,x.pages[1].visual);
    assert.equal(slidePlan(opened).text,t);
  }
  for(const s of ['非逐页单',t.slice(0,t.indexOf('第 1 页')),t.replace('第 2 页','第 8 页'),t.replace('主讲\n','其他\n'),t.replace('现场讲述','失效'),t+'\n随附脚本'])
    assert.throws(()=>readSlidePlan(s));
});

test('chart corrections distinguish visual edits, underlying counts and manual references',()=>{
  const chart=libraryResource('format-charts').body;
  for(const id of ['format-charts','sop-ppt-check','prompt-ppt-chart','prompt-ppt-check']){
    const body=libraryResource(id).body;
    assert.match(body,/替代文字/,id);
    assert.match(body,/来源/,id);
  }
  assert.match(libraryResource('prompt-ppt-check').body,/只打开过单独的表格.*留待核/);
  for(const id of ['format-charts','sop-ppt-check','prompt-ppt-chart','prompt-ppt-check']){
    const body=libraryResource(id).body;
    for(const key of ['工作簿','公式','来源'])assert.ok(body.includes(key),id+' '+key);
  }
  assert.match(chart,/跨软件另存后复核底表[\s\S]*图形能变[\s\S]*仍需返修/);
});

test('Word samples have matching PDFs and accessible per-page artwork',()=>{
  const paths=new Set();
  for(const [id,stem,count] of [['format-simple','zh-styles',6],['format-bilingual','bilingual-styles',7]]){
    const item=libraryResource(id),viewer=exampleViewer(item);
    assert.match(resourceMarkup(item),/data-action="view-example"/);
    const asset=viewer.match(/download="[^"]+\.pdf" href="(\/assets\/library\/([a-z-]+)-([0-9a-f]{8})\.pdf)"/);
    assert.ok(asset,id);
    const [,path,name,digest]=asset;
    assert.equal(name,stem);
    const data=readFileSync(new URL('../../public'+path,import.meta.url));
    assert.equal(data.subarray(0,5).toString(),'%PDF-');
    assert.equal(createHash('sha256').update(data).digest('hex').slice(0,8),digest);
    const {proof,pages}=libraryExample(id);
    assert.equal(proof,stem+'-'+digest);
    assert.equal(pages.length,count);
    assert.equal(new Set(pages).size,count);
    assert.ok(viewer.includes('1 / '+count+'</output>'));
    for(const [index,alt] of pages.entries()){
      assert.ok(alt.trim());
      const file='/assets/library/proof/'+proof+'-'+(index+1)+'.png';
      if(index===0)assert.ok(viewer.includes('src="'+file+'"'));
      const image=readFileSync(new URL('../../public'+file,import.meta.url));
      assert.equal(image.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
      assert.equal(Math.max(image.readUInt32BE(16),image.readUInt32BE(20)),2000);
      paths.add(file);
    }
    paths.add(path);
  }
  assert.equal(paths.size,15);
  const withoutExample=libraryResource('sop-order');
  assert.doesNotMatch(resourceMarkup(withoutExample),/view-example|\.pdf"/);
  assert.equal(exampleViewer(withoutExample),'');
  assert.equal(exampleViewer({id:'__proto__'}),'');
});

test('PPT acceptance distinguishes observed timing, visual review, file edits, animation, media and preview',()=>{
  assert.ok(hasChecks(check.id));
  const record=inspection(check.id);
  for(const topic of ['逐页','分母','源件重开','图表已改数','净讲实测','全程放映','动画','媒体首尾','同版预览','发布件无试改值'])assert.ok(record.text.includes(topic));
  assert.ok(record.pending>=10);
  assert.doesNotMatch(record.status,/通过/);
});

test('reference prompt separates the brief, supplied evidence, optional model and fixed requirements',()=>{
  const prompt=libraryResource('prompt-ppt-reference');
  assert.equal(promptFields(prompt).length,4);
  for(const id of ['prompt-ppt-reference','prompt-lesson','prompt-product','prompt-performance','prompt-retrospective','prompt-portfolio']){
    const item=libraryResource(id);
    const input=promptFields(item).map((_,n)=>'原始输入-'+n);
    const text=filledPrompt(item,input);
    for(const value of input)assert.equal(text.split(value).length,2);
    assert.doesNotMatch(text,/【/);
    assert.match(text,/不得复制参考页/);
    assert.match(text,/备注、母版、隐藏页和图表底表/);
    assert.match(text,/无法查看/);
  }
});
