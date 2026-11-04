import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import postcss from 'postcss';
import {demoHeading} from '../../public/js/demo-story.js';
import {assertOriginalVideo} from './fixtures/selected-media.mjs';
const css=fs.readFileSync(new URL('../../public/css/xdr-light.css',import.meta.url),'utf8');
const root=postcss.parse(css);
const rule=selector=>{const found=root.nodes.find(n=>n.type==='rule'&&n.selector===selector);assert.ok(found,selector);return Object.fromEntries(found.nodes.filter(n=>n.type==='decl').map(d=>[d.prop,d.value]));};
const scope=':root[data-display-mode=dynamic] #route-view ';

test('desktop media remains a full rectangle with uncropped native proportions',()=>{
 const plate=rule(scope+'.editorial-film');
 assert.equal(plate.position,'relative');assert.equal(plate.width,'100%');assert.equal(plate['border-radius'],'0');assert.equal(plate['clip-path'],'none');
 const media=rule(scope+'.editorial-film :is(.chapter-video-stage,video)');
 assert.equal(media.position,'relative');assert.equal(media.height,'auto');assert.equal(media['object-fit'],'contain');
 assert.equal(media['clip-path'],'none');assert.equal(media.transform,'none');assert.equal(media['border-radius'],'0');
 assert.equal(rule(scope+'.editorial-film>img')['object-fit'],'contain');
});
test('chapter heading and opening participate in document flow without pinned stages',()=>{
 const heading=rule(scope+'.editorial-heading');assert.equal(heading.height,'auto');assert.equal(heading.position,'relative');
 const opening=rule(scope+'.editorial-opening .narrative-opening-sticky');
 assert.equal(opening.position,'relative');assert.equal(opening.height,'auto');assert.equal(opening['min-height'],'0');
 assert.equal(rule(scope+'.editorial-heading .demo-title').position,'static');
 root.walkRules(r=>{if(/editorial-heading|editorial-opening|editorial-film/.test(r.selector))for(const d of r.nodes.filter(n=>n.type==='decl'&&n.prop==='position'))assert.notEqual(d.value,'sticky',r.selector);});
 assert.doesNotMatch(css,/clip-path:ellipse|clip-path:circle|mask-image:linear-gradient/);
 assert.equal(rule(':root[data-display-mode=dynamic] #detail-page .library-search-bar').position,'sticky');
});
test('desktop secondary introductions reserve separate grid cells for media and copy',()=>{
 const desktop=root.nodes.find(n=>n.type==='atrule'&&n.name==='media'&&n.params==='(min-width:900px)');assert.ok(desktop);
 const values=part=>{let found;desktop.walkRules(r=>{if(r.selector.endsWith(part))found=Object.fromEntries(r.nodes.map(d=>[d.prop,d.value]));});assert.ok(found,part);return found;};
 assert.equal(values('.editorial-heading h2')['grid-column'],'1');
 assert.equal(values('.editorial-heading .demo-description')['grid-column'],'1');
 assert.equal(values('.editorial-film')['grid-column'],'2');
 assert.match(values('.editorial-heading')['grid-template-columns'],/minmax\(0,1fr\).*minmax\(0,1\.65fr\)/);
});
test('projects, activity and workflow retain one native film without extra collage images',()=>{
 for(const id of ['projects','activity','workflows']){
  const html=demoHeading(id,1);assertOriginalVideo(html,id);
  assert.equal((html.match(/<video\b/g)||[]).length,1);
  assert.doesNotMatch(html,/study-media|workflow-scene|workflow-gallery|aperture/);
  assert.doesNotMatch(html.match(/<video\b[^>]*>/)[0],/\s(?:autoplay|loop|src)=?/);
 }
});
