import test from 'node:test';
import assert from 'node:assert/strict';
import {mountDetailInspector} from '../../public/js/detail-inspector.js';
import {mountDetailNavigation,readRoute} from '../../public/js/detail-navigation.js';

// Run both real controllers together. The small DOM adapter models queued
// native dialog close events, recreated chapter links, and browser traversal.
function fixture(hash='#/workflows?project=p'){
 const listeners=()=>{const map=new Map();return {addEventListener(type,fn){if(!map.has(type))map.set(type,[]);map.get(type).push(fn);},removeEventListener(type,fn){map.set(type,(map.get(type)||[]).filter(x=>x!==fn));},emit(type,event={}){for(const fn of [...map.get(type)||[]]){fn(event);if(event.stopped)break;}}};};
 const frames=new Map(),queued=[];let serial=0,index=0,nav,inspector,nodes=[],lastOpener=null;
 const location={hash,pathname:'/',search:'?display=dynamic',get href(){return this.pathname+this.search+this.hash;}};
 const entries=[{hash,state:null}];
 const win={...listeners(),location,scrollY:1900,scrollX:0,innerWidth:1440,innerHeight:900,
  matchMedia:()=>({matches:true}),requestAnimationFrame(fn){frames.set(++serial,fn);return serial;},cancelAnimationFrame(id){frames.delete(id);},scrollTo({top,left=0}){win.scrollY=top;win.scrollX=left;}};
 const history={scrollRestoration:'auto',get state(){return entries[index].state;},
  replaceState(state,_,url){location.hash=url.slice(url.indexOf('#'));entries[index]={state,hash:location.hash};},
  pushState(state,_,url){location.hash=url.slice(url.indexOf('#'));entries.splice(++index);entries.push({state,hash:location.hash});},
  go(delta){assert.ok(entries[index+delta],'traversal stays within the owned history');index+=delta;location.hash=entries[index].hash;win.emit('popstate');win.emit('hashchange');},back(){this.go(-1);}};
 win.history=history;
 const doc={...listeners(),defaultView:win,body:{},documentElement:{dataset:{}},activeElement:null,
  getElementById:id=>nodes.find(n=>n.id===id),querySelector:selector=>selector==='dialog[open]'&&dialog.open?dialog:null,
  querySelectorAll:selector=>selector==='[data-inspector-source]'?nodes.filter(n=>n.dataset.inspectorSource):nodes,
  createElement(){let html='';return {set innerHTML(value){html=value;},get content(){const route=JSON.parse(html),workflow=route.page==='workflows';const detail={dataset:workflow?{workflowOpener:`workflow-node-${route.project}-${route.step}`,workflowTitle:`节点详情 · ${route.step}`}:{},outerHTML:workflow?`workflow:${route.project}:${route.step}`:'approval:'+route.selected,querySelectorAll:()=>[]};return {querySelector(selector){if(selector==='template[data-workflow-drawer]')return workflow?{content:{querySelector:()=>detail}}:null;if(selector==='.night-review-detail')return workflow?null:detail;return null;}};}};}};
 const makeNode=(href,id='',inDialog=false)=>{const attributes=new Map(href?[['href',href]]:[]);const n={id,ownerDocument:doc,isConnected:true,target:'',dataset:href?{noorRoute:href}:{},
  getAttribute:key=>attributes.get(key),hasAttribute:key=>attributes.has(key),setAttribute(key,value){attributes.set(key,value);if(key==='data-inspector-source')n.dataset.inspectorSource=value;},removeAttribute(key){attributes.delete(key);if(key==='data-inspector-source')delete n.dataset.inspectorSource;},
  focus(){doc.activeElement=n;},closest(selector){if(selector==='[data-action="close-dialog"],.close-button')return n.isClose?n:null;if(selector==='[data-inspector-back]')return n.isBack?n:null;if(selector==='[data-noor-route],a[href]')return href?n:null;if(selector==='.dynamic-chapter')return inDialog?null:{dataset:{chapter:'workflows'}};if(selector==='#detail-dialog')return inDialog?dialog:null;return null;}};return n;};
 const classes=new Set();
 const dialog={...listeners(),ownerDocument:doc,open:false,dataset:{},style:{setProperty(){},removeProperty(){}},classList:{add:(...a)=>a.forEach(x=>classes.add(x)),remove:(...a)=>a.forEach(x=>classes.delete(x)),contains:x=>classes.has(x)},getBoundingClientRect:()=>({left:600,right:1400,top:16,bottom:884})};
 const closeButton=makeNode(null,'close',true);closeButton.isClose=true;
 function close(){if(dialog.open){dialog.open=false;queued.push(()=>dialog.emit('close'));}}
 dialog.addEventListener('close',()=>{if(dialog.open)return;const target=lastOpener?.isConnected?lastOpener:doc.getElementById(lastOpener?.id);target?.focus();});
 const render=({path,q})=>JSON.stringify({page:path[0],project:q.get('project')||'p',step:q.get('step')||'inputs',selected:q.get('selected')});
 const refreshNodes=()=>{for(const node of nodes)node.isConnected=false;const pid=readRoute(location.hash).q.get('project')||'p';nodes=['inputs','content','content-review','draft','draft-review','handoff'].map(step=>makeNode(`#/workflows?project=${pid}&step=${step}`,`workflow-node-${pid}-${step}`));};
 const show=(title,body,opener)=>{dialog.open=true;dialog.title=title;dialog.body=body;lastOpener=opener;closeButton.focus();};
 const draw=()=>{close();refreshNodes();nav.afterRender();inspector.sync();};
 refreshNodes();
 inspector=mountDetailInspector({doc,dialog,render,show,close,navigate:href=>nav.navigate(href),returnToParent:()=>nav.back()});
 nav=mountDetailNavigation({doc,onNavigate:draw});
 const paint=()=>{while(queued.length||frames.size){while(queued.length)queued.shift()();const work=[...frames.values()];frames.clear();work.forEach(fn=>fn());}};
 const click=(target,extra={})=>{const event={target,button:0,preventDefault(){this.defaultPrevented=true;},stopImmediatePropagation(){this.stopped=true;},...extra};doc.emit('click',event);paint();return event;};
 const escape=()=>{const event={preventDefault(){this.defaultPrevented=true;},stopImmediatePropagation(){this.stopped=true;}};dialog.emit('cancel',event);paint();return event;};
 nav.afterRender();inspector.sync();paint();
 return {win,history,doc,dialog,nav,inspector,entries,paint,click,escape,node:step=>nodes.find(n=>n.id.endsWith('-'+step)),link:(href,{back=false}={})=>{const n=makeNode(href,'',true);if(back)n.setAttribute('data-detail-return','');return n;},closeButton,dispose(){inspector.dispose();nav.dispose();}};
}

