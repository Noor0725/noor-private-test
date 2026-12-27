import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyPersonalWorkspace} from '../../public/js/personal-workspace.js';
import {createSource} from '../../public/js/workspace-model.js';
import {libraryPage} from '../../public/js/library-index.js';
import {libraryResource} from '../../public/js/library-resources.js';
import {orderTemplates,orderTemplate} from '../../public/js/order-templates.js';
import {searchPhrase,templateAliases} from '../../public/js/library-terms.js';
const cases=[
  ['个人简历','self-intro'],['个人 简历','self-intro'],['竞职','self-intro'],['面试推免','self-intro'],
  ['职业规划','self-intro'],['生涯发展','self-intro'],['简历PPT模板','self-intro'],
  ['学校汇报','school-report'],['学校 汇报','school-report'],['中小学报告','school-report'],
  ['教研汇报','school-report'],['读书分享','school-report'],['学校汇报PPT模板','school-report'],
  ['财务报告','finance'],['财务分析','finance'],['年度 经营复盘','finance'],
  ['BP','pitch'],['bp','pitch'],['ＢＰ','pitch'],['创业路演','pitch'],['创业  路演','pitch'],['创业／路演','pitch'],
  ['公开课','lesson'],['公开课课件','lesson'],['中小学公开课','lesson'],['说课','course'],['精品课','course'],
  ['个人比赛','self-intro'],['主题演讲稿','speech'],['项目汇报','retrospective'],['复盘验收','retrospective'],
  ['商业提案','proposal'],['工作汇报','performance'],['答辩PPT','defense'],['产品演示','product'],['作品集','portfolio'],
];
const list=(d,q,opts={})=>libraryPage(d,new URLSearchParams({view:'files',q,...opts})).entries.map(e=>e.material.id);
test('declared Chinese phrases find the intended card first without touching the workspace',()=>{
  const d=emptyPersonalWorkspace(),original=JSON.stringify(d);
  for(const [q,card] of cases){
    const first='standard-'+card;
    assert.equal(list(d,q)[0],first,q);
    assert.equal(list(d,q,{shelf:'templates'})[0],first,q);
  }
  assert.deepEqual(list(d,'创业路演'),list(d,'创业 路演'));
  for(const query of ['财务报告 不存在的企业','个人简历 找不到的作业','详细资料缺失 BP','财务报告 未指定姓名']){
    assert.deepEqual(list(d,query),[]);
  }
  assert.deepEqual(list(d,'个人简历',{category:'paper'}),[]);
  assert.deepEqual(list(d,'学校汇报',{project:'absent'}),[]);
  assert.equal(JSON.stringify(d),original);
});
test('all cards have separate, searchable metadata. The three new cards also feed existing production prompts',()=>{
  const d=emptyPersonalWorkspace();
  for(const t of orderTemplates){
    assert.ok(templateAliases(t.id).length,t.id);
    for(const term of templateAliases(t.id))assert.ok(list(d,term,{shelf:'templates'}).includes(t.id),t.id+' '+term);
  }
  for(const key of ['self-intro','school-report','finance']){
    const t=orderTemplate('standard-'+key);
    assert.equal(t.category,'slides');
    assert.match(t.acceptance,/PPTX/);assert.match(t.acceptance,/试改|改底表/);
    assert.match(t.direction,/三页/);assert.ok(libraryResource('prompt-'+key).body.includes(t.outline));
  }
  assert.match(orderTemplate('standard-self-intro').direction,/参与/);
  assert.match(orderTemplate('standard-school-report').direction,/待验证/);
  assert.match(orderTemplate('standard-finance').outline,/勾稽/);
  assert.deepEqual(searchPhrase('ＢＰ').parts,['bp']);
});
test('explicit names on uploaded material support synonyms, without matching across an unrelated body',()=>{
  const d=emptyPersonalWorkspace();
  createSource(d,{name:'中小学报告',source:'合成',content:'正文'},'school-record');
  createSource(d,{name:'无关材料',source:'合成',content:'其他学校想了解每个月的活动，另择日汇报。'},'not-this');
  const initial=JSON.stringify(d);
  assert.deepEqual(list(d,'学校汇报',{shelf:'incoming'}),['school-record']);
  assert.deepEqual(list(d,'个人简历',{shelf:'incoming'}),[]);
  assert.equal(JSON.stringify(d),initial);
});
