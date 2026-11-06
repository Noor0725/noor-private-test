import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=p=>fs.readFileSync(new URL('../../'+p,import.meta.url),'utf8');
test('primary pages use the original Cosmic face, including controls and identifiers, with explicit child-page boundaries',()=>{
 const base=read('public/css/type-unification.css'),css=read('public/css/xdr-light.css');
 // Existing readable fallbacks remain intact. The original font has no CJK glyphs.
 for(const name of ['bodyCJK','headingCJK','numeric','displayLatin']){
  const family=base.match(new RegExp('--'+name+':([^;]+);'))?.[1];assert.ok(family);assert.doesNotMatch(family,/Cosmic/i);
 }
 const scope=css.slice(css.indexOf('/* The owner requested'));
 assert.match(scope,/#route-view \.dynamic-chapter :not\(:where\(/);
 assert.match(scope,/font-family:"Cosmic Solace",var\(--main-cjk,var\(--bodyCJK\)\)!important/);
 for(const boundary of ['#detail-dialog','.night-detail-view','.night-review-detail','.night-file-detail','.night-material-view','.agent-work','.night-library-list','.night-event-body','.night-disclosure-body','.settings-split>.page-panel'])assert.ok(scope.includes(boundary),boundary);
 const excluded=scope.slice(scope.indexOf(':not(:where('),scope.indexOf(')){'));
 for(const primary of ['.night-project-row','.night-review-row','.night-file-ledger-row','button','input'])assert.ok(!excluded.includes(primary),`${primary} remains in the owner's main-page font scope`);
 assert.match(read('public/js/study-layout.js'),/demo-english chapter-display-title/);
 assert.match(read('public/js/editorial-opening.js'),/editorial-wordmark chapter-display-title/);
 assert.match(css,/#detail-page\{[^}]*font-family:var\(--bodyCJK\)/);
});
test('chapters avoid legacy viewport heights, with a stable compact opening for browser toolbars',()=>{
 for(const name of fs.readdirSync(new URL('../../public/css/',import.meta.url)).filter(x=>x.endsWith('.css'))){
  const css=read('public/css/'+name);
  if(name==='business-mobile-opening.css'){
   // iOS browser chrome must not resize an already-scrolling sticky stage.
   // The new compact-only layer deliberately uses the small viewport and
   // falls back to normal flow for short touch windows.
   assert.doesNotMatch(css,/\b100(?:l)?vh\b/,name);
   assert.match(css,/@media \(max-width:999px\), \(max-height:699px\), \(pointer:coarse\)/);
   assert.match(css,/height:100svh/);
   assert.match(css,/@media \(max-height:620px\) and \(pointer:coarse\)/);
  }else assert.doesNotMatch(css,/\b100(?:s|l)?vh\b/,name);
 }
});
test('overview summary remains open, with complete authored lines and unboxed reading surfaces',()=>{
 const stream=read('public/js/dynamic-stream.js'),css=read('public/css/xdr-light.css'),shell=read('noor-shell.html');
 assert.match(stream,/<details class="night-overview-disclosure" open>/);
 assert.match(stream,/一起<em>工作，<\/em>/);
 assert.equal((stream.match(/<span data-statement-line>/g)||[]).length,3);
 assert.match(css,/\.narrative-collage>\.panel\{[^}]*border:0;[^}]*border-radius:0;[^}]*background:none/);
 assert.doesNotMatch(shell,/data-dynamic-css="css\/flow-surfaces\.css"/);
});
test('settings uses the shared complete-URL navigator and both motion lifecycles are cleaned up',()=>{
 assert.match(read('public/js/app.js'),/function go\(path,params=\{\}\)\{navigation\.navigate\(url\(path,params\)\);\}/);
 const stream=read('public/js/dynamic-stream.js');
 assert.match(stream,/mountSettingsMotion\(root\)/);assert.match(stream,/mountFlowSurfaces\(document\)/);
 assert.match(stream,/dispose=\(\)=>\{settings\.dispose\(\);stopFlowSurfaces\(\);stopSettingsMotion\(\)/);
});