test('node links own real URLs and Escape, Back and Forward restore their node and focus',()=>{
 const f=fixture(),node=f.node('content-review');node.focus();f.click(node);
 assert.equal(f.win.location.hash,'#/workflows?project=p&step=content-review');assert.equal(f.dialog.body,'workflow:p:content-review');
 assert.equal(f.dialog.dataset.inspectorPage,'workflows');assert.equal(f.history.state.noorInspector,undefined);
 assert.equal(f.entries.length,2);assert.equal(f.doc.activeElement,f.closeButton);
 assert.equal(f.escape().defaultPrevented,true);assert.equal(f.dialog.open,false);assert.equal(f.win.location.hash,'#/workflows?project=p');
 assert.equal(f.doc.activeElement.id,'workflow-node-p-content-review');assert.equal(f.win.scrollY,1900);
 f.history.go(1);f.paint();assert.equal(f.dialog.open,true);assert.equal(f.dialog.body,'workflow:p:content-review');
 f.history.back();f.paint();assert.equal(f.dialog.open,false);assert.equal(f.doc.activeElement.id,'workflow-node-p-content-review');f.dispose();
});
test('direct node URLs open without a synthetic approval history entry and close within the chapter',()=>{
 const f=fixture('#/workflows?project=p&step=inputs');
 assert.equal(f.dialog.open,true);assert.equal(f.entries.length,1);assert.equal(f.history.state.noorInspector,undefined);
 f.click(f.closeButton);assert.equal(f.dialog.open,false);assert.equal(f.win.location.hash,'#/workflows?project=p');
 assert.equal(f.doc.activeElement.id,'workflow-node-p-inputs');f.dispose();
});
test('template and project changes retain one drawer parent and ignore queued close events after reopening',()=>{
 const f=fixture(),node=f.node('inputs');node.focus();f.click(node);
 f.click(f.link('#/workflows?project=p&step=inputs&view=templates&template=lesson'));
 f.nav.navigate('#/workflows?project=q&step=inputs&view=templates');f.paint();
 assert.equal(f.dialog.open,true);assert.equal(f.dialog.body,'workflow:q:inputs');
 assert.equal(f.dialog.classList.contains('noor-inspector'),true);assert.equal(f.doc.documentElement.dataset.inspectorOpen,'true');
 assert.equal(f.nav.returnHref(),'#/workflows?project=p');f.escape();
 assert.equal(f.win.location.hash,'#/workflows?project=p');assert.equal(f.dialog.open,false);assert.equal(f.doc.activeElement.id,'workflow-node-p-inputs');f.dispose();
});
test('approval review returns to the node, while bound source pages return through their real parent history',()=>{
 const f=fixture(),node=f.node('content-review');node.focus();f.click(node);
 f.click(f.link('#/approvals?project=p&selected=r&status=pending'));
 assert.match(f.dialog.body,/approval:r/);assert.equal(f.history.state.noorPage.index,2);
 f.escape();assert.equal(f.dialog.body,'workflow:p:content-review');assert.equal(f.dialog.open,true);
 f.click(f.link('#/library?selected=m&version=v1'));
 assert.equal(f.dialog.open,false);assert.equal(f.win.location.hash,'#/library?selected=m&version=v1');
 f.click(f.link(f.nav.returnHref(),{back:true}));
 assert.equal(f.dialog.open,true);assert.equal(f.dialog.body,'workflow:p:content-review');
 f.escape();assert.equal(f.dialog.open,false);assert.equal(f.win.location.hash,'#/workflows?project=p');f.dispose();
});
test('leaving approval directly for a reading page keeps history indices accurate when closing the restored node',()=>{
 const f=fixture();f.node('inputs').focus();f.click(f.node('inputs'));
 f.click(f.link('#/approvals?project=p&selected=r'));
 f.click(f.link('#/artifacts?selected=f&version=v0.9'));
 assert.equal(f.history.state.noorPage.index,3);
 f.click(f.link(f.nav.returnHref(),{back:true}));assert.equal(f.dialog.body,'workflow:p:inputs');
 f.escape();assert.equal(f.win.location.hash,'#/workflows?project=p');assert.equal(f.dialog.open,false);f.dispose();
});
test('modified node clicks keep browser semantics and reduced motion needs no animation API',()=>{
 const f=fixture();for(const extra of [{metaKey:true},{ctrlKey:true},{shiftKey:true},{altKey:true},{button:1}])assert.equal(f.click(f.node('inputs'),extra).defaultPrevented,undefined);
 assert.equal(f.entries.length,1);assert.equal(f.dialog.open,false);
 f.click(f.node('inputs'));assert.equal(f.dialog.open,true);f.escape();assert.equal(f.dialog.open,false);f.dispose();
});
