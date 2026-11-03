import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=p=>fs.readFileSync(new URL('../../'+p,import.meta.url),'utf8');
test('decorative face is opt-in for pure-English chapter titles, never body or identifiers',()=>{
 const css=read('public/css/type-unification.css');
 for(const name of ['bodyCJK','headingCJK','numeric','displayLatin']){
  const family=css.match(new RegExp('--'+name+':([^;]+);'))?.[1];assert.ok(family);assert.doesNotMatch(family,/Cosmic/i);
 }
 assert.match(css,/\.chapter-display-title/);
 for(const p of ['study-layout.js','demo-story.js'])assert.match(read('public/js/'+p),/demo-english chapter-display-title/);
});
test('chapter CSS contains no legacy full viewport-height measurements',()=>{
 for(const name of fs.readdirSync(new URL('../../public/css/',import.meta.url)).filter(x=>x.endsWith('.css'))){
  assert.doesNotMatch(read('public/css/'+name),/\b100(?:s|l)?vh\b/,name);
 }
});
test('overview summary remains open and uses regular and italic editorial copy',()=>{
 assert.match(read('public/js/dynamic-stream.js'),/<details class="night-overview-disclosure" open>/);
 assert.match(read('public/js/dynamic-stream.js'),/一起<em>工作，<\/em>/);
 assert.match(read('public/css/flow-surfaces.css'),/background:#f6f3ec/);
});
test('settings query selection has a history entry and both motion lifecycles are cleaned up',()=>{
 assert.match(read('public/js/app.js'),/base==='#\/settings'.*history\.pushState\(history\.state,'',location\.pathname\+location\.search\+next\)/);
 const stream=read('public/js/dynamic-stream.js');
 assert.match(stream,/mountSettingsMotion\(root\)/);assert.match(stream,/mountFlowSurfaces\(document\)/);
 assert.match(stream,/dispose=\(\)=>\{stopFlowSurfaces\(\);stopSettingsMotion\(\)/);
});
