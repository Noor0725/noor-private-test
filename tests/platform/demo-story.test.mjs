import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {demoHeading,workflowIntroMarkup} from '../../public/js/demo-story.js';
import {studyVariantFor} from '../../public/js/study-layout.js';
import {assertSelectedGallery,assertOriginalVideo} from './fixtures/selected-media.mjs';
import {PAGE_THEMES} from '../../public/js/page-theme-config.js';

for (const [i,id] of Object.keys(PAGE_THEMES).entries())test(id+' has one accessible title and its own media composition',()=>{
 const html=(id==='workflows'?workflowIntroMarkup():'')+demoHeading(id,i);
 if(id==='overview'){assert.equal(html,'');return;}
 assert.equal(html.split('id="stream-title-'+id+'"').length,2);
 assert.match(html,/tabindex="-1"/);
 assert.doesNotMatch(html,/unsplash|onclick=|workflow-gallery|project-aperture/);
 switch(id){
 case 'projects':
  assert.match(html,/role="heading" aria-level="2"/);
  assert.doesNotMatch(html,/<video|<img/);break;
 case 'workflows':assert.match(html,/workflow-intro-desert/);assert.match(html,/data-workflow-position/);break;
 case 'activity':assert.match(html,/reference-activity-opening/);assert.doesNotMatch(html,/<video|<img/);break;
 case 'artifacts':assertSelectedGallery(html,id);break;
 case 'agents':assert.match(html,/agents-source-original-still-20261029\.png/);break;
 default:assertOriginalVideo(html,id);
 }
});
test('selected styles match the live chapters, including the independent settings overlay',()=>{
 assert.deepEqual(Object.keys(PAGE_THEMES).map(studyVariantFor),['','a','','b','c','','','']);
 assert.equal(demoHeading('approvals',3),'');
});
test('heading motion does not mount an aperture, workflow collage, pin or video timeline',()=>{
 const source=readFileSync(new URL('../../public/js/demo-story.js',import.meta.url),'utf8');
 assert.doesNotMatch(source,/mountProjectAperture|animateProjectOculus|mountWorkflowGallery|ScrollTrigger|currentTime|playbackRate/);
 assert.doesNotMatch(readFileSync(new URL('../../scripts/bundle-chapters.mjs',import.meta.url),'utf8'),/demo-motion\.js/);
});
