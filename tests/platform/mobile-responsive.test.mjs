import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import postcss from 'postcss';
import {demoHeading} from '../../public/js/demo-story.js';
import {CHAPTER_VIDEOS} from '../../public/js/chapter-video.js';
import {assertOriginalVideo} from './fixtures/selected-media.mjs';
import {activityDisplayText,renderNightBusiness} from '../../public/js/night-business.js';
import {renderNightWorkspacePage} from '../../public/js/night-workspace.js';
import {emptyPersonalWorkspace} from '../../public/js/personal-workspace.js';
const css=fs.readFileSync(new URL('../../public/css/mobile-responsive.css',import.meta.url),'utf8');
const editorial=fs.readFileSync(new URL('../../public/css/xdr-light.css',import.meta.url),'utf8');
const shell=fs.readFileSync(new URL('../../noor-shell.html',import.meta.url),'utf8');
const tree=postcss.parse(editorial),mobileBlocks=tree.nodes.filter(n=>n.type==='atrule'&&n.name==='media'&&n.params==='(max-width:767px)'),mobile=mobileBlocks[0];
function values(s){let found;for(const block of mobileBlocks)block.walkRules(r=>{if(r.selector.endsWith(s))found=Object.fromEntries(r.nodes.filter(n=>n.type==='decl').map(d=>[d.prop,d.value]));});assert.ok(found,s);return found;}

test('mobile accessibility layer remains scoped below 768px before the final editorial cascade',()=>{
 const root=postcss.parse(css);
 for(const rule of root.nodes.filter(n=>n.type!=='comment')){
  assert.equal(rule.type,'atrule');assert.equal(rule.name,'media');assert.equal(rule.params,'(max-width:767px)');
  rule.walkRules(r=>assert.ok(r.selectors.every(s=>s.startsWith(':root[data-display-mode=dynamic]'))));
 }
 assert.match(shell,/href="css\/mobile-responsive.css" media="\(max-width:767px\)"/);
 assert.ok(shell.indexOf('css/xdr-light.css')>shell.indexOf('css/mobile-responsive.css'));
 assert.ok(shell.indexOf('css/mobile-responsive.css')>shell.indexOf('css/precise-interactions.css'));
 assert.doesNotMatch(css,/requestAnimationFrame|animation:/);
 assert.match(css,/safe-area-inset-top/);assert.match(css,/scroll-margin-top:var\(--mobile-nav-clearance\)/);
});
test('mobile headings and opening stack without replacing or cropping original chapter media',()=>{
 assert.ok(mobile);assert.equal(values('.editorial-heading .demo-title')['grid-template-columns'],'1fr');
 assert.equal(values('.editorial-opening-footer')['grid-template-columns'],'1fr');
 assert.equal(values('.narrative-statement')['grid-template-columns'],'1fr');
 for(const id of ['approvals','artifacts','workflows','library','activity','settings']){
  const html=demoHeading(id,1);assertOriginalVideo(html,id);
  assert.match(html,new RegExp(`width="1280" height="${CHAPTER_VIDEOS[id].height}"`));
  assert.equal((html.match(/<video\b/g)||[]).length,1);
  assert.doesNotMatch(html,/workflow-gallery|study-gallery|assets\/study-media/);
 }
 const projects=demoHeading('projects',1);assert.match(projects,/projects-source-hq-20261028\.jpg/);assert.doesNotMatch(projects,/<video/);
 const agents=demoHeading('agents',6);assert.match(agents,/width="3456" height="1948"/);assert.doesNotMatch(agents,/<video/);
 assert.match(editorial,/editorial-film>img[^}]*height:auto[^}]*object-fit:contain/);
 assert.match(editorial,/editorial-film :is\(\.chapter-video-stage,video\)[^}]*height:auto!important[^}]*object-fit:contain!important/);
});
test('narrow working lists keep usable columns, visible focus and a full-width review panel',()=>{
 assert.equal(values('.library-directory-layout')['grid-template-columns'],'1fr');
 assert.match(values('#chapter-agents .night-agent-entry')['grid-template-columns'],/100px minmax\(0,1fr\)/);
 assert.match(css,/\.night-workflow-line\{grid-template-columns:minmax\(0,1fr\)/);
 assert.match(css,/\.night-step\{display:grid;grid-template-columns:28px minmax\(0,1fr\)/);
 assert.match(editorial,/:focus-visible\{outline:2px solid var\(--xdr-lit\);outline-offset:4px/);
 assert.equal(values('#detail-dialog.noor-inspector').width,'100vw');
 assert.match(values('#detail-dialog.noor-inspector').padding,/safe-area-inset-bottom/);
 assert.match(editorial,/\[data-activity-toggle\][^}]*min-height:44px/);
});
test('repeated Chinese separators are display-only; raw activity, URLs and ellipsis stay verbatim',()=>{
 const detail='记录。。 。。 查看 https://example.test/v1.0?a=1；； 继续…… ..';
 assert.equal(activityDisplayText(detail),'记录。 查看 https://example.test/v1.0?a=1； 继续…… ..');
 const item={id:'a',title:'送审：：',detail,at:'2026-10-30',actor:'本人',source:'personal',projectId:'p',result:'ok'};
 const before=JSON.stringify(item);
 const html=renderNightBusiness({page:'activity',d:{projects:[{id:'p',name:'项目'}]},q:new URLSearchParams('view=list&selected=a'),list:[item],parts:{time:x=>x,rows:()=>'',filters:''}});
 assert.match(html,/<strong>送审：<\/strong>/);
 assert.ok(html.includes('记录。 查看 https://example.test/v1.0?a=1； 继续…… ..'));
 assert.ok(html.includes('记录。。 。。 查看 https://example.test/v1.0?a=1；； 继续…… ..'));
 assert.equal(JSON.stringify(item),before);
});

test('legacy mobile art cannot force the new chapter bodies into a horizontal flex row',()=>{
 const legacy=postcss.parse(css);
 legacy.walkRules(r=>{if(r.selector.includes('.demo-chapter'))for(const d of r.nodes.filter(n=>n.type==='decl'))assert.ok(!(d.prop==='display'&&d.value==='flex'&&d.important),r.selector);});
 const chapter=tree.nodes.find(n=>n.type==='rule'&&n.selector===':root[data-display-mode=dynamic] #route-view .dynamic-chapter');
 assert.equal(chapter.nodes.find(n=>n.prop==='display')?.value,'block');
 assert.equal(values('#chapter-library .editorial-heading')['grid-template-columns'],'minmax(0,1fr) 92px');
 assert.doesNotMatch(css,/\.demo-english\{[^}]*font-size:[^}]*!important/);
});
