import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read=name=>fs.readFileSync(new URL('../../public/css/'+name,import.meta.url),'utf8');
const css=read('business-reading-refinement.css').replace(/\/\*[\s\S]*?\*\//g,'');
const chapter=read('xdr-light.css');
const surfaces=read('polish-surfaces.css');
const block=selector=>{
 const start=css.indexOf(selector);
 assert.notEqual(start,-1,selector);
 return css.slice(start,css.indexOf('}',start)+1);
};

test('the file reader has a neutral palette and the Business chapters retain their own colors',()=>{
 const palettes={
  projects:['#171714','224 177 104','#f1d0a2','34 32 25','26 25 20'],
  artifacts:['#211829','185 147 232','#e5ccff','45 32 54','36 25 43'],
  library:['#111e2c','144 174 232','#d2e0ff','27 43 60','21 34 48'],
  approvals:['#0d1b28','103 181 236','#c5e9ff','23 40 55','16 31 44'],
  workflows:['#24180f','239 170 101','#ffd1a6','48 33 21','39 26 17']
 };
 const fileReader=['#0e1013','205 211 217','#d5dbe1','22 24 28','35 38 43'];
 for(const [page,chapterColors] of Object.entries(palettes)){
  const [ground,rgb,accent,panel,inner]=page==='artifacts'?fileReader:chapterColors;
  const selector=['approvals','workflows'].includes(page)?`#detail-dialog.noor-inspector[data-inspector-page=${page}] {`:`[data-detail-page=${page}] #detail-page {`;
  const palette=block(selector);
  for(const [token,value] of [['ground',ground],['rgb',rgb],['accent',accent],['panel-rgb',panel],['inner-rgb',inner]])assert.ok(palette.includes(`--business-${token}:${value}`));
  for(const value of chapterColors.slice(0,3))assert.ok(chapter.includes(value),`${page}: ${value}`);
  for(const value of chapterColors.slice(3))assert.ok(surfaces.includes(value),`${page}: ${value}`);
 }
});

test('the refinement is dynamic-only and does not style chapters or agent media',()=>{
 for(const match of css.matchAll(/([^{}]+)\{/g)){
  const selector=match[1].trim();
  if(selector.startsWith('@'))continue;
  assert.match(selector,/:root\[data-display-mode=dynamic\]/);
  assert.match(selector,/#detail-page|#detail-dialog/);
 }
 assert.doesNotMatch(css,/#route-view|#chapter-|\[data-detail-page=agents\]|@font-face|url\(/);
 assert.doesNotMatch(css,/(?:^|[\s,])(?:video|img|iframe|canvas|\.file-image|\.pdf-preview|\.chapter-video)[\s.{:]/);
 assert.doesNotMatch(css,/(?:filter|mix-blend-mode|object-fit|object-position)\s*:/);
});

test('inspector size, native scrolling, animation and history remain outside this presentation layer',()=>{
 for(const match of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)){
  if(!match[1].trim().endsWith('[data-inspector-page=workflows])'))continue;
  assert.doesNotMatch(match[2],/(?:^|;)\s*(?:inset|position|width|height|max-height|overflow|overscroll-behavior|transform|clip-path|animation|transition)\s*:/);
 }
 assert.doesNotMatch(css,/(?:[;{]\s*)(?:display\s*:\s*none|visibility\s*:\s*hidden|pointer-events\s*:\s*none|touch-action\s*:|content\s*:)/);
});

test('tabs, forms and focus retain readable touch targets without clipping content',()=>{
 assert.match(css,/\.page-tabs :is\(a,button\[data-noor-route\]\)[^{]*\{[^}]*min-height:44px/);
 assert.match(css,/:is\(\.outline-button,\.primary-button,\.preview-toolbar button,input,textarea,select\)[^{]*\{[^}]*min-height:44px/);
 assert.match(css,/:focus-visible\s*\{\s*outline:2px solid var\(--business-accent\);outline-offset:4px/);
 assert.match(css,/@media\(max-width:767px\)/);
 assert.match(css,/grid-template-columns:76px minmax\(0,1fr\)/);
 assert.match(css,/grid-template-columns:minmax\(0,1fr\)/);
 assert.doesNotMatch(css,/text-overflow\s*:\s*ellipsis|line-clamp|overflow\s*:\s*hidden/);
});

test('generated text inherits the Business palette without touching original file previews',()=>{
 assert.match(css,/\.file-preview:has\(\.night-document,\.text-document\)/);
 assert.match(css,/:is\(\.night-document,\.text-document\)[^{]*\{[^}]*color:var\(--business-text\)/);
 assert.match(css,/\.night-document :is\(h3,h4,h5,h6,p\)[^{]*\{\s*color:inherit/);
 assert.match(css,/--reading-ground:var\(--business-ground\)/);
 assert.match(css,/--flow-ink:var\(--business-text\)/);
});
