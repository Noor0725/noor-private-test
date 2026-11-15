import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {SLIDER} from '../../public/js/workflow-case-engine.js';
const read=path=>fs.readFileSync(new URL('../../'+path,import.meta.url),'utf8');
const originals={
 'engine.ts':'05ab33971b9342507281a15a85d0cb60de8534148709788b3f53589282cd24b9',
 'shaders.ts':'42d6d95ec755bc25d4a6ce325d7bc7aece23a51bfe9d0a3bba17eba4aabc792f',
 'data.ts':'ee723bdda9f34192024937cee8a77fbb6a7ac5a6d74c22c88e12bb628dfe8fe5',
 'cases.scss':'e4d9d9777d0e97538b666dfd3755d0651a93b4bd3c5f00814e67f54cef3d3d12',
 'bgLooks.ts':'1f1cfdd0a88ac4809c8b127fde109585278514b3613a9cd3adc958ec0ead6cef',
};
test('supplied Case Transitions sources retain their archive SHA-256 digests',()=>{
 for(const [name,digest] of Object.entries(originals))assert.equal(createHash('sha256').update(read('vendor/case-transitions/'+name)).digest('hex'),digest,name);
});
test('workflow shader variant reaches production and preserves original entry timing',()=>{
 const original=read('src/workflow/shaders.ts'),bundle=read('public/js/workflow-case-engine.js');
 for(const name of ['vertexShader','fragmentShader','galleryVertexShader','galleryFragmentShader']){
  const pattern=new RegExp('(?:const|var) '+name+' =\\s*(`[^`]*`)');
  assert.equal(bundle.match(pattern)?.[1],original.match(pattern)?.[1],name);
 }
 assert.equal(SLIDER.entryMs,1800);assert.equal(SLIDER.entryStartPx,129);
});
test('the shipped workflow engine excludes the unrelated reference demo project data',()=>{
 const bundle=read('public/js/workflow-case-engine.js');
 assert.doesNotMatch(bundle,/BG_LOOKS|LOOK_VIDEOS|assets\/stills\/bg-|Retro Military|Surreal Nature/);
});

test('rigid shader variant changes only hover, shimmer and the open surface handover',()=>{
 const source=read('vendor/case-transitions/shaders.ts');
 const expected=source.replace('float bulgeAmount=.2;','float bulgeAmount=0.0;').replace('color.rgb+dither*brightness','color.rgb+0.0*brightness').replace('uniform float grayscale;','uniform float grayscale;uniform float surfaceMix;').replace('gl_FragColor=texture;','gl_FragColor=mix(texture,vec4(0.043137,0.062745,0.086275,texture.a),surfaceMix);');
 assert.equal(read('src/workflow/shaders.ts').split('\n').slice(1).join('\n'),expected);
});
