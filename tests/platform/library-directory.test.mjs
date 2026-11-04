import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyPersonalWorkspace} from '../../public/js/personal-workspace.js';
import {renderNightWorkspacePage} from '../../public/js/night-workspace.js';
const e=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const url=(path,params={})=>'#/'+path+'?'+new URLSearchParams(params);
const ui={e,url,a:(path,label,params={},cls='')=>`<a class="${cls}" href="${e(url(path,params))}">${label}</a>`,select:(name,label,options,value)=>`<label>${label}<select name="${name}">${options.map(([id,text])=>`<option value="${e(id)}" ${id===value?'selected':''}>${e(text)}</option>`).join('')}</select></label>`,badge:value=>`<span>${e(value)}</span>`,rows:values=>`<dl>${values.map(([k,v])=>`<dt>${e(k)}</dt><dd>${e(v)}</dd>`).join('')}</dl>`,preview:(data,m,version)=>`<p data-preview-version="${e(version)}">${e(m.versions.find(v=>v.id===version)?.content||'')}</p>`};
function fixture(){
 const d=emptyPersonalWorkspace();
 d.projects.push({id:'p',name:'合成研究',lifecycle:'active'});
 for(const [id,type,name,source]of [['m1','text','引用笔记.md','原始来源甲'],['m2','image','图像.png','原始来源乙'],['m3','pdf','阅读材料.pdf','原始来源丙']])d.workspace.materials.push({id,type,name,source,currentVersionId:'v2',versions:[{id:'v1',label:'v1',summary:'初始记录',content:'历史正文'},{id:'v2',label:'v2',summary:'当前记录',content:'当前正文'}]});
 d.workspace.references.push({projectId:'p',materialId:'m1',versionId:'v1'});return d;
}
const render=(d,query='')=>renderNightWorkspacePage(d,['library'],new URLSearchParams(query),ui);
test('library landing exposes search, real category counts and actual source records without a card portal',()=>{
 const d=fixture(),before=JSON.stringify(d),html=render(d);
 assert.match(html,/night-library-home/);assert.match(html,/role="search" aria-label="查找资料"/);
 for(const name of ['view','type','project','q'])assert.match(html,new RegExp(`name="${name}"`));
 assert.match(html,/type="submit"[^>]*>搜索/);
 assert.match(html,/library-index-count">3<\/span>/);
 assert.equal((html.match(/library-index-count">1<\/span>/g)||[]).length,3);
 for(const name of ['引用笔记.md','图像.png','阅读材料.pdf','原始来源甲','合成研究'])assert.ok(html.includes(name),name);
 assert.doesNotMatch(html,/night-library-portal|night-portal-art|night-sketches/);
 assert.equal(JSON.stringify(d),before);
});
test('directory filtering preserves query context, underlying version and explicit full-page links',()=>{
 const html=render(fixture(),'view=files&type=text&project=p&q=引用');
 assert.match(html,/night-library-list/);assert.match(html,/引用笔记.md/);assert.doesNotMatch(html,/图像.png|阅读材料.pdf/);
 assert.match(html,/selected=m1/);assert.match(html,/project=p/);assert.match(html,/q=%E5%BC%95%E7%94%A8/);
 assert.match(html,/night-file-meta"><span>文字资料<\/span><span>v2/);
 assert.match(html,/1 份/);assert.match(html,/aria-current="page"/);
});
test('material reading preserves exact historical version and existing reference actions',()=>{
 const d=fixture(),before=JSON.stringify(d),html=render(d,'view=files&type=text&project=p&q=引用&selected=m1&version=v1');
 assert.match(html,/night-material-view/);assert.match(html,/data-preview-version="v1">历史正文/);
 assert.match(html,/data-action="link-material" data-material="m1" data-version="v1"/);
 assert.match(html,/data-action="source-version" data-material="m1"/);
 assert.match(html,/selected=m1(?:&amp;|&)version=v2/);assert.match(html,/来源版本/);
 assert.equal(JSON.stringify(d),before);
});
test('empty directories and filtered misses stay honest and do not create sample records',()=>{
 const empty=render(emptyPersonalWorkspace());assert.match(empty,/0 份/);assert.match(empty,/暂无符合条件的资料/);assert.doesNotMatch(empty,/本地示例资料/);
 const miss=render(fixture(),'view=files&q=不存在的词');assert.match(miss,/0 份/);assert.doesNotMatch(miss,/library-directory-row"/);
 const demo=fixture();demo.isDemo=true;assert.match(render(demo),/本地示例资料/);
});
