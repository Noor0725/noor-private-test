import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {slidePlan,readSlidePlan,samplePlan} from '../../public/js/library-slide-plan.js';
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
  for(const [q,id] of [['八分钟 备查','sop-ppt'],['编辑数据 堆叠柱','format-charts'],['拆图 可编辑','format-slides'],['动画 触发器','format-show'],['融资 路演','sop-pitch'],['比较 预算','sop-proposal'],['讲稿 答辩','sop-defense']])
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
  assert.deepEqual(ids,['brief','plan','sample','build','chart','rehearse','check'].map(key=>'prompt-ppt-'+key));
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

test('only live, non-backup slides spend the net budget and actuals never default to the plan',()=>{
  const example=samplePlan();
  const report=slidePlan(example);
  assert.deepEqual([report.budget,report.planned,report.actual],[360,360,null]);
  assert.match(report.status,/7 页主讲 · 1 页备查/);
  assert.doesNotMatch(report.status,/通过|实测|超时/);
  assert.deepEqual([...main.body.matchAll(/^\d\. (\d+) 秒/gm)].map(m=>Number(m[1])),example.pages.slice(0,-1).map(p=>p.planned));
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
  const x=samplePlan();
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
  const x=samplePlan();
  x.version='文件 & ① v1.0';
  x.pages[1].visual='请看四周记录。\n\n换页　<b>测试</b> & 【值】\n第 8 页　备查';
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

test('chart exercise is a hashed editable two-page PPTX, independent from office uploads',()=>{
  const markup=resourceMarkup(libraryResource('format-charts'));
  const link=markup.match(/\.pptx" href="(\/assets\/library\/seats-([a-f0-9]{8})\.pptx)"/);
  assert.ok(link);
  const data=readFileSync(new URL('../../public'+link[1],import.meta.url));
  assert.equal(createHash('sha256').update(data).digest('hex').slice(0,8),link[2]);
  for(const n of [1,2])for(const path of ['ppt/slides/slide'+n+'.xml','ppt/slides/charts/chart'+n+'.xml','ppt/embeddings/chart-data-snapshot-00'+n+'.xlsx','ppt/notesSlides/notesSlide'+n+'.xml'])
    assert.ok(data.includes(path),path);
  assert.ok(!data.includes('vbaProject.bin'));
  const practice=libraryResource('format-charts').body;
  for(const term of ['B3 是在用 65%','D3 是空置 35%','A3、C3 都是周次','B3 和 D3 都改为 50%','饼图仍为 80% 和 20%','=F3/G3','=1-B3'])
    assert.ok(practice.includes(term),term);
});

test('chart corrections distinguish visual edits, underlying counts and manual references',()=>{
  const chart=libraryResource('format-charts').body;
  const capacity=[100,100,120,120],recount=[60,50,84,96];
  const sum=list=>list.reduce((a,v)=>a+v,0);
  const pooled=100*sum(recount)/sum(capacity);
  const mean=100*sum(recount.map((n,i)=>n/capacity[i]))/recount.length;
  for(const term of ['图表工具 → 编辑数据','底表 A7','微软雅黑 18 磅','第二周回落',sum(recount)+' / '+sum(capacity),pooled.toFixed(1)+'%','等权平均为 '+mean+'%'])
    assert.ok(chart.includes(term),term);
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

test('the eight-minute practice deck follows the page plan and includes its editable exhibits',()=>{
  const plan=samplePlan(),{file,name,pages}=libraryExample(main.id);
  const body=resourceMarkup(main);
  assert.ok(body.includes('download="'+name+'.pptx" href="/assets/library/'+file+'"'));
  assert.ok(exampleViewer(main).includes('download="'+name+'.pdf"'));
  assert.ok(body.includes('download="'+main.name+'.md"'));
  const data=readFileSync(new URL('../../public/assets/library/'+file,import.meta.url));
  assert.equal(file,'reading-case-'+createHash('sha256').update(data).digest('hex').slice(0,8)+'.pptx');
  assert.equal(plan.pages.length,pages.length);
  for(const [index,row] of plan.pages.entries()){
    assert.ok(pages[index].startsWith(row.title+'。'));
    assert.ok(data.includes('ppt/slides/slide'+(index+1)+'.xml'));
    assert.ok(data.includes('ppt/notesSlides/notesSlide'+(index+1)+'.xml'));
  }
  for(const n of [1,2]){
    assert.ok(data.includes('ppt/slides/charts/chart'+n+'.xml'));
    assert.ok(data.includes('ppt/embeddings/chart-data-snapshot-00'+n+'.xlsx'));
  }
  for(const extra of ['vbaProject.bin','ppt/slides/slide9.xml','ppt/slides/charts/chart3.xml'])assert.ok(!data.includes(extra));
  assert.match(main.body,/第 8 页.*第 3 页.*第 4 页.*68\.75%.*305 ÷ 440 ≈ 69\.3%/);
});

test('Word and PPTX samples have matching PDFs and accessible per-page artwork',()=>{
  const paths=new Set();
  for(const [id,stem,count] of [['format-simple','zh-styles',6],['format-bilingual','bilingual-styles',7],['format-charts','seats',2],['sop-ppt','reading-case',8]]){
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
      const cover=id==='sop-ppt'&&index===0;
      const file='/assets/library/proof/'+proof+'-'+(index+1)+(cover?'.jpg':'.png');
      if(index===0)assert.ok(viewer.includes('src="'+file+'"'));
      const image=readFileSync(new URL('../../public'+file,import.meta.url));
      if(cover){
        assert.equal(image.subarray(0,3).toString('hex'),'ffd8ff');
        const frame=image.indexOf(Buffer.from('ffc0001108','hex'));
        assert.ok(frame>0);
        assert.deepEqual([image.readUInt16BE(frame+7),image.readUInt16BE(frame+5)],[2000,1125]);
      }else{
        assert.equal(image.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
        assert.equal(Math.max(image.readUInt32BE(16),image.readUInt32BE(20)),2000);
      }
      paths.add(file);
    }
    paths.add(path);
  }
  assert.equal(paths.size,27);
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
