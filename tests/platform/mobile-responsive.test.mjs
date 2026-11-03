import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import postcss from 'postcss';
import {demoHeading} from '../../public/js/demo-story.js';
import {CHAPTER_VIDEOS} from '../../public/js/chapter-video.js';
import {assertSelectedGallery,assertOriginalWorkflowGallery,selectedMedia} from './fixtures/selected-media.mjs';
import {activityDisplayText,renderNightBusiness} from '../../public/js/night-business.js';
import {renderNightWorkspacePage} from '../../public/js/night-workspace.js';
import {emptyPersonalWorkspace} from '../../public/js/personal-workspace.js';
const css=fs.readFileSync(new URL('../../public/css/mobile-responsive.css',import.meta.url),'utf8');
const shell=fs.readFileSync(new URL('../../noor-shell.html',import.meta.url),'utf8');
test('mobile overrides are entirely scoped below 768px and after the chapter cascade',()=>{
 const root=postcss.parse(css);
 for(const rule of root.nodes.filter(n=>n.type!=='comment')){
  assert.equal(rule.type,'atrule');assert.equal(rule.name,'media');assert.equal(rule.params,'(max-width:767px)');
  rule.walkRules(r=>assert.ok(r.selectors.every(s=>s.startsWith(':root[data-display-mode=dynamic]'))));
 }
 assert.ok(shell.indexOf('css/mobile-responsive.css')>shell.indexOf('css/demo-story.css'));
 assert.match(shell,/href="css\/mobile-responsive.css" media="\(max-width:767px\)"/);
 assert.doesNotMatch(css,/narrative-hero-film|requestAnimationFrame|animation:/);
 root.walkDecls('font-family',d=>assert.ok(d.parent.selectors.every(s=>/\.agent-entry-time|\.identifier-copy button,\.night-event time/.test(s))));
});
test('compact selected galleries keep all three images; remaining video ratios and original workflow gallery stay responsive',()=>{
 for(const id of ['library','settings']){
  assert.ok(demoHeading(id,1).includes(`--demo-media-ratio:1280 / ${CHAPTER_VIDEOS[id].height}`));
 }
 for(const id of Object.keys(selectedMedia))assertSelectedGallery(demoHeading(id,1),id);
 const workflow=demoHeading('workflows',4);
 assertOriginalWorkflowGallery(workflow);
 assert.match(workflow,/workflow-gallery-canvas/);
 assert.doesNotMatch(workflow,/--demo-media-ratio/);
 assert.match(workflow,/data-video-id="workflows"/);
 const galleryCss=fs.readFileSync(new URL('../../public/css/demo-story.css',import.meta.url),'utf8');
 assert.match(galleryCss,/@media\(max-width:767px\)\s*\{[^}]*workflow-gallery/s);
 assert.match(galleryCss,/workflow-gallery-canvas\s*\{grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
 assert.match(galleryCss,/@media\(prefers-reduced-motion:reduce\)/);
 assert.match(galleryCss,/:root\[data-reduced-motion=true\] \.workflow-scene-frame img\{transition:none\}/);
 assert.match(galleryCss,/\.workflow-scene-frame\s*\{[^}]*aspect-ratio:2\.18/);
 const selectedCss=fs.readFileSync(new URL('../../public/css/selected-gallery.css',import.meta.url),'utf8');
 assert.ok(shell.indexOf('css/selected-gallery.css')>shell.indexOf('css/mobile-responsive.css'));
 assert.match(selectedCss,/@media\(max-width:900px\)/);
 assert.match(selectedCss,/\.study-target \.study-gallery\{display:grid!important/);
 assert.match(selectedCss,/:is\(\.study-secondary,\.study-tertiary\)\{display:block!important/);
 assert.match(selectedCss,/\.study-target \.study-film img\{height:100%;object-fit:cover/);
 assert.match(demoHeading('agents',6),/--demo-media-ratio:3456 \/ 1948/);
 assert.equal(demoHeading('overview',0),'');
 assert.match(css,/object-fit:contain!important/);
 assert.match(css,/\.demo-chapter \.demo-parallax-media\{[^}]*inset:0;[^}]*transform:none!important/);
});
test('workflow timeline derives its six nodes and expandable selection from project data',()=>{
 const d=emptyPersonalWorkspace();
 d.projects.push({id:'p',name:'合成项目一',category:'软件开发',lifecycle:'active'});
 const ui={e:v=>String(v??''),url:(path,params={})=>`#/${path}?${new URLSearchParams(params)}`,a:(path,label)=>`<a href="#/${path}">${label}</a>`,badge:v=>`<span>${v}</span>`,rows:()=>'',select:()=>'',time:v=>v};
 const render=query=>renderNightWorkspacePage(d,['workflows'],new URLSearchParams(query),ui);
 const initial=render('project=p');
 assert.match(initial,/合成项目一/);
 assert.equal((initial.match(/class="night-step /g)||[]).length,6);
 assert.match(initial,/aria-current="step"[^>]*><span class="night-step-number">01/);
 assert.match(initial,/class="night-disclosure night-node-detail"\s*>/);
 d.workspace.materials.push({id:'m',name:'合成输入',source:'本地测试',currentVersionId:'v1',versions:[{id:'v1',label:'v1',summary:'测试',content:'内容'}]});
 d.workspace.references.push({projectId:'p',materialId:'m',versionId:'v1'});
 const expanded=render('project=p&step=content-review');
 assert.match(expanded,/aria-current="step"[^>]*><span class="night-step-number">02/);
 assert.match(expanded,/aria-expanded="true"[^>]*><span class="night-step-number">03/);
 assert.match(expanded,/class="night-disclosure night-node-detail" open>/);
 assert.match(expanded,/尚无对应材料与审批/);
 assert.doesNotMatch(expanded,/已确认|自动执行成功/);
});
test('workflow and agent grid fixes replace the legacy narrow columns',()=>{
 assert.match(css,/\.night-workflow-line\{grid-template-columns:minmax\(0,1fr\)/);
 assert.match(css,/\.night-step\{display:grid;grid-template-columns:28px minmax\(0,1fr\) minmax\(84px,\.85fr\)/);
 assert.match(css,/\.night-agent-entry\{position:relative;grid-template-columns:32px minmax\(0,1fr\)/);
 assert.match(css,/\.demo-heading\{[^}]*inset:auto;width:100%/);
 assert.match(css,/safe-area-inset-top/);assert.match(css,/scroll-margin-top:var\(--mobile-nav-clearance\)/);
});
test('mobile editorial refinements keep accessible links and uncropped original agent portraits',()=>{
 assert.match(css,/\.night-step-point\{display:none\}/);
 assert.match(css,/\.night-step-state\{[^}]*grid-column:3;[^}]*text-align:right/);
 assert.match(css,/\.night-agent-number\{position:static;grid-column:1;grid-row:1/);
 assert.match(css,/\.night-agent-image\{grid-column:1\/-1;grid-row:3/);
 assert.match(css,/\.night-agent-image>img\{height:auto;object-fit:contain/);
 assert.match(css,/:focus-visible\{outline:2px solid #eee1d2;outline-offset:4px\}/);
 assert.match(css,/body::before\{[^}]*background:var\(--mobile-nav-surface\)/);
 assert.match(css,/\.quick-actions-toggle\{[^}]*min-height:44px;[^}]*border-radius:0;[^}]*backdrop-filter:none/);
 assert.match(css,/\.agent-entry-status\{background:transparent;[^}]*box-shadow:none/);
});
test('repeated Chinese separators are display-only; raw activity, URLs and ellipsis stay verbatim',()=>{
 const detail='记录。。 。。 查看 https://example.test/v1.0?a=1；； 继续…… ..';
 assert.equal(activityDisplayText(detail),'记录。 查看 https://example.test/v1.0?a=1； 继续…… ..');
 const item={id:'a',title:'送审：：',detail,at:'2026-10-30',actor:'本人',source:'personal',projectId:'p',result:'ok'};
 const before=JSON.stringify(item);
 const html=renderNightBusiness({page:'activity',d:{projects:[{id:'p',name:'项目'}]},q:new URLSearchParams('selected=a'),list:[item],parts:{time:x=>x,rows:()=>'',filters:''}});
 assert.match(html,/<strong>送审：<\/strong>/);
 assert.ok(html.includes('记录。 查看 https://example.test/v1.0?a=1； 继续…… ..'));
 assert.ok(html.includes('记录。。 。。 查看 https://example.test/v1.0?a=1；； 继续…… ..'));
 assert.equal(JSON.stringify(item),before);
});
