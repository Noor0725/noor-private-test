import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {studyHeading} from '../../public/js/study-layout.js';
import {CHAPTER_VIDEOS} from '../../public/js/chapter-video.js';

const css=fs.readFileSync(new URL('../../public/css/flow-layout-refinements.css',import.meta.url),'utf8');
const shell=fs.readFileSync(new URL('../../noor-shell.html',import.meta.url),'utf8');
const copy=[['TITLE'],'标题','CHAPTER','Description'];

test('selected 02 has one film plate while 03, 04 and 08 keep three source plates',()=>{
  for(const [chapter,count] of [['projects',1],['approvals',3],['artifacts',3],['activity',3]]){
    const heading=studyHeading(chapter,1,copy);
    assert.equal((heading.match(/<figure class="study-film\b/g)||[]).length,count,chapter);
    assert.equal((heading.match(/data-chapter-video-media\b/g)||[]).length,1,chapter);
    assert.ok(heading.includes(`data-src="/assets/motion/${CHAPTER_VIDEOS[chapter].file}.mp4"`),chapter);
    assert.equal((heading.match(/<img src="\/assets\/study-media\//g)||[]).length,count-1,chapter);
    assert.match(heading,new RegExp(`data-media-count="${count}"`));
  }
});

test('layout overrides are loaded after the selected gallery and flow UI',()=>{
  assert.ok(shell.indexOf('flow-layout-refinements.css')>shell.indexOf('flow-ui.css'));
  assert.ok(shell.indexOf('flow-layout-refinements.css')>shell.indexOf('selected-gallery.css'));
});

test('Oculus restores the stable oval and the removed photo rule is scoped to 02 alone',()=>{
  assert.match(css,/#chapter-projects \.study-primary\s*\{[^}]*aspect-ratio:1\.24!important/s);
  assert.match(css,/#chapter-projects :is\(\.study-secondary,\.study-tertiary\) \{display:none!important\}/);
  assert.doesNotMatch(css,/#chapter-(?:approvals|activity)[^{]*\{[^}]*display:none/);
  assert.doesNotMatch(css,/#chapter-artifacts[^{}]*\.study-(?:secondary|tertiary)[^{]*\{[^}]*display:none/);
});

test('artifact filenames and dates remain single-line with bounded overflow',()=>{
  assert.match(css,/#chapter-artifacts \.night-file-ledger-row > span\s*\{[^}]*white-space:nowrap;overflow:hidden;text-overflow:ellipsis/s);
  assert.match(css,/grid-template-columns:minmax\(0,\.32fr\) minmax\(0,\.68fr\)/);
  assert.match(css,/overflow-x:auto;overscroll-behavior-x:contain/);
  assert.match(css,/@media\(max-width:900px\)/);
});

test('workflow reserves 44dvh gallery and six columns on tablet widths',()=>{
  assert.match(css,/#chapter-workflows \.workflow-gallery-canvas\s*\{[^}]*height:44vh;height:44dvh;min-height:0/s);
  assert.match(css,/@media\(min-width:768px\)/);
  assert.match(css,/#chapter-workflows \.night-workflow-line\s*\{[^}]*grid-template-columns:repeat\(6,minmax\(0,1fr\)\)/s);
  for(const n of [1,2,3,4])assert.match(css,new RegExp(`\\.workflow-scene-${n} \\{inset:`));
});

test('both current and legacy agent title blocks have explicit 3.5rem separation',()=>{
  assert.match(css,/#chapter-agents \.night-agent-heading \{margin-bottom:3.5rem\}/);
  assert.match(css,/#chapter-agents \.demo-heading\s*\{[^}]*height:auto;min-height:0;margin-bottom:3.5rem!important/s);
});
