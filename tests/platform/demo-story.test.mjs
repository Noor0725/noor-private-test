import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {demoHeading} from '../../public/js/demo-story.js';
import {CHAPTER_VIDEOS} from '../../public/js/chapter-video.js';

test('demo chapters retain the approved real media and separate live business controls',()=>{
 const ids=['projects','approvals','artifacts','workflows','library','agents','activity','settings'];
 for(const [index,id] of ids.entries()){
  const html=demoHeading(id,index+1);
  assert.match(html,new RegExp(`id="stream-title-${id}"`));
  assert.doesNotMatch(html,/unsplash|onclick=|showToast|handoffToPlatform|<button|autoplay.*loop/i);
  if(id==='agents'){
   assert.match(html,/agents-source-original-still-20261029\.png/);
   assert.doesNotMatch(html,/<video/);
  }else if(id==='workflows'){
   for(const n of ['01','02','03']){
    const name=`workflow-scene-${n}.jpeg`;
    assert.ok(html.includes(`src="/assets/motion/${name}"`));
    assert.ok(fs.existsSync(new URL(`../../public/assets/motion/${name}`,import.meta.url)));
   }
   assert.equal((html.match(/<div class="workflow-scene /g)||[]).length,4);
   assert.equal((html.match(/class="workflow-reveal-grid"/g)||[]).length,4);
   assert.equal((html.match(/<video /g)||[]).length,1);
   assert.doesNotMatch(html,/SCENE|24FPS/);
   assert.match(html,/data-depth="0.18"/);
   assert.match(html,/data-depth="0.05"/);
   assert.match(html,/data-video-id="workflows"/);
   assert.match(html,/data-src="\/assets\/motion\/workflows-source-hq-20261028\.mp4"/);
   assert.doesNotMatch(html,/class="demo-media"/);
  }else{
   const base=CHAPTER_VIDEOS[id].file;
   assert.ok(html.includes(`poster="/assets/motion/${base}.jpg"`));
   assert.ok(html.includes(`data-src="/assets/motion/${base}.mp4"`));
   assert.ok(fs.existsSync(new URL(`../../public/assets/motion/${base}.mp4`,import.meta.url)));
  }
 }
 assert.equal(demoHeading('overview',0),'');
});
