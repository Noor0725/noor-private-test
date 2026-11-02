import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import postcss from 'postcss';
import {demoHeading} from '../../public/js/demo-story.js';
const css=fs.readFileSync(new URL('../../public/css/demo-story.css',import.meta.url),'utf8');
const revision=css.slice(css.indexOf('/* v31 desktop framing.'));
const editor=css.slice(css.indexOf('/* Editorial project portal and activity backdrop; desktop only.'));
test('editorial chapter rules stay within dynamic mode and preserve mobile breakpoints',()=>{
 const root=postcss.parse(editor);
 root.walkRules(r=>assert.ok(r.selectors.every(s=>s.startsWith(':root[data-display-mode=dynamic]')||s===':root[data-reduced-motion=true] .workflow-scene-frame img')));
 assert.match(editor,/@media\(min-width:768px\)/);
 assert.match(editor,/@media\(max-width:767px\)/);
 assert.doesNotMatch(editor,/playbackRate|requestAnimationFrame|\.stream-layout-overview/);
});
test('project portal and activity backdrop use separate scoped composition',()=>{
 assert.match(editor,/stream-layout-projects \.demo-media\s*\{[^}]*border-radius:50%/);
 assert.match(editor,/stream-layout-activity \.demo-media\s*\{[^}]*grid-column:1\/-1;[^}]*width:68vw/);
 assert.match(editor,/stream-layout-activity \.demo-parallax-media\s*\{position:sticky;[^}]*mask-image:linear-gradient/);
 assert.match(editor,/stream-layout-activity>\.stream-chapter-body\s*\{grid-column:2/);
 assert.match(editor,/workflow-gallery-canvas\s*\{display:grid;grid-template-columns:repeat\(12/);
});
test('portal grows beyond its old 640px cap; opening changes are color-only',()=>{
 assert.match(revision,/70svh \* 4 \/ 3\),1100px/);
 const root=postcss.parse(revision),opening=[];
 root.walkRules(r=>{if(r.selector.includes('.stream-layout-overview'))opening.push(r);});
 assert.equal(opening.length,2);
 opening.forEach(r=>r.walkDecls(d=>assert.equal(d.prop,'background')));
 assert.doesNotMatch(opening.map(r=>r.toString()).join(''),/#d2c6d5/);
});
test('projects and activity retain real video; workflow combines the original video and supplied gallery',()=>{
 for(const id of ['projects','activity']){
  const html=demoHeading(id,1);
  assert.match(html,/data-chapter-video-media/);
  assert.doesNotMatch(html,/<button|重播|播放中|无声|loop|autoplay/);
 }
 const workflow=demoHeading('workflows',4);
 assert.match(workflow,/workflow-scene-01\.jpeg/);
 assert.match(workflow,/workflow-scene-02\.jpeg/);
 assert.match(workflow,/workflow-scene-03\.jpeg/);
 assert.match(workflow,/data-video-id="workflows"/);
 assert.match(workflow,/data-chapter-video-media/);
 assert.match(revision,/#workspace>footer,[\s\S]*background:#15231f;color:#c0cbb9/);
});
