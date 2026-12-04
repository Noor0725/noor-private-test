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

test('the finale covers the library only when they are adjacent',()=>{
 const events=()=>new EventTarget();
 const view=events();
 Object.assign(view,{innerHeight:900,scrollY:1500,cancelAnimationFrame(){},
  matchMedia:()=>Object.assign(events(),{matches:false}),MutationObserver:class{observe(){}disconnect(){}}});
 function chapter(id,offsetTop,height){
  return {id,offsetTop,offsetHeight:height,dataset:{},matches:s=>s==='#chapter-'+id,
   getBoundingClientRect(){return {top:this.offsetTop-view.scrollY,bottom:this.offsetTop+height-view.scrollY};},
   style:{setProperty(){},removeProperty(){}}};
 }
 const activity=chapter('activity',0,900),agents=chapter('agents',900,900),library=chapter('library',1800,900);
 const settings=chapter('settings',2700,0);
 const root=Object.assign(events(),{offsetHeight:2700,offsetTop:0,
  querySelector:s=>[activity,agents,library,settings].find(el=>'#chapter-'+el.id===s),
  ownerDocument:{defaultView:view,documentElement:{dataset:{}}}});
 const clock={subscribe:()=>()=>{},request(){}};
 agents.previousElementSibling=activity;
 mountReferenceChapterCover(root,clock)();
 assert.equal(library.dataset.chapterCoverSource,undefined);
 assert.equal(agents.dataset.chapterCoverTarget,undefined);
 library.offsetTop=0;library.nextElementSibling=agents;agents.previousElementSibling=library;
 const stop=mountReferenceChapterCover(root,clock);
 assert.equal(library.dataset.chapterCoverSource,'true');
 assert.equal(agents.dataset.chapterCoverTarget,'true');
 const geometry=createScrollGeometry([library,agents],{win:view});geometry.measure();
 assert.equal(geometry.rect(library,0).top,0);assert.equal(geometry.rect(agents,0).top,900);
 geometry.dispose();stop();
 assert.equal(library.dataset.chapterCoverSource,undefined);
 assert.equal(agents.dataset.chapterCoverTarget,undefined);
});
