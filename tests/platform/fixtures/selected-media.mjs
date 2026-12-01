import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';

// Fixed copies of the twelve approved source-video frames. These checks are
// independent of the release manifest, so an accidental asset replacement fails.
export const approvedSourceMedia=Object.freeze({
 projects:Object.freeze([
  ['projects-1.jpg','ee0de0830ab8bfe31a02997d7a53c3efbca24830803456f6326c8cb95281b742'],
  ['projects-2.jpg','16b4d2e467d371c020d60b055cf8dcc0476eac3c59b5cc485ae3abb4294d7c93'],
  ['projects-3.jpg','bea6595d0518f40a4b02c733c2ba465b049b4a2a9704ddcbe24bf77d5be8d588']]),
 approvals:Object.freeze([
  ['approvals-2.jpg','204584ca01338326a45e83f6e5607c103d611a41fea7e7e9019043b78c3d9ca2'],
  ['approvals-hand.jpg','34e0421c6fa7764e58d813b68e28e61ec4a776c7c3bf90f778e375963dcbd3d4'],
  ['approvals-device.jpg','21347a4c48f4e3ef8f2d90f94aad615c408039c6eb2317076ebc5cb75fb73a4d']]),
 artifacts:Object.freeze([
  ['artifacts-2.jpg','b90bd08ee7386766b7a43847da8033667d7836a833fed1d52a813dff4c910544'],
  ['artifacts-neon.jpg','c303dbbe96d34405266b809dd84ca168478ac85a1fbaf94a1649f132fe5a3867'],
  ['artifacts-portrait.jpg','34005a4f931c1b19fe2f128dfddb6aa7651dfd99d266b6919f554e7d36fbc38d']]),
 activity:Object.freeze([
  ['activity-3.jpg','8b48a8a1331bde18709d2ec29e99d9897425c10858696a3c93b93c7427358816'],
  ['activity-2.jpg','be1bb6f219e9e590ddf9d9bd75a502a7f142b7ab68caf229c3b483b2d4c8bf2f'],
  ['activity-1.jpg','6b3690ac65e91aa3d8d1a930e46f788d962bc0056f5f4f0e831240587dc3c080']])
});
// Selected compositions now lead with their original film.
// 02 is one film; 03/04/08 each retain their two supporting source frames.
// Keep the original source checksum inventory above unchanged.
export const selectedMedia=Object.freeze({
 projects:Object.freeze([]),
 approvals:Object.freeze(approvedSourceMedia.approvals.slice(1)),
 artifacts:Object.freeze(approvedSourceMedia.artifacts.slice(1)),
 activity:Object.freeze(approvedSourceMedia.activity.slice(1))
});
const workflowFrames=Object.freeze([
 ['workflow-scene-01.jpeg','8eb59c27a3ff2a31671030960594ee7c140a70388592f2acb7fb1da0ba053853'],
 ['workflow-scene-02.jpeg','1848680cfb66174abd183999b12fbbfb3614806d38ac71e1b4877ce3ab9019e2'],
 ['workflow-scene-03.jpeg','bfee5b5258a4f9b7313b6cd4e5006d7b9653ae7270f2547e563d78a218c5473b']
]);
export const originalVideoFiles=Object.freeze({
 overview:'overview-source-hq-20261028',projects:'projects-source-hq-20261028',
 approvals:'approvals-reflection-hq-20261028',artifacts:'afterland-a-source-hq-20261028',
 activity:'activity-source-hq-web-20261028',workflows:'workflows-source-hq-20261028',
 library:'library-source-hq-20261028',settings:'settings-source-hq-20261028'
});
const publicAsset=(folder,file)=>new URL(`../../../public/assets/${folder}/${file}`,import.meta.url);
const bytes=(folder,file)=>readFileSync(publicAsset(folder,file));
const sha256=value=>createHash('sha256').update(value).digest('hex');

export function assertSelectedGallery(html,id){
 const expected=selectedMedia[id];assert.ok(expected,`unknown selected chapter: ${id}`);
 const tags=[...html.matchAll(/<img\b[^>]*\bsrc="\/assets\/study-media\/([^"]+)"[^>]*>/g)];
 assert.deepEqual(tags.map(match=>match[1]),expected.map(([file])=>file),`${id} must retain its own ${expected.length} supporting frames in order`);
 assert.match(html,new RegExp(`data-media-count="${expected.length+1}"`));
 assert.equal((html.match(/data-chapter-video-media/g)||[]).length,1,`${id} must have one original lead film`);
 assertOriginalVideo(html,id);
 for(const [index,[file,hash]] of expected.entries()){
  assert.match(tags[index][0],/loading="eager"/);
  assert.match(tags[index][0],/decoding="async"/);
  const data=bytes('study-media',file);
  assert.equal(sha256(data),hash,`${file} changed from its approved source frame`);
  assert.equal(data.readUInt16BE(0),0xffd8,`${file} is not JPEG`);
 }
}

export function assertOriginalVideo(html,id){
 const file=originalVideoFiles[id];assert.ok(file,`unknown retained video: ${id}`);
 assert.match(html,new RegExp(`data-video-id="${id}"`));
 assert.ok(html.includes(`data-src="/assets/motion/${file}.mp4"`));
 assert.ok(html.includes(`poster="/assets/motion/${file}-first-v1.webp"`));
 assert.ok(bytes('motion',`${file}.mp4`).length>0);
 assert.ok(bytes('motion',`${file}.jpg`).length>0);
}

export function assertOriginalWorkflowGallery(html){
 assert.equal((html.match(/<div class="workflow-scene /g)||[]).length,4);
 assert.equal((html.match(/class="workflow-reveal-grid"/g)||[]).length,4);
 assert.match(html,/class="workflow-scene-frame workflow-original-film"/);
 for(const [file,hash] of workflowFrames){
  assert.ok(html.includes(`src="/assets/motion/${file}"`));
  const data=bytes('motion',file);assert.equal(sha256(data),hash);
  assert.equal(data.readUInt16BE(0),0xffd8);
  assert.deepEqual(jpegDimensions(data),[1536,707],`${file} pixel dimensions changed`);
 }
 assertOriginalVideo(html,'workflows');
}

function jpegDimensions(data){
 for(let offset=2;offset<data.length-9;){
  if(data[offset++]!==0xff)continue;
  const marker=data[offset++];
  if(marker===0xd8||marker===0xd9||marker===0x01)continue;
  const length=data.readUInt16BE(offset);assert.ok(length>=2);
  if([0xc0,0xc1,0xc2,0xc3].includes(marker))return [data.readUInt16BE(offset+5),data.readUInt16BE(offset+3)];
  offset+=length;
 }
 throw new Error('JPEG dimensions not found');
}
