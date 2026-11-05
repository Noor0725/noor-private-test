import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {demoHeading,mountDemoMotion} from '../../public/js/demo-story.js';
import {editorialHeading,studyHeading,studyVariantFor} from '../../public/js/study-layout.js';
import {assertOriginalVideo} from './fixtures/selected-media.mjs';

const chapters=['projects','approvals','artifacts','workflows','library','agents','activity','settings'];
test('every secondary chapter uses one editorial masthead and its original media',()=>{
 for(const [index,id] of chapters.entries()){
  const html=demoHeading(id,index+1);
  assert.match(html,/<header class="demo-heading editorial-heading"/);
  assert.match(html,new RegExp(`id="stream-title-${id}" tabindex="-1"`));
  assert.match(html,new RegExp(`<figure class="editorial-film" data-stream-scene="${id}">`));
  assert.equal((html.match(/class="editorial-film"/g)||[]).length,1);
  assert.ok(html.indexOf('class="demo-title"')<html.indexOf('class="editorial-film"'));
  assert.doesNotMatch(html,/study-gallery|study-media|workflow-gallery|workflow-scene|project-aperture|unsplash|onclick=/);
  if(id==='projects'){
   assert.match(html,/projects-source-hq-20261028\.jpg/);assert.doesNotMatch(html,/<video/);
   assert.match(html,/width="3456" height="1948"/);
  }else if(id==='agents'){
   assert.match(html,/agents-source-original-still-20261029\.png/);assert.doesNotMatch(html,/<video/);
   assert.match(html,/width="3456" height="1948"/);
  }else{
   assertOriginalVideo(html,id);assert.equal((html.match(/<video\b/g)||[]).length,1);
  }
 }
 assert.equal(demoHeading('overview',0),'');
});
test('all study entry points use the same editorial composition without query variants',()=>{
 const copy=[['ONE LINE','SECOND LINE'],'标题','CHAPTER','说明'];
 assert.equal(studyHeading,editorialHeading);
 for(const id of chapters){assert.equal(studyVariantFor(id),'editorial');assert.equal(studyHeading(id,2,copy),editorialHeading(id,2,copy));}
 const source=readFileSync(new URL('../../public/js/study-layout.js',import.meta.url),'utf8');
 assert.doesNotMatch(source,/URLSearchParams|selectedShots|selectedVariants|study-media/);
});
test('heading motion does not mount an aperture, workflow collage, pin or video timeline',()=>{
 const source=readFileSync(new URL('../../public/js/demo-story.js',import.meta.url),'utf8');
 assert.doesNotMatch(source,/mountProjectAperture|animateProjectOculus|mountWorkflowGallery|ScrollTrigger|currentTime|playbackRate/);
 const root=new Proxy({}, {get(){throw new Error('retired scene motion accessed the DOM');}});
 const cleanup=mountDemoMotion(root);assert.equal(typeof cleanup,'function');assert.doesNotThrow(cleanup);
});
