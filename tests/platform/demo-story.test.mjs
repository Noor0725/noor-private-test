import test from 'node:test';
import assert from 'node:assert/strict';
import {demoHeading} from '../../public/js/demo-story.js';
import {assertSelectedGallery,assertOriginalVideo,assertOriginalWorkflowGallery,selectedMedia} from './fixtures/selected-media.mjs';

test('selected chapters use one original lead film and six supporting source frames; other media remain unchanged',()=>{
 const ids=['projects','approvals','artifacts','workflows','library','agents','activity','settings'];
 for(const [index,id] of ids.entries()){
  const html=demoHeading(id,index+1);
  assert.match(html,new RegExp(`id="stream-title-${id}"`));
  assert.doesNotMatch(html,/unsplash|onclick=|showToast|handoffToPlatform|<button/i);
  if(id==='agents'){
   assert.match(html,/agents-source-original-still-20261029\.png/);
   assert.doesNotMatch(html,/<video/);
  }else if(id==='workflows'){
   assertOriginalWorkflowGallery(html);
   assert.equal((html.match(/<video /g)||[]).length,1);
   assert.doesNotMatch(html,/SCENE|24FPS/);
   assert.match(html,/data-depth="0.18"/);
   assert.match(html,/data-depth="0.05"/);
   assert.doesNotMatch(html,/class="demo-media"/);
  }else if(Object.hasOwn(selectedMedia,id)){
   assertSelectedGallery(html,id);
  }else{
   assertOriginalVideo(html,id);
  }
 }
 assert.equal(demoHeading('overview',0),'');
});


test('selected compositions use one project film and lead films plus two source frames in chapters 03/04/08',()=>{
 assert.deepEqual(Object.fromEntries(Object.entries(selectedMedia).map(([id,frames])=>[id,frames.length])),{
  projects:0,approvals:2,artifacts:2,activity:2
 });
 for(const id of Object.keys(selectedMedia))assertSelectedGallery(demoHeading(id,1),id);
});
