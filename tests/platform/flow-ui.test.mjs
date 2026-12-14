import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import postcss from 'postcss';
import {libraryPage} from '../../public/js/library-index.js';
import {libraryLoopItems,libraryLoopEligible} from '../../public/js/library-loop-view.js';
import {renderNightWorkspacePage} from '../../public/js/night-workspace.js';
import {DRAWER_TIMING,LANDO_EXPO} from '../../public/js/interaction-motion.js';

const e=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const url=(path,params={})=>'#/'+path+'?'+new URLSearchParams(params);
const ui={e,url,a:(path,label,params={},cls='')=>`<button type="button" class="${cls}" data-noor-route="${e(url(path,params))}">${e(label)}</button>`,select:()=>'',search:()=>''};
function fixture(count){return {isDemo:true,projects:[],workspace:{references:[],materials:Array.from({length:count},(_,i)=>({id:'m'+i,name:'Synthetic material '+i,type:'text',source:'Synthetic source',currentVersionId:'v1',versions:[{id:'v1',label:'v1.0',summary:'Synthetic input'}]}))}};}

for(const count of [0,1,6,50,51,105])test('library browsing across static and continuous results: '+count,()=>{
 const data=fixture(count),before=structuredClone(data),q=new URLSearchParams('view=files&type=text&q=Synthetic&page=2');
 const page=libraryPage(data,q);
 const loop=libraryLoopItems(data,q,page);
 assert.equal(loop.length,count);
 assert.deepEqual(loop.map(row=>row.text),data.workspace.materials.map(m=>m.name));
 assert.equal(libraryLoopEligible(data,q,page),count>0);
 const html=renderNightWorkspacePage(data,['library'],q,ui);
 assert.equal(html.includes('role="listbox"'),count>0);
 assert.doesNotMatch(html,/aria-label="资料分页"|上一页|下一页/);
 assert.equal(page.page,count>50?2:1);
 assert.deepEqual(page.items,data.workspace.materials.slice(count>50?50:0,count>50?100:50));
 for(const [i,item] of loop.entries()){
  const params=new URLSearchParams(item.link.split('?')[1]);
  assert.deepEqual(Object.fromEntries(params),{view:'files',type:'text',q:'Synthetic',selected:'m'+i});
  assert.equal(libraryPage(data,params).matched,data.workspace.materials[i]);
 }
 assert.deepEqual(data,before);
});

const cssText=fs.readFileSync(new URL('../../public/css/flow-ui.css',import.meta.url),'utf8');
const css=postcss.parse(cssText);
const declarations=rule=>Object.fromEntries(rule.nodes.filter(n=>n.type==='decl').map(n=>[n.prop,n.value]));
test('floating native dialog stays 16px offshore with no CSS display rule that could expose a closed dialog',()=>{
 const shells=[];css.walkRules(rule=>{if(rule.selector==='#detail-dialog:is(.noor-inspector,.noor-snap-dialog)')shells.push(declarations(rule));});
 assert.ok(shells.length);for(const d of shells){assert.equal(d['border-radius'],'14px');assert.equal(d.display,undefined);}
 assert.equal(shells[0].inset,'16px 16px 16px auto');
 assert.equal(shells[0].height,'calc(100dvh - 32px)');
 assert.equal(shells[0]['max-width'],'calc(100vw - 32px)');
 assert.equal(shells[0]['box-shadow'],'none');
 assert.equal(shells[0]['backdrop-filter'],'none');
 assert.equal(shells[0].background,'var(--flow-surface,#16181d)');
});

