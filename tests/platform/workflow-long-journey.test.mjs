import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {workflowReadingGeometry,workflowCameraMetrics,workflowScrollPath,workflowScrollForX,workflowScrollForReadingX} from '../../public/js/reference-workflow-motion.js';
import {renderPage,overview} from '../../public/js/workflow-views.js';
import {demoHeading} from '../../public/js/demo-story.js';
import {migrateWorkspace} from '../../public/js/workspace-model.js';
import {emptyPersonalWorkspace,createPersonalProject} from '../../public/js/personal-workspace.js';
const seed=name=>JSON.parse(fs.readFileSync(new URL(`../../public/data/${name}.json`,import.meta.url),'utf8'));
const stylesheet=name=>fs.readFileSync(new URL(`../../public/css/${name}.css`,import.meta.url),'utf8');
// Inspect the leaf rules in these stylesheets without a browser or a new dependency.
const cssRules=css=>[...css.replace(/\/\*[\s\S]*?\*\//g,'').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([,selector,body])=>({selector:selector.trim().replace(/\s+/g,' '),body}));
const declarations=rule=>Object.fromEntries(rule.body.split(';').filter(value=>value.includes(':')).map(value=>{const colon=value.indexOf(':');return[value.slice(0,colon).trim(),value.slice(colon+1).trim()];}));
// These title selectors contain only :root, single-argument :has, attributes,
// IDs, classes and combinators. Fail rather than miscount a more complex selector.
function titleSpecificity(selector){
 let rest=selector.replace(/:has\(([^()]*)\)/g,' $1 ');
 assert.doesNotMatch(rest,/[(),]|::/,'extend the specificity check before adding complex title selectors');
 const ids=(rest.match(/#[\w-]+/g)||[]).length,attributes=(rest.match(/\[[^\]]*\]/g)||[]).length;
 rest=rest.replace(/#[\w-]+|\[[^\]]*\]/g,' ');
 const classes=(rest.match(/\.[\w-]+|:[\w-]+/g)||[]).length;
 rest=rest.replace(/\.[\w-]+|:[\w-]+/g,' ');
 return[ids,attributes+classes,(rest.match(/[a-zA-Z][\w-]*/g)||[]).length];
}
const moreSpecific=(left,right)=>{for(let i=0;i<left.length;i++)if(left[i]!==right[i])return left[i]>right[i];return false;};
test('six real stages span the reference distance at every desktop width',()=>{
 for(const screen of [1000,1280,1440,1728,1920,2560]){
  const viewport=screen-320,{distance,stopWidth}=workflowReadingGeometry(screen,viewport,6);
  assert.ok(Math.abs(stopWidth*6-viewport-screen*3.11)<1e-8);
  assert.ok(stopWidth<viewport,'each actual stage remains independently readable');
  for(const h of [150,300,600,900]){
   const m=workflowCameraMetrics(h,distance);
   assert.ok(m.exitStart-m.entrySpan>screen*2.45,'there is a long true horizontal interval, beyond both turns');
   for(const x of [0,1,stopWidth,distance/2,distance-1,distance])assert.ok(Math.abs(workflowScrollPath(workflowScrollForX(x,h,distance),h,distance).x-x)<1e-7);
   assert.equal(workflowScrollPath(m.releaseAt+500,h,distance).x,distance);
  }
 }
});
test('workflow is fully text-only and retains 36 real status links and version evidence',()=>{
 const d=migrateWorkspace(seed('workflow-v3'),seed('workspace-v1')),before=JSON.stringify(d);
 const html=renderPage(d,['workflows'],new URLSearchParams('project=ppt'));
 const main=html.split('<template data-workflow-drawer>')[0];
 assert.equal((main.match(/data-workflow-step=/g)||[]).length,d.projects.length*6);
 assert.equal((main.match(/class="reference-workflow-evidence"/g)||[]).length,d.projects.length*6);
 assert.equal((main.match(/class="reference-workflow-stage-description"/g)||[]).length,6);
 assert.doesNotMatch(main,/<img\b|<video\b|data-workflow-media-slot|reference-workflow-intro-media/);
 assert.doesNotMatch(demoHeading('workflows',4),/<img\b|<video\b|workflow-gallery-canvas/);
 assert.match(main,/课程需求单_输入示例/);assert.match(main,/精品课_内容策划稿/);
 assert.equal(JSON.stringify(d),before);
 for(const chapter of ['approvals','artifacts','library','activity','settings'])assert.match(demoHeading(chapter,1),/<video\b/);
 assert.match(demoHeading('projects',1),/<img\b/);assert.match(demoHeading('agents',6),/<img\b/);
});

test('keyboard reading of the last stage keeps its focused row vertically visible',()=>{
 for(const screen of [1280,1440,1920])for(const height of [800,1080,1200])for(const inset of [92,156,220,412]){
  const d=workflowReadingGeometry(screen,screen-320,6).distance;
  const camera=Math.min(height,(height-80-496)*Math.PI/1.44);
  const at=workflowScrollForReadingX(d,camera,d,inset),p=workflowScrollPath(at,camera,d);
  assert.ok(inset+p.y>=8-1e-7);
  assert.ok(d-p.x<(screen-320)/3,'the final stage remains mostly visible');
 }
});

test('large project directories have a bounded reading list without hiding records',()=>{
 const css=fs.readFileSync(new URL('../../public/css/reference-workflow-motion.css',import.meta.url),'utf8');
 assert.match(css,/reference-workflow-intro \.reference-workflow-project-list\{max-height:420px;overflow-y:auto/);
});

test('zero to one to zero real projects retain the workflow heading without inventing a reading rail',async()=>{
 const stream=await import('../../public/js/dynamic-stream.js');
 const empty=emptyPersonalWorkspace(),one=structuredClone(empty);
 createPersonalProject(one,{name:'首个真实项目',category:'个人项目',owner:'本人',description:'整理输入',acceptance:'核对完成',stage:'需求整理',next:'确认来源'},'2026-11-07T15:00:00.000Z','workflow-first-project');
 const before=[JSON.stringify(empty),JSON.stringify(one)],headings=[];
 stream.resetStreamContexts();
 try{
  for(const [index,data] of [empty,one,empty].entries()){
   const html=stream.streamMarkup(data,['workflows'],new URLSearchParams(),renderPage,overview);
   const chapter=html.split('id="chapter-workflows"')[1]?.split('id="chapter-library"')[0];
   assert.ok(chapter,`workflow chapter exists in transition ${index}`);
   const heading=chapter.match(/<header class="demo-heading workflow-gallery"[\s\S]*?<\/header>/)?.[0];
   assert.ok(heading,`heading survives transition ${index}`);headings.push(heading);
   assert.match(heading,/<h2 id="stream-title-workflows"[^>]*>工作流<\/h2>/);
   assert.doesNotMatch(heading,/<img\b|<video\b|workflow-gallery-canvas/);
   const main=chapter.split('<template data-workflow-drawer>')[0];
   assert.equal((main.match(/data-reference-workflow(?:\s|>)/g)||[]).length,data.projects.length?1:0);
   assert.equal((main.match(/data-reference-workflow-stop=/g)||[]).length,data.projects.length?6:0);
   assert.equal((main.match(/data-workflow-step=/g)||[]).length,data.projects.length*6);
   if(!data.projects.length)assert.match(main,/暂无项目运行/);
  }
  assert.equal(headings[0],headings[1]);assert.equal(headings[1],headings[2]);
  assert.deepEqual([JSON.stringify(empty),JSON.stringify(one)],before,'rendering never changes the real project source');
 }finally{stream.resetStreamContexts();}
});

test('workflow base layout and compact title do not require mounted motion or project rows',()=>{
 const css=stylesheet('reference-workflow-motion'),rules=cssRules(css),mobile=stylesheet('business-mobile-workflow');
 const chapter=':root[data-display-mode=dynamic] #route-view #chapter-workflows:has(> .workflow-gallery)';
 for(const source of [css,mobile]){
  assert.doesNotMatch(source,/data-reference-workflow-mounted/,'presentation must not depend on a successfully mounted rail');
  assert.doesNotMatch(source,/#chapter-workflows:has\(\[data-reference-workflow\]\)/,'chapter spacing must not depend on project rows');
 }
 const base=rules.find(rule=>rule.selector===chapter);
 assert.ok(base,'the chapter layout matches a heading even with zero projects');
 assert.equal(declarations(base)['min-height'],'0');assert.equal(declarations(base).height,'auto');
 const gallery=rules.find(rule=>rule.selector===chapter+' > .workflow-gallery'&&declarations(rule).height);
 assert.ok(gallery);assert.equal(declarations(gallery).height,'auto!important','empty state must not keep the old 44dvh gallery');
 const title=rules.findLast(rule=>rule.selector.endsWith('.workflow-gallery-title .demo-english')&&declarations(rule).font);
 assert.ok(title);assert.ok(title.selector.startsWith(chapter+' > .workflow-gallery '));
 assert.match(declarations(title).font,/\b12px\/1\.5\s+var\(--font-ui\)!important$/);
 const compactGallery=rules.findLast(rule=>rule.selector===chapter+' > .workflow-gallery');
 assert.equal(declarations(compactGallery)['min-height'],'220px!important');
 const mobileRules=cssRules(mobile),mobileChapter=mobileRules.find(rule=>rule.selector===chapter);
 assert.ok(mobileChapter);assert.equal(declarations(mobileChapter).padding,'var(--mobile-nav-clearance,84px) 20px 40px!important');
 const mobileGallery=mobileRules.find(rule=>rule.selector.replace(/\s*>\s*/g,'>')===(chapter+' > .workflow-gallery').replace(/\s*>\s*/g,'>'));
 assert.ok(mobileGallery,'zero and one project use the same later mobile gallery box');
 assert.equal(declarations(mobileGallery)['min-height'],'0!important');assert.equal(declarations(mobileGallery).padding,'8px 0 28px!important');
});

test('the compact title font shorthand resolves to a globally loaded font token',()=>{
 const shell=fs.readFileSync(new URL('../../noor-shell.html',import.meta.url),'utf8');
 assert.match(shell,/<link\b[^>]*rel="stylesheet"[^>]*href="(?:\.\/)?css\/type-unification\.css"[^>]*>/,'the token stylesheet is loaded in both empty and populated states');
 const typography=cssRules(stylesheet('type-unification')).filter(rule=>rule.selector===':root');
 assert.ok(typography.length,'font tokens must be defined on the global root');
 const tokens=Object.assign({},...typography.map(declarations));
 const title=cssRules(stylesheet('reference-workflow-motion')).findLast(rule=>rule.selector.endsWith('.workflow-gallery-title .demo-english')&&declarations(rule).font);
 assert.ok(title);
 const font=declarations(title).font,references=[...font.matchAll(/var\((--[\w-]+)\)/g)];
 assert.ok(references.length,'check the actual shorthand variable, not an unrelated token declaration');
 for(const [,name] of references){
  assert.ok(Object.hasOwn(tokens,name)&&tokens[name].trim(),`${name} must resolve; an undefined variable invalidates the entire font shorthand`);
  assert.doesNotMatch(tokens[name],/var\(|^(?:initial|inherit|unset|revert)(?:\s|$)/,'the font stack must be concrete rather than another unresolved value');
  assert.match(tokens[name],/\b(?:sans-serif|serif|monospace)\b/,'a real font stack includes a generic fallback');
 }
});

test('later mobile styles keep 12px English and 40px Chinese titles when the real rail mounts',()=>{
 const rules=cssRules(stylesheet('reference-workflow-motion'));
 const title=rules.findLast(rule=>rule.selector.endsWith('.workflow-gallery-title .demo-english')&&declarations(rule).font);
 assert.ok(title);assert.match(declarations(title).font,/12px[^;]*!important$/);
 const mobileRules=cssRules(stylesheet('business-mobile-workflow')).filter(rule=>rule.selector.endsWith('.workflow-gallery-title .demo-english')&&declarations(rule)['font-size']);
 assert.ok(mobileRules.length,'exercise the actual later-loaded mobile title overrides');
 for(const legacy of mobileRules){
  assert.ok(moreSpecific(titleSpecificity(title.selector),titleSpecificity(legacy.selector)),`the compact title must beat a later mobile rule: ${legacy.selector}`);
 }
 const chinese=rules.findLast(rule=>rule.selector.endsWith('.workflow-gallery-title h2')&&declarations(rule)['font-size']);
 assert.ok(chinese);assert.equal(declarations(chinese)['font-size'],'40px!important');
 const mobileChinese=cssRules(stylesheet('business-mobile-workflow')).filter(rule=>rule.selector.endsWith('.workflow-gallery-title h2')&&declarations(rule)['font-size']);
 assert.ok(mobileChinese.length);
 for(const legacy of mobileChinese)assert.ok(moreSpecific(titleSpecificity(chinese.selector),titleSpecificity(legacy.selector)),`the 40px heading must beat a later mobile rule: ${legacy.selector}`);
});
