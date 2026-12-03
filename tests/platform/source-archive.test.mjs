import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyPersonalWorkspace} from '../../public/js/personal-workspace.js';
import {saveFileSource} from '../../public/js/workspace-model.js';
import {attachmentFromBytes} from '../../public/js/local-files.js';
import {strictPersonal} from '../../public/js/personal-schema.js';
import {libraryPage} from '../../public/js/library-index.js';
import {libraryLoopItems} from '../../public/js/library-loop-view.js';
import {renderNightMarkdown} from '../../public/js/night-markdown.js';

test('the upload destination survives serialization and filters by project, category and filename',()=>{
 const d=emptyPersonalWorkspace();
 const {content,...attachment}=attachmentFromBytes('article.tex','application/x-tex',new TextEncoder().encode('LaTeX'));
 const args={name:'排版底稿',source:'编辑部',summary:'首版',attachment,content};
 saveFileSource(d,{...args,archiveShelf:'templates'},'template');
 saveFileSource(d,{...args,name:'客户母版原件',archiveShelf:'incoming'},'incoming');
 strictPersonal(JSON.parse(JSON.stringify(d)));
 const rows=libraryPage(d,new URLSearchParams('shelf=templates&category=paper&q=article.tex'));
 assert.deepEqual(rows.filtered.map(m=>m.id),['template']);
 assert.equal(libraryPage(d,new URLSearchParams('shelf=incoming')).selected.id,'incoming');
 assert.equal(libraryPage(d,new URLSearchParams('shelf=templates&project=missing')).total,0);
});
test('finals resolve the exact handed-off version even after a new draft',()=>{
 const d=emptyPersonalWorkspace();
 d.projects.push({id:'p',category:'CAD',name:'图框'});
 d.files.push({id:'output',projectId:'p',name:'标准图框',currentVersionId:'v2',type:'text',
  versions:[{id:'v1',content:'confirmed',label:'v1.0'},{id:'v2',content:'working copy',label:'v1.1'}]});
 d.workspace.handoffs.push({projectId:'p',outputs:[{fileId:'output',versionId:'v1'}]});
 const q=new URLSearchParams('view=files&shelf=final&category=business&project=p');
 const [item]=libraryLoopItems(d,q);
 assert.equal(item.paper,'confirmed');
 assert.equal(item.link,'#/artifacts?selected=output&version=v1');
});
test('table delimiters, alignment, escaped cells and fenced examples preserve their meaning',()=>{
 const markup=renderNightMarkdown('| 名称 | 数量 |\n| --- | ---: |\n| A\\|B | 12 |\n| <示例> | 4 |\n\n```\n| A | B |\n| --- | --- |\n```');
 assert.equal((markup.match(/<table>/g)||[]).length,1);
 assert.match(markup,/<td class="cell-left">A\|B<\/td>/);
 assert.match(markup,/<td class="cell-right">12<\/td>/);
 assert.match(markup,/&lt;示例&gt;/);assert.match(markup,/<pre><code>\| A \| B \|/);
});

test('archive paper formats link labels and numbers while preserving literal document text',()=>{
 const text = [
  '# 原件', '## 来源', '### 核对',
  '**[原件 `v1`](https://example.org/notes_(v1)?a=1&b=2)** 和 `[示例](url)`',
  '[无效地址](data:text/plain,example) · ![插图](https://example.org/photo.png) · <示例>',
  '', '| 名称 | 分数 | 说明 |', '| --- | --- | ---: |', '| 第一份 | 3:2 | 文字 |', '| 第二份 | 80% | 10 |'
 ].join('\n');
 const html = renderNightMarkdown(text,{archivePreview:true});
 assert.match(html, /<h1>原件<\/h1><h2>来源<\/h2><h3>核对<\/h3>/);
 assert.match(html, /<strong><a href="https:\/\/example.org\/notes_\(v1\)\?a=1&amp;b=2"[^>]*>原件 <code>v1<\/code>/);
 assert.match(html, /<code>\[示例\]\(url\)<\/code>/);
 assert.match(html, /无效地址 · 插图 · &lt;示例&gt;/);
 assert.doesNotMatch(html, /data:text|<img|photo\.png/);
 assert.match(html, /<td class="cell-right archive-number">3:2<\/td>/);
 assert.match(html, /<td class="cell-left">10<\/td>/);
 assert.doesNotMatch(renderNightMarkdown(text), /<a href=|archive-number|<h1>/);
});

test('project-bound resources use the seven business labels and leave internal projects in the all view',()=>{
 const d=emptyPersonalWorkspace();
 const categories=['PPT','论文','课程作业','CAD','视频制作','精品课','演讲稿'];
 const keys=['slides','paper','coursework','cad','video','course','speech'];
 for(const [i,category] of [...categories,'软件开发'].entries()){
  const mid='source-'+i,pid='project-'+i,vid='version-'+i;
  d.projects.push({id:pid,name:'PPT 内容测试',category});
  d.workspace.materials.push({id:mid,name:'论文参考内容',type:'text',currentVersionId:vid,versions:[{id:vid,label:'v1.0'}]});
  d.workspace.references.push({projectId:pid,materialId:mid,versionId:vid});
 }
 keys.forEach((key,i)=>{
  assert.deepEqual(libraryPage(d,new URLSearchParams({category:key})).filtered.map(row=>row.id),['source-'+i]);
 });
 assert.equal(libraryPage(d,new URLSearchParams()).total,8);
});