test('Flow CSS contains only component styling, no font, media-source or automatic-opening behavior',()=>{
 assert.doesNotMatch(cssText,/@font-face|https?:|DOMContentLoaded|showModal\(|\.workflow-gallery|\.workflow-scene/);
 css.walkDecls(d=>{assert.notEqual(d.prop,'font-family');if(d.prop==='animation-timing-function'||d.prop==='transition')assert.doesNotMatch(d.value,/1\.56/);});
 assert.doesNotMatch(cssText,/library-inspector-|library-type-pill|library-project-picker/);
 const close=ruleDeclarations(css,'#detail-dialog:is(.noor-inspector,.noor-snap-dialog) .close-button');
 assert.equal(close['font-size'],'26px');
});

test('existing clip/reveal choreography retains zero overshoot and settles in 520ms',()=>{
 assert.equal(LANDO_EXPO,'cubic-bezier(0.16, 1, 0.3, 1)');
 const {plateDelay,plateDuration,contentDelay,stagger,contentDuration,lineDuration}=DRAWER_TIMING;
 assert.equal(Math.max(plateDelay+plateDuration,contentDelay+4*stagger+contentDuration,160+lineDuration),520);
});


const surfacesText=fs.readFileSync(new URL('../../public/css/flow-surfaces.css',import.meta.url),'utf8');
const surfaces=postcss.parse(surfacesText);
function ruleDeclarations(sheet,selector){
 const matches=[];sheet.walkRules(rule=>{if(rule.selector===selector)matches.push(declarations(rule));});
 assert.ok(matches.length,`Missing rule ${selector}`);return matches[0];
}

test('functional chapter surfaces derive their palette from selected study before base chapter tokens',()=>{
 const d=ruleDeclarations(css,':root[data-display-mode=dynamic] #route-view .dynamic-chapter');
 assert.equal(d['--flow-ink'],'var(--study-ink,var(--text))');
 assert.match(d['--flow-surface'],/var\(--study-ground,var\(--night-bg,var\(--page-bg\)\)\)/);
 assert.match(d['--flow-pill'],/var\(--study-ground,var\(--night-bg,var\(--page-bg\)\)\)/);
 assert.equal(d.background,undefined,'Component tokens must not recolour chapter backgrounds');
 const themes={approvals:'#101e24',artifacts:'#211c27',workflows:'#2e1b15',library:'#162730',agents:'#251114',activity:'#19303d',settings:'#26362e'};
 for(const [theme,color] of Object.entries(themes))assert.equal(ruleDeclarations(css,`#detail-dialog[data-theme=${theme}]`)['--flow-surface'],color);
});

test('overview summary alone receives parchment, charcoal ink and restrained white cards',()=>{
 const prefix=':root[data-display-mode=dynamic] #route-view .night-overview-content';
 const summary=ruleDeclarations(surfaces,prefix);
 assert.equal(summary.background,'#f6f3ec');assert.equal(summary.color,'#1c1b1f');
 const cards=ruleDeclarations(surfaces,prefix+' :is(.panel,.approval-card,.stream-agent-list>*,.artifact-list>li,.timeline>li)');
 assert.equal(cards.background,'#fff');assert.equal(cards.border,'1px solid rgba(28,27,31,.08)');
 assert.equal(cards['border-radius'],'12px');assert.equal(cards['box-shadow'],'none');
 const button=ruleDeclarations(surfaces,prefix+' .primary-button');
 assert.equal(button.background,'#26252b');assert.equal(button.color,'#fff');assert.equal(button['border-radius'],'12px');
 const title=ruleDeclarations(surfaces,prefix+' .narrative-statement-type');
 assert.equal(title['font-family'],'var(--font-ui)');assert.doesNotMatch(title['font-family'],/Cosmic/i);
 assert.match(ruleDeclarations(surfaces,prefix+' .narrative-statement-type em').font,/italic 400/);
});

test('tactile pills have a real padded outer shell and nested cream hairline',()=>{
 const outer=ruleDeclarations(surfaces,':root[data-display-mode=dynamic] #route-view .flow-tactile-pill,\n#detail-dialog .flow-tactile-pill');
 assert.equal(outer.padding,'3px');assert.equal(outer['border-radius'],'9999px');
 assert.equal(outer.background,'var(--flow-pill,#26252b)');assert.equal(outer['box-shadow'],'none');
 const inner=ruleDeclarations(surfaces,':root[data-display-mode=dynamic] #route-view .flow-tactile-pill>.flow-pill-inner,\n#detail-dialog .flow-tactile-pill>.flow-pill-inner');
 assert.equal(inner.border,'1px solid rgba(244,241,234,.55)');assert.equal(inner['border-radius'],'9999px');
 const pending=ruleDeclarations(surfaces,'.flow-tactile-pill[data-flow-reveal=pending]');
 assert.equal(pending.translate,'24px 0');
 const visible=ruleDeclarations(surfaces,'.flow-tactile-pill[data-flow-reveal=visible]');
 assert.equal(visible.translate,'0 0');assert.equal(visible['transition-delay'],'var(--flow-reveal-delay,0ms)');
 const reduced=[];surfaces.walkAtRules('media',rule=>{if(rule.params==='(prefers-reduced-motion:reduce)')rule.walkRules(child=>reduced.push(declarations(child)));});
 assert.ok(reduced.some(d=>d.opacity==='1'&&d.translate==='none'&&d.transition==='none'));
});

test('pill enhancement preserves controls, observes rerenders, and returns observer cleanup',async()=>{
 const source=fs.readFileSync(new URL('../../public/js/flow-surfaces.js',import.meta.url),'utf8');
 const {mountFlowSurfaces}=await import('../../public/js/flow-surfaces.js');
 assert.equal(typeof mountFlowSurfaces({defaultView:null}),'function');
 assert.match(source,/new win\.IntersectionObserver/);assert.match(source,/index\+\+\*50/);
 assert.match(source,/while\(pill\.firstChild\)inner\.append\(pill\.firstChild\)/);
 assert.match(source,/new win\.MutationObserver/);assert.match(source,/mutations\?\.disconnect\(\);observer\?\.disconnect\(\)/);
 const {motionQuiet}=await import('../../public/js/interaction-motion.js');
 assert.match(source,/motionQuiet\(doc\)/);
 for(const system of [true,false])for(const setting of ['true','false']){
  const doc={defaultView:{matchMedia:q=>({matches:system&&q==='(prefers-reduced-motion: reduce)'})},documentElement:{dataset:{reducedMotion:setting}}};
  assert.equal(motionQuiet(doc),system||setting==='true');
 }
 assert.doesNotMatch(source,/innerHTML|showModal|fetch\(/);
});
