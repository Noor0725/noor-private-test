import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {demoHeading} from '../../public/js/demo-story.js';
import {editorialOpening} from '../../public/js/editorial-opening.js';
import {originalVideoFiles} from './fixtures/selected-media.mjs';
const lock=JSON.parse(readFileSync(new URL('../../scripts/visual-assets-lock.json',import.meta.url),'utf8'));
const verify=path=>{const data=readFileSync(new URL('../../public'+path,import.meta.url));assert.ok(lock[path],path);assert.equal(createHash('sha256').update(data).digest('hex'),lock[path],`${path} original bytes changed`);};
for(const [id,file] of Object.entries(originalVideoFiles))test(id+' retains the approved bytes and uses only its assigned media',()=>{
 verify('/assets/motion/'+file+'.mp4');
 verify('/assets/motion/'+file+'.jpg');
 const html=id==='overview'?editorialOpening():demoHeading(id,1);
 if(['workflows','activity','projects','approvals'].includes(id)){
   assert.doesNotMatch(html,/<video\b|data-chapter-video-media|\.mp4/);
   return;
 }
 assert.equal((html.match(/<video\b/g)||[]).length,1);
 const video=html.match(/<video\b[^>]*>/)[0];
 assert.ok(video.includes('data-src="/assets/motion/'+file+'.mp4"'));
 const poster='/assets/motion/'+file+'-first-v1.webp';
 assert.ok(video.includes('poster="'+poster+'"'));verify(poster);
 assert.match(video,/preload="metadata"/);assert.match(video,/muted playsinline/);
 assert.doesNotMatch(video,/\s(?:loop|autoplay|src)(?:=|\s|>)/);
 if(id==='artifacts')assert.equal((html.match(/\/assets\/study-media\//g)||[]).length,2);
 else assert.doesNotMatch(html,/assets\/study-media|study-gallery/);
});
for(const path of ['/assets/motion/activity-gloria-selected-20261108.jpg','/assets/workflow/ref-09-desert-back.jpg'])test('selected photograph '+path,()=>verify(path));
test('agents retains the full original still instead of substituting video or generated media',()=>{
 const html=demoHeading('agents',6),path='/assets/motion/agents-source-original-still-20261029.png';
 assert.equal((html.match(/<img\b/g)||[]).length,1);assert.ok(html.includes(`src="${path}"`));
 assert.match(html,/width="3456" height="1948"/);assert.doesNotMatch(html,/<video|unsplash|data:image/);verify(path);
});
