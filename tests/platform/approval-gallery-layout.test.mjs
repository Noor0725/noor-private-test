import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import postcss from 'postcss';
import {demoHeading} from '../../public/js/demo-story.js';
import {assertOriginalVideo} from './fixtures/selected-media.mjs';
const css=fs.readFileSync(new URL('../../public/css/xdr-light.css',import.meta.url),'utf8');
const root=postcss.parse(css),scope=':root[data-display-mode=dynamic] #route-view ';
function base(s){const r=root.nodes.find(n=>n.type==='rule'&&n.selector===scope+s);assert.ok(r,s);return Object.fromEntries(r.nodes.filter(n=>n.type==='decl').map(d=>[d.prop,d.value]));}

test('approval introduction contains one original film and an accessible visible chapter title',()=>{
 const html=demoHeading('approvals',2);assertOriginalVideo(html,'approvals');
 assert.equal((html.match(/<video\b/g)||[]).length,1);assert.equal((html.match(/class="editorial-film"/g)||[]).length,1);
 assert.match(html,/<h2 id="stream-title-approvals" tabindex="-1">待我审批<\/h2>/);
 assert.doesNotMatch(html,/study-primary|study-secondary|study-tertiary|study-gallery|assets\/study-media/);
 assert.equal(base('.editorial-heading h2').position,'static');assert.equal(base('.editorial-heading h2')['clip-path'],'none');
});
test('approval header and media reserve their natural height above the business list',()=>{
 assert.equal(base('.editorial-heading').height,'auto');assert.equal(base('.editorial-heading')['min-height'],'0');
 assert.equal(base('.editorial-film').position,'relative');assert.equal(base('.editorial-film>.chapter-video').position,'relative');
 const media=base('.editorial-film :is(.chapter-video-stage,video)');assert.equal(media.height,'auto');assert.equal(media.position,'relative');
 assert.equal(media['object-fit'],'contain');assert.equal(media.transform,'none');
 assert.equal(base('.dynamic-chapter>.stream-chapter-body').position,'relative');
});
test('approval media uses the same rectangular containment at desktop and mobile widths',()=>{
 assert.equal(base('.editorial-film')['border-radius'],'0');
 assert.equal(base('.editorial-film :is(.chapter-video-stage,video)')['clip-path'],'none');
 for(const rule of root.nodes.filter(n=>n.type==='atrule'&&n.name==='media'))rule.walkRules(r=>{
  if(!r.selector.includes('.editorial-film'))return;
  r.walkDecls(d=>{if(d.prop==='object-fit')assert.equal(d.value,'contain');if(d.prop==='clip-path')assert.equal(d.value,'none');if(d.prop==='position')assert.notEqual(d.value,'absolute');});
 });
 const mobile=root.nodes.find(n=>n.type==='atrule'&&n.params==='(max-width:767px)');assert.ok(mobile);
 assert.match(mobile.toString(),/editorial-heading \.demo-title[^}]*grid-template-columns:1fr/);
});
