import test from 'node:test';
import assert from 'node:assert/strict';
import {mountReferenceChapterCover} from '../../public/js/reference-chapter-cover.js';
import {createScrollGeometry} from '../../public/js/scroll-geometry.js';
test('scroll frames reuse layout geometry and ignore transformed ancestor bounds',()=>{
 let reads=0,resize,observer,requests=0;const root={offsetTop:20,offsetParent:null};
 const node={get offsetTop(){reads++;return 480;},get offsetHeight(){reads++;return 900;},offsetParent:root,getBoundingClientRect(){throw Error('transformed bounds must not be measured');}};
 const win={scrollY:0,addEventListener:(name,fn)=>{resize=fn;},removeEventListener(){resize=null;}};
 class Observer{constructor(fn){this.fn=fn;observer=this;}observe(){}disconnect(){this.disconnected=true;}}
 const geometry=createScrollGeometry([node],{win,Observer,request:()=>requests++});geometry.measure();const measured=reads;
 for(let y=0;y<1000;y+=5){geometry.measure(y);assert.equal(geometry.rect(node,y).top,500-y);}
 assert.equal(reads,measured);resize();geometry.measure(400);assert.ok(reads>measured);assert.equal(requests,1);
 geometry.dispose();assert.equal(observer.disconnected,true);assert.equal(resize,null);assert.equal(geometry.rect(node,0),null);
});

test('after chapter reordering only the next scene covers the agents, never an earlier scene or settings',()=>{
 const events=()=>new EventTarget();
 const view=events();
 Object.assign(view,{innerHeight:900,scrollY:1500,cancelAnimationFrame(){},
  matchMedia:()=>Object.assign(events(),{matches:false}),MutationObserver:class{observe(){}disconnect(){}}});
 function chapter(id,offsetTop,height,isScene=true){
  return {id,offsetTop,offsetHeight:height,dataset:{},matches:s=>s==='.dynamic-chapter[data-chapter]'&&isScene,
   getBoundingClientRect:()=>({top:offsetTop-view.scrollY,bottom:offsetTop+height-view.scrollY}),
   style:{setProperty(){},removeProperty(){}}};
 }
 const activity=chapter('activity',0,900),agents=chapter('agents',900,900),library=chapter('library',1800,900);
 const settings=chapter('settings',2700,0,false);
 const root=Object.assign(events(),{offsetHeight:2700,offsetTop:0,
  querySelector:s=>[activity,agents,library,settings].find(el=>'#chapter-'+el.id===s),
  ownerDocument:{defaultView:view,documentElement:{dataset:{}}}});
 const clock={subscribe:()=>()=>{},request(){}};
 agents.nextElementSibling=library;
 const stop=mountReferenceChapterCover(root,clock);
 assert.equal(library.dataset.chapterCoverTarget,'true');
 assert.equal(agents.dataset.chapterCover,'true');
 assert.equal(agents.dataset.chapterCoverGap,'0');
 assert.equal(activity.dataset.chapterCoverTarget,undefined);
 stop();
 assert.equal(library.dataset.chapterCoverTarget,undefined);
 agents.nextElementSibling=settings;
 mountReferenceChapterCover(root,clock)();
 assert.equal(agents.dataset.chapterCoverSource,undefined);
 assert.equal(settings.dataset.chapterCoverTarget,undefined);
});
