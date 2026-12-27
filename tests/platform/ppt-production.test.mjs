import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {defaultPlan,validPlan,suggestedTasks,validTeam,modeOptions} from '../../public/js/order-policy.js';
import {deckModes,isDeck,permittedDeckPlan,reviewTask} from '../../public/js/presentation-order.js';
import {libraryResources} from '../../public/js/library-resources.js';
import {productionGuide} from '../../public/js/presentation-guidance.js';
import {productionPacket} from '../../lib/noor/ppt-production.mjs';
import {orderTemplates} from '../../public/js/order-templates.js';
import {roundStartForm,restartForm,decisionForm} from '../../public/js/order-views.js';

test('official read-only material helper verifies every local copy and never follows arbitrary URLs',()=>{
  const file=new URL('ppt-materials.py',import.meta.url);
  execFileSync('python3',['-B',file.pathname],{stdio:'pipe'});
  const reader=readFileSync(new URL('../../scripts/ppt-materials.py',import.meta.url),'utf8');
  assert.doesNotMatch(reader,/POST|PUT|PATCH|DELETE|--host|--token|\.geturl\(/);
});

test('learner tasks, school reports, analytical work and personal work have distinct route decisions',()=>{
  const requirements={
    'standard-lesson':'独立新题','standard-course':'课标','standard-school-report':'过程照',
    'standard-self-intro':'职责不明','standard-portfolio':'同尺度','standard-performance':'本人可归属',
    'standard-pitch':'右删失','standard-finance':'合并范围','standard-defense':'误差',
    'standard-proposal':'反转条件','standard-retrospective':'同期变化','standard-product':'失败恢复',
  };
  for(const t of orderTemplates.filter(t=>['slides','course'].includes(t.category))){
    const text=productionGuide(t.label,t.id,'主件','sample');
    assert.ok(text.includes(requirements[t.id]),t.id);
    for(const token of ['L1','L2','L3','L4','quick-generate','--roundtrip','--native-charts-and-tables',
      'verify-charts','SVG','cn-slide-editorial','pptx-quality-gates','nature-paper2ppt/scripts/audit_pptx_quality.py',
      'ppt-master/scripts/pptx_delivery_check.py','实投','待核'])
      assert.ok(text.includes(token),token);
    assert.doesNotMatch(text,/Create Template|水印|筛单|报价|接单倒排|结算|taste-skill|huashu-design|metric-diagnostics|music-to-video/);
  }
  const all=libraryResources.filter(r=>r.categories.includes('slides'));
  assert.equal(all.some(r=>['format-toc','format-styles','prompt-format'].includes(r.id)),false);
  for(const r of all)assert.doesNotMatch(r.body,/先找最难讲清|music-to-video|四周柱图|392 秒/);
});

test('one writer on new slides, optional peer review, legacy pairs still readable, documents unaffected',()=>{
  const p={category:'PPT',description:'教学设计',id:'demo'};
  const d=defaultPlan(p);
  assert.deepEqual(d,{stage:'sample',mode:'auto',host:'grok',preview:true});
  const html=roundStartForm(p);
  assert.doesNotMatch(html,/value="full"|value="team"|value="both"/);
  assert.match(html,/同版预览/);
  for(const mode of Object.keys(deckModes)){
    const plan={...d,mode};
    assert.ok(html.includes('value="'+mode+'"'));
    assert.equal(permittedDeckPlan(plan,p),true);
    const candidates=suggestedTasks(p,plan);
    assert.ok(validTeam(plan,candidates.slice(0,1)));
    assert.equal(validTeam(plan,[{agent:'antigravity'},{agent:'codex'}]),false);
    assert.notEqual(reviewTask(mode).reviewer,candidates[0].agent);
  }
  const old={mode:'team',stage:'full',host:'grok',preview:true};
  assert.ok(validPlan(old,p));
  assert.ok(!permittedDeckPlan(old,p));
  assert.match(restartForm(p.id,{brief:'test',plan:old},1,p),/name="resample"/);
  assert.match(decisionForm(p,2,'returned',[],'full'),/name="resample"/);
  assert.doesNotMatch(decisionForm(p,1,'returned',[],'sample'),/name="resample"/);
  const prose={category:'精品课',description:'只做教案，不含课件'};
  assert.equal(isDeck(prose),false);
  assert.equal(defaultPlan(prose).stage,'full');
  assert.equal(Object.hasOwn(modeOptions(prose),'codex-peer'),false);
  assert.equal(isDeck({category:'演讲稿',description:'五分钟讲稿'}),false);
  assert.equal(isDeck({category:'演讲稿',description:'另附 PPT'}),true);
  assert.equal(isDeck({category:'课程作业',description:'制作一套演示文稿'}),true);
});

test('production omits operating guides, preserves original facts and does not mutate the Bot view',()=>{
  const bot={brief:'团队核对采购报价与结算周期。\n平台单号：D007',description:'运营记录',order:{externalId:'D007'},
    sources:[{materialId:'sop-order',content:'测试'},{name:'接单到结算'},{content:'# 排期与范围确认\n'},
      {name:'成本底表',content:'报价属比较条件，核经营回款。'}],
    previous:{brief:'第一轮',decision:{status:'advanced',comment:'保留明细\n委托费用：内部',receipt:true}}};
  const copy=structuredClone(bot);
  const task=productionPacket(bot);
  assert.deepEqual(bot,copy);
  assert.deepEqual(task.sources,[bot.sources.at(-1)]);
  assert.equal(task.brief,'团队核对采购报价与结算周期。');
  assert.equal(task.previous.decision.comment,'保留明细');
  assert.doesNotMatch(JSON.stringify(task),/D007|运营记录|receipt|委托费用/);
});
