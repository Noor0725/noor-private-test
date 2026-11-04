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
 for(const [id,type,name,source]of [['m1','text','引用笔记.md','原始来源甲'],['m2','image','图像.png','原始来源乙'],['m3','pdf','阅读材料.pdf','原始来源丙'],['m4','restricted','附件.zip','原始来源丁']])d.workspace.materials.push({id,type,name,source,currentVersionId:'v2',versions:[{id:'v1',label:'v1',summary:'初始记录',content:'历史正文'},{id:'v2',label:'v2',summary:'当前记录',content:'当前正文'}]});
 d.workspace.references.push({projectId:'p',materialId:'m1',versionId:'v1'});return d;
}
const render=(d,query='')=>renderNightWorkspacePage(d,['library'],new URLSearchParams(query),ui);
const links=html=>[...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map(([,attrs,body])=>({attrs,body,href:attrs.match(/\bhref="([^"]*)"/)?.[1].replace(/&amp;/g,'&')}));
function queryOf(link){
 assert.ok(link,'expected a rendered navigation link');
 assert.ok(link.href.startsWith('#/library?'),'link targets the library route');
 return new URLSearchParams(link.href.slice('#/library?'.length));
}
const directoryLinks=html=>links(html).filter(link=>/\blibrary-directory-row\b/.test(link.attrs));
function assertSearchForm(html){
 assert.match(html,/<form[^>]*data-filter="library"[^>]*role="search"/);
 for(const name of ['view','type','project','q'])assert.match(html,new RegExp(`name="${name}"`));
 assert.match(html,/type="submit"[^>]*>搜索/);
}
test('library landing routes three original illustrated categories to real typed directories',()=>{
 const d=fixture(),before=JSON.stringify(d),html=render(d);
 assert.match(html,/night-library-home/);assert.match(html,/4 份资料/);
 const categories=links(html).filter(link=>/\blibrary-atlas-entry\b/.test(link.attrs));
 assert.equal(categories.length,3);
 for(const [type,artwork,ids]of [['text','door',['m1']],['image','butterfly',['m2']],['documents','vortex',['m3','m4']]]){
  const link=categories.find(link=>queryOf(link).get('type')===type),query=queryOf(link);
  assert.equal(query.get('view'),'files');assert.equal(query.get('page'),'1');assert.equal(query.has('selected'),false);
  assert.match(link.body,new RegExp(`library-atlas-count"><strong>${ids.length}</strong>`));
  assert.match(link.body,new RegExp(`data-library-artwork="${artwork}" aria-hidden="true"`));
  assert.match(link.body,new RegExp(`<img src="\\./assets/night-sketches/${artwork}\\.jpeg" alt=""`));
  const material=d.workspace.materials.find(material=>material.id===ids[0]);
  assert.ok(link.body.includes(material.name));assert.ok(link.body.includes(material.source));assert.ok(link.body.includes('v2'));
  const directory=render(d,query);
  assert.match(directory,/night-library-list/);
  assert.deepEqual(directoryLinks(directory).map(link=>queryOf(link).get('selected')),ids);
 }
 assert.equal((html.match(/<img\b/g)||[]).length,3);
 const searchQuery=queryOf(links(html).find(link=>link.body.includes('全部资料 / 搜索')));
 assert.equal(searchQuery.get('view'),'files');assert.equal(searchQuery.get('type'),'');
 const allFiles=render(d,searchQuery);assertSearchForm(allFiles);
 assert.deepEqual(directoryLinks(allFiles).map(link=>queryOf(link).get('selected')),['m1','m2','m3','m4']);
 assert.equal(JSON.stringify(d),before);
});
test('directory filtering preserves query context, underlying version and explicit full-page links',()=>{
 const html=render(fixture(),'view=files&type=text&project=p&q=引用');
 assertSearchForm(html);
 assert.match(html,/name="view" value="files"/);assert.match(html,/name="type" value="text"/);
 assert.match(html,/name="q" value="引用"/);assert.match(html,/<option value="p" selected>合成研究/);
 assert.match(html,/night-library-list/);assert.match(html,/引用笔记.md/);assert.doesNotMatch(html,/图像.png|阅读材料.pdf|附件.zip/);
 const rows=directoryLinks(html);assert.equal(rows.length,1);
 assert.deepEqual(Object.fromEntries(queryOf(rows[0])),{view:'files',type:'text',project:'p',q:'引用',page:'1',selected:'m1'});
 assert.match(html,/night-file-meta"><span>文字资料<\/span><span>v2/);
 assert.match(html,/1 份/);assert.match(html,/aria-current="page"/);
});
test('material reading preserves exact historical version and existing reference actions',()=>{
 const d=fixture(),before=JSON.stringify(d),html=render(d,'view=files&type=text&project=p&q=引用&selected=m1&version=v1');
 assert.match(html,/night-material-view/);assert.match(html,/data-preview-version="v1">历史正文/);
 assert.match(html,/data-action="link-material" data-material="m1" data-version="v1"/);
 assert.match(html,/data-action="source-version" data-material="m1"/);
 assert.match(html,/来源版本/);
 const latest=queryOf(links(html).find(link=>link.href.includes('version=v2')));
 assert.deepEqual(Object.fromEntries(latest),{view:'files',type:'text',project:'p',q:'引用',page:'1',selected:'m1',version:'v2'});
 assert.match(render(d,latest),/data-preview-version="v2">当前正文/);
 const back=queryOf(links(html).find(link=>link.body.includes('返回资料列表')));
 assert.deepEqual(Object.fromEntries(back),{view:'files',type:'text',project:'p',q:'引用',page:'1'});
 assert.deepEqual(directoryLinks(render(d,back)).map(link=>queryOf(link).get('selected')),['m1']);
 assert.equal(d.workspace.references[0].versionId,'v1');
 assert.equal(JSON.stringify(d),before);
});
test('empty directories and filtered misses stay honest and do not create sample records',()=>{
 const d=emptyPersonalWorkspace(),before=JSON.stringify(d),empty=render(d);
 assert.match(empty,/0 份/);assert.match(empty,/暂无符合条件的资料/);assert.doesNotMatch(empty,/本地示例资料/);
 const categories=links(empty).filter(link=>/\blibrary-atlas-entry\b/.test(link.attrs));assert.equal(categories.length,3);
 for(const link of categories){
  assert.match(link.body,/library-atlas-count"><strong>0<\/strong>/);
  assert.doesNotMatch(link.body,/library-atlas-record/);
  assert.match(link.body,/data-library-artwork="(?:door|butterfly|vortex)" aria-hidden="true"/);
  const directory=render(d,queryOf(link));assert.match(directory,/0 份/);assert.equal(directoryLinks(directory).length,0);
 }
 assert.equal(JSON.stringify(d),before);
 const miss=render(fixture(),'view=files&q=不存在的词');assert.match(miss,/0 份/);assert.doesNotMatch(miss,/library-directory-row"/);
 const demo=fixture();demo.isDemo=true;assert.match(render(demo),/本地示例资料/);
});
