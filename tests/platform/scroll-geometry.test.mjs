import test from 'node:test';
import assert from 'node:assert/strict';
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
