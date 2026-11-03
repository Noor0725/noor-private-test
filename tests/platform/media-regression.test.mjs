import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {demoHeading} from '../../public/js/demo-story.js';

const restored = {
 projects: {file:'projects-source-hq-20261028',frames:[]},
 approvals: {file:'approvals-reflection-hq-20261028',frames:['approvals-hand.jpg','approvals-device.jpg']},
 artifacts: {file:'afterland-a-source-hq-20261028',frames:['artifacts-neon.jpg','artifacts-portrait.jpg']},
 activity: {file:'activity-source-hq-web-20261028',frames:['activity-2.jpg','activity-1.jpg']}
};
for (const [id,{file,frames}] of Object.entries(restored)) test(`${id} has one original lead film and only its existing auxiliary source frames`,()=>{
 const html=demoHeading(id,1);
 assert.equal((html.match(/<video\b/g)||[]).length,1);
 assert.match(html,new RegExp(`data-video-id="${id}"`));
 assert.ok(html.includes(`data-src="/assets/motion/${file}.mp4"`));
 assert.deepEqual([...html.matchAll(/src="\/assets\/study-media\/([^"]+)"/g)].map(m=>m[1]),frames);
 assert.match(html,new RegExp(`data-media-count="${frames.length+1}"`));
 assert.doesNotMatch(html.match(/<video\b[^>]*>/)[0],/\s(?:loop|autoplay|src=)(?:\s|>|[^\s])/);
 if(id==='projects')assert.match(html,/study-primary demo-media"><div class="demo-parallax-media"/);
});
test('unrelated agent portrait and original workflow gallery retain their approved media',()=>{
 const agents=demoHeading('agents',6),workflows=demoHeading('workflows',4);
 assert.match(agents,/agents-source-original-still-20261029\.png/);
 assert.doesNotMatch(agents,/<video\b/);
 assert.equal((workflows.match(/<video\b/g)||[]).length,1);
 for(const n of ['01','02','03'])assert.ok(workflows.includes(`workflow-scene-${n}.jpeg`));
});
test('04 and 08 nested films fill existing collage plates without intrinsic-size overflow',()=>{
 const css=readFileSync(new URL('../../public/css/study-selected.css',import.meta.url),'utf8');
 const media=css.slice(css.indexOf('/* Keep the restored 04 / 08 films'));
 assert.match(media,/:is\(#chapter-artifacts,#chapter-activity\).*\.study-primary > \.study-video \{position:absolute;inset:0\}/);
 assert.match(media,/aspect-ratio:auto!important/);
 assert.match(media,/object-fit:cover!important/);
 assert.match(media,/inset:0!important/);
 assert.match(media,/transform:none!important/);
});
