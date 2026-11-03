import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import postcss from 'postcss';
import {renderLibraryInspector} from '../../public/js/library-inspector-view.js';
import {renderNightWorkspacePage} from '../../public/js/night-workspace.js';
import {DRAWER_TIMING,LANDO_EXPO} from '../../public/js/interaction-motion.js';

const e=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const url=(path,params={})=>'#/'+path+'?'+new URLSearchParams(params);
const ui={e,url,a:(path,label,params={},cls='')=>`<button type="button" class="${cls}" data-noor-route="${e(url(path,params))}">${e(label)}</button>`,select:()=>'',search:()=>''};
function fixture(count){return {isDemo:true,projects:[],workspace:{references:[],materials:Array.from({length:count},(_,i)=>({id:'m'+i,name:'Synthetic material '+i,type:'text',source:'Synthetic source',currentVersionId:'v1',versions:[{id:'v1',label:'v1.0',summary:'Synthetic input'}]}))}};}

test('single-page library renders no previous/next or 1/1 pager in either real list renderer',()=>{
 for(const count of [0,1,6,50]){
  const d=fixture(count),q=new URLSearchParams('view=files&type=text');
  for(const html of [renderLibraryInspector(d,q),renderNightWorkspacePage(d,['library'],q,ui)]){
   assert.doesNotMatch(html,/aria-label="资料分页"|上一页|下一页|第 1 \/ 1 页/);
   assert.equal((html.match(/class="night-file-row"/g)||[]).length,count);
  }
  assert.match(renderLibraryInspector(d,q),new RegExp(`已显示全部 ${count} 份资料`));
 }
});

test('multi-page library retains real previous/next navigation and filter state',()=>{
 const d=fixture(51),q=new URLSearchParams('view=files&type=text&q=Synthetic&page=2');
 for(const html of [renderLibraryInspector(d,q),renderNightWorkspacePage(d,['library'],q,ui)]){
  assert.match(html,/aria-label="资料分页"/);assert.match(html,/第 2 \/ 2 页/);
  assert.match(html,/page=1/);assert.match(html,/type=text/);assert.match(html,/q=Synthetic/);
  assert.equal((html.match(/class="night-file-row"/g)||[]).length,1);
 }
});

const cssText=fs.readFileSync(new URL('../../public/css/flow-ui.css',import.meta.url),'utf8');
const css=postcss.parse(cssText);
const declarations=rule=>Object.fromEntries(rule.nodes.filter(n=>n.type==='decl').map(n=>[n.prop,n.value]));
test('floating native dialog stays 16px offshore with no CSS display rule that could expose a closed dialog',()=>{
 const shells=[];css.walkRules(rule=>{if(rule.selector==='#detail-dialog:is(.noor-inspector,.noor-snap-dialog)')shells.push(declarations(rule));});
 assert.ok(shells.length);for(const d of shells){assert.equal(d.inset,'16px 16px 16px auto');assert.equal(d['border-radius'],'28px');assert.equal(d.display,undefined);}
 assert.equal(shells[0].height,'calc(100dvh - 32px)');
 assert.equal(shells[0]['max-width'],'calc(100vw - 32px)');
 assert.match(shells[0]['box-shadow'],/inset 0 1px 0/);
});

test('Flow CSS contains only component styling, no font, media-source or automatic-opening behavior',()=>{
 assert.doesNotMatch(cssText,/@font-face|https?:|DOMContentLoaded|showModal\(|\.workflow-gallery|\.workflow-scene/);
 css.walkDecls(d=>{assert.notEqual(d.prop,'font-family');if(d.prop==='animation-timing-function'||d.prop==='transition')assert.doesNotMatch(d.value,/1\.56/);});
 const search=[];css.walkRules(rule=>{if(rule.selector==='#detail-dialog.noor-inspector .library-inspector-search')search.push(declarations(rule));});
 assert.equal(search[0]['border-radius'],'16px');assert.equal(search[0].background,'rgba(255,255,255,.05)');
});

test('existing clip/reveal choreography retains zero overshoot and settles in 520ms',()=>{
 assert.equal(LANDO_EXPO,'cubic-bezier(0.16, 1, 0.3, 1)');
 const {plateDelay,plateDuration,contentDelay,stagger,contentDuration,lineDuration}=DRAWER_TIMING;
 assert.equal(Math.max(plateDelay+plateDuration,contentDelay+4*stagger+contentDuration,160+lineDuration),520);
});
