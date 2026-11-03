import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {studyHeading} from '../../public/js/study-layout.js';

const css=fs.readFileSync(new URL('../../public/css/selected-gallery.css',import.meta.url),'utf8');
const declaration=selector=>{
  const marker=`#chapter-approvals ${selector}{`;
  const start=css.indexOf(marker);
  assert.notEqual(start,-1,`Missing approval gallery rule: ${selector}`);
  return css.slice(start+marker.length,css.indexOf('}',start));
};

test('approval collage reserves content height instead of a fixed viewport row',()=>{
  assert.match(declaration('.study-heading'),/(?:^|;)height:auto(?:;|$)/);
  assert.doesNotMatch(declaration('.study-heading'),/(?:^|;)height:[^;]*(?:s?vh|px)/);
  assert.match(declaration('.study-gallery'),/height:auto;padding-block:2%;box-sizing:border-box/);
  assert.match(declaration('.study-primary'),/position:relative;left:auto;top:auto/);
  assert.match(declaration('.study-primary'),/aspect-ratio:3456\/1948/);
});

test('approval collage keeps both side frames inside its vertical reserve',()=>{
  assert.match(declaration('.study-secondary'),/top:2%;width:34%;aspect-ratio:1.38/);
  assert.match(declaration('.study-tertiary'),/bottom:2%;width:34%;aspect-ratio:1.5/);
  for(const selector of ['.study-heading','.study-gallery','.study-primary','.study-secondary','.study-tertiary']){
    const rule=declaration(selector);
    assert.doesNotMatch(rule,/(?:display:none|visibility:hidden|overflow:(?:hidden|clip))/);
  }
  // Analytic CSS geometry guard, not a browser layout assertion. Check the
  // rotated side-frame bounds against the flow-sized gallery across desktop widths.
  const theta=2*Math.PI/180;
  for(const width of [480,540,864,1200,1600]){
    const galleryHeight=width*.78/(3456/1948)+width*.04;
    for(const ratio of [1.38,1.5]){
      const w=width*.34,h=w/ratio;
      const rotationOverhang=(h*Math.cos(theta)+w*Math.sin(theta)-h)/2;
      assert.ok(galleryHeight*.02>rotationOverhang,`rotation fits at ${width}px / ${ratio}`);
    }
  }
});

test('restored approval video occupies the same plate at every breakpoint',()=>{
  const markup=studyHeading('approvals',2,[['WAITING','FOR YOU'],'待我审批','WAITING FOR YOU','合成资料']);
  assert.match(markup,/<figure class="study-film study-primary"><div class="study-video"><figure class="chapter-video/);
  assert.match(declaration('.study-primary > .study-video'),/position:absolute;inset:0;width:100%;height:100%/);
  assert.match(declaration('.study-primary .chapter-video'),/position:absolute;inset:0;width:100%;height:100%;max-width:none;margin:0/);
  assert.match(declaration('.study-primary .chapter-video-stage'),/height:100%;aspect-ratio:auto!important;margin:0/);
  assert.match(declaration('.study-primary video'),/width:100%!important;height:100%!important;object-fit:cover!important/);
  const videoRule=css.indexOf('#chapter-approvals .study-primary > .study-video');
  const mobileRule=css.indexOf('@media(max-width:900px)');
  assert.ok(videoRule<mobileRule,'video sizing is shared with the mobile collage');
});
