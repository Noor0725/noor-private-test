import test from 'node:test';
import assert from 'node:assert/strict';
import {demoHeading} from '../../public/js/demo-story.js';
import {assertSelectedGallery,assertOriginalVideo,assertOriginalWorkflowGallery,selectedMedia} from './fixtures/selected-media.mjs';

test('selected chapters use their twelve approved source frames; remaining chapters retain original media',()=>{
 const ids=['projects','approvals','artifacts','workflows','library','agents','activity','settings'];
 for(const [index,id] of ids.entries()){
  const html=demoHeading(id,index+1);
  assert.match(html,new RegExp(`id="stream-title-${id}"`));
  assert.doesNotMatch(html,/unsplash|onclick=|showToast|handoffToPlatform|<button|autoplay.*loop/i);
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
