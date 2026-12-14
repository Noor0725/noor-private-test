import test from 'node:test';
import assert from 'node:assert/strict';
import {detailPresentation,readingTransition,readRoute,parentRoute,mountDetailNavigation} from '../../public/js/detail-navigation.js';
import {internalActionMarkup} from '../../public/js/internal-actions.js';

test('long reading routes are pages, approval reviews and workflow nodes are inspectors',()=>{
 for(const hash of ['#/projects/p?round=2','#/projects/p?tab=files','#/artifacts?selected=f&version=v2','#/library?selected=m&version=v1','#/library?view=files&type=text&page=2','#/agents?agent=HERMES','#/agents?selected=job'])assert.equal(detailPresentation(readRoute(hash)),'page');
 assert.equal(detailPresentation(readRoute('#/approvals?selected=r')),'inspector');
 for(const hash of ['#/workflows?project=p&step=inputs','#/workflows?project=p&view=templates'])assert.equal(detailPresentation(readRoute(hash)),'inspector');
 for(const hash of ['#/projects?status=active','#/activity?selected=e','#/library'])assert.equal(detailPresentation(readRoute(hash)),'chapter');
 assert.equal(readRoute('https://external.test/#/projects/p'),null);
 assert.equal(detailPresentation(readRoute('#/workflows?project=p')),'case');
 assert.equal(detailPresentation(readRoute('#/agents?agent=GENSPARK')),'page');
 assert.equal(detailPresentation(readRoute('#/agents')),'chapter');
 assert.equal(readRoute('#/projects/%zz'),null);
 assert.equal(readRoute('#/library?q=how?part=2').q.get('q'),'how?part=2');
});
test('direct links have filtered parent URLs without carrying record or version selections',()=>{
 assert.equal(parentRoute(readRoute('#/projects/p?round=2&status=active')),'#/projects?status=active');
 assert.equal(readRoute('#/projects/p%20%26%202').path[1],'p & 2');
 assert.equal(parentRoute(readRoute('#/workflows?project=p&round=2')),'#/workflows');
 assert.equal(parentRoute(readRoute('#/artifacts?project=p&type=text&selected=f&version=v2')),'#/artifacts?project=p&type=text');
 assert.equal(parentRoute(readRoute('#/library?type=text&page=2&selected=m&version=v1')),'#/library?type=text&page=2&view=files');
 assert.equal(parentRoute(readRoute('#/workflows?project=p&step=inputs&view=templates&template=lesson')),'#/workflows?project=p');
});
test('internal navigation avoids status-bar URLs and leaves external/download/actions native',()=>{
 const html=internalActionMarkup('<a href="#/projects/p?tab=files">Project</a><button type="button" data-noor-route="#/library?type=text">Library</button><a href="#/artifacts?selected=f" download>File</a><a href="https://example.com">External</a><button data-action="edit">Edit</button>');
 assert.match(html,/<button type="button"[^>]*data-noor-route="#\/projects\/p\?tab=files"/);
 assert.match(html,/<button type="button" data-noor-route="#\/library\?type=text"/);
 assert.match(html,/<a href="#\/artifacts\?selected=f" download>File<\/a>/);
 assert.match(html,/<a href="https:\/\/example.com">External<\/a>/);
 assert.match(html,/<button data-action="edit">Edit<\/button>/);
 assert.equal(internalActionMarkup(html),html);
});

function fixture(hash='#/projects?status=active&q=moon',{defer=false}={}){
 const listeners=new Map(),docListeners=new Map(),frames=new Map(),nodes=[];let nextFrame=0,index=0,renders=0;
 const location={hash,pathname:'/',search:'?display=dynamic'};
 const entries=[{hash,state:{existing:'keep'}}];
 const win={location,scrollY:940,scrollX:0,innerWidth:1440,
  requestAnimationFrame(fn){const id=++nextFrame;frames.set(id,fn);return id;},cancelAnimationFrame(id){frames.delete(id);},
  addEventListener(type,fn){listeners.set(type,fn);},removeEventListener(type){listeners.delete(type);},
  scrollTo({top,left=0}){win.scrollY=top;win.scrollX=left;}};
 const emit=type=>listeners.get(type)?.();
 const history={scrollRestoration:'auto',get state(){return entries[index].state;},
  replaceState(state,_,url){location.hash=url.slice(url.indexOf('#'));entries[index]={hash:location.hash,state};},
  pushState(state,_,url){location.hash=url.slice(url.indexOf('#'));entries.splice(++index);entries.push({hash:location.hash,state});},
  go(delta){index+=delta;location.hash=entries[index].hash;emit('popstate');emit('hashchange');}};
 win.history=history;
 const doc={defaultView:win,body:{},activeElement:null,
  addEventListener(type,fn){docListeners.set(type,fn);},removeEventListener(type){docListeners.delete(type);},
  querySelectorAll(){return nodes;},getElementById(id){return nodes.find(n=>n.id===id);},querySelector(selector){return doc.getElementById(selector.slice(1));}};
 const node=(href,id)=>{const n={id,dataset:href?{noorRoute:href}:{},target:'',getAttribute:key=>key==='href'?href:null,hasAttribute:key=>key==='data-detail-return'&&n.back,closest:()=>n,focus(){doc.activeElement=n;},scrollIntoView(){win.scrollY=n.top||0;}};nodes.push(n);return n;};
 const heading=node(null,'detail-page-title');
 const changes=[];
 const nav=mountDetailNavigation({doc,onNavigate(change){renders++;changes.push(change);if(!defer)nav.afterRender({fullPage:detailPresentation(readRoute(location.hash))==='page'});}});
 const paint=()=>{const work=[...frames.values()];frames.clear();work.forEach(fn=>fn());};
 const click=(anchor,extra={})=>{const event={target:anchor,button:0,preventDefault(){this.prevented=true;},stopImmediatePropagation(){},...extra};docListeners.get('click')(event);return event;};
 nav.afterRender();paint();
 return {nav,win,history,doc,node,heading,paint,click,emit,entries,changes,renderCount:()=>renders};
}
test('version navigation returns to the exact filtered list, scroll and opener; Back/Forward restore the detail',()=>{
 const f=fixture('#/artifacts?type=text&q=moon'),link=f.node('#/artifacts?selected=f&version=1&type=text&q=moon');link.focus();
 f.click(link);f.paint();assert.equal(f.win.scrollY,0);assert.equal(f.doc.activeElement,f.heading);
 assert.equal(f.history.state.existing,'keep');
 f.nav.navigate('#/artifacts?selected=f&version=2&type=text&q=moon');f.paint();
 assert.equal(f.nav.returnHref(),'#/artifacts?type=text&q=moon');
 f.win.scrollY=420;f.emit('scroll');f.paint();
 const back=f.node(f.nav.returnHref());back.back=true;f.click(back);f.paint();
 assert.equal(f.win.location.hash,'#/artifacts?type=text&q=moon');assert.equal(f.win.scrollY,940);assert.equal(f.doc.activeElement,link);
 f.history.go(2);f.paint();assert.equal(f.win.location.hash,'#/artifacts?selected=f&version=2&type=text&q=moon');assert.equal(f.win.scrollY,420);
 assert.equal(f.renderCount(),4,'popstate and hashchange render each traversal once');f.nav.dispose();
});

test('opening an audit file records the visible dossier even with a stale chapter URL',()=>{
 const f=fixture('#/workflows'),selected='saved_upl_4a0f7fb1-50e4-4323-bbdf-d664bec410f0';
 const dossier={dataset:{eventId:selected},getBoundingClientRect:()=>({top:323})};
 const chapter={dataset:{chapter:'activity',context:encodeURIComponent('activity?event=upload')},querySelector:()=>dossier};
 const link=f.node('#/artifacts?selected=linked-file');
 link.closest=selector=>selector==='.dynamic-chapter'?chapter:selector==='[data-noor-route],a[href]'?link:null;
 f.click(link);f.paint();
 const origin='#/activity?event=upload&selected='+selected+'&agentEvent=1';
 assert.equal(f.nav.returnHref(),origin);
 const back=f.node(f.nav.returnHref());back.back=true;f.click(back);f.paint();
 assert.equal(f.win.location.hash,origin);assert.equal(f.win.scrollY,940);
 assert.deepEqual(f.changes.at(-1).fileReturn,{href:origin,chapter:'activity',anchor:'.audit-dossier',top:323});
 f.nav.dispose();
});

test('a direct file link uses its resolved project for the return destination',()=>{
 const f=fixture('#/artifacts?selected=linked-file&project=unrelated');
 const trueOwner='#/workflows?project=real-owner';
 assert.equal(f.nav.returnHref(null),null);
 assert.equal(f.nav.returnHref(trueOwner),trueOwner);
 const back=f.node(trueOwner);back.back=true;f.click(back);f.paint();
 assert.equal(f.win.location.hash,trueOwner);f.nav.dispose();
});
test('modified clicks, new-tab targets and downloads are left entirely to the browser',()=>{
 const f=fixture(),link=f.node('#/artifacts?selected=f&version=v2');
 for(const extra of [{metaKey:true},{ctrlKey:true},{shiftKey:true},{altKey:true},{button:1}])assert.equal(f.click(link,extra).prevented,undefined);
 link.target='_blank';assert.equal(f.click(link).prevented,undefined);link.target='';
 link.hasAttribute=key=>key==='download';assert.equal(f.click(link).prevented,undefined);
 assert.equal(f.renderCount(),0);assert.equal(f.entries.length,1);f.nav.dispose();
});
test('direct detail links return to their own list and same-URL inspector states do not rerender the page',()=>{
 const f=fixture('#/artifacts?selected=f&version=v2&type=text');
 assert.equal(f.nav.returnHref(),'#/artifacts?type=text');
 f.history.pushState({...f.history.state,noorInspector:{href:'#/approvals?selected=r'}},'',f.win.location.hash);
 f.history.go(-1);assert.equal(f.renderCount(),0);
 const back=f.node(f.nav.returnHref());back.back=true;f.click(back);f.paint();
 assert.equal(f.win.location.hash,'#/artifacts?type=text');assert.equal(f.renderCount(),1);f.nav.dispose();
});
test('settings query changes create distinct history entries and Back/Forward restore each tab once',()=>{
 const f=fixture('#/settings?section=appearance');
 f.nav.navigate('#/settings?section=notifications');f.paint();
 f.nav.navigate('#/settings?section=data');f.paint();
 assert.equal(f.entries.length,3);assert.equal(f.win.location.hash,'#/settings?section=data');
 assert.deepEqual(f.entries.map(entry=>entry.hash),['#/settings?section=appearance','#/settings?section=notifications','#/settings?section=data']);
 f.history.go(-1);f.paint();assert.equal(f.win.location.hash,'#/settings?section=notifications');
 f.history.go(1);f.paint();assert.equal(f.win.location.hash,'#/settings?section=data');
 assert.equal(f.renderCount(),4);assert.equal(f.win.location.search,'?display=dynamic');f.nav.dispose();
});
test('returning after a desktop-to-mobile resize restores the library entry and chapter, never stale absolute scroll',()=>{
 const f=fixture('#/library'),chapter=f.node(null,'chapter-library'),chapterTitle=f.node(null,'stream-title-library');
 chapter.top=7200;
 const list=f.node('#/library?view=files&type=text&q=moon');list.focus();f.click(list);f.paint();
 const record=f.node('#/library?view=files&type=text&q=moon&selected=m&version=v1');record.focus();f.win.scrollY=420;f.click(record);f.paint();
 assert.equal(f.entries[0].state.noorPage.viewportWidth,1440);
 f.win.innerWidth=390;record.top=780;
 const toList=f.node(f.nav.returnHref());toList.back=true;f.click(toList);f.paint();
 assert.equal(f.win.location.hash,'#/library?view=files&type=text&q=moon');
 assert.equal(f.win.scrollY,780);assert.equal(f.doc.activeElement,record);
 const toChapter=f.node(f.nav.returnHref());toChapter.back=true;f.click(toChapter);f.paint();
 assert.equal(f.win.location.hash,'#/library');assert.equal(f.win.scrollY,7200);assert.equal(f.doc.activeElement,chapterTitle);
 assert.notEqual(f.win.scrollY,940,'the desktop scroll offset is obsolete after responsive reflow');f.nav.dispose();
});

test('return marks retain fractional viewport offsets for partially visible short lists',()=>{
 const projects=fixture('#/projects'),chapter=projects.node(null,'chapter-projects');
 chapter.getBoundingClientRect=()=>({top:73.25,height:900});
 chapter.querySelector=()=>({dataset:{touchProject:'p'}});
 projects.click(projects.node('#/projects/p'));
 assert.deepEqual(projects.entries[0].state.noorPage.projectList,{id:'p',top:73.25,touch:true});
 projects.nav.dispose();

 const library=fixture('#/library'),atlas=library.node(null,'chapter-library');
 atlas.getBoundingClientRect=()=>({top:-142.5});
 library.click(library.node('#/library?view=files'));
 assert.equal(library.entries[0].state.noorPage.libraryList.top,-142.5);
 library.nav.dispose();
});

test('leaving a workflow for a project reader records its exact native card viewport',()=>{
 const f=fixture('#/workflows?project=p');
 f.win.innerHeight=900;f.win.scrollY=2847;
 const fallback=f.doc.querySelector;
 f.doc.querySelector=selector=>selector==='#workflow-case-dialog[open]'?{}:fallback(selector);
 f.click(f.node('#/projects/p'));
 assert.deepEqual(f.entries[0].state.noorPage.workflowCase,{top:2847,width:1440,height:900});
 f.history.go(-1);f.paint();assert.equal(f.history.state.noorPage.workflowCase.top,2847);f.nav.dispose();
});

test('agent seat switches return to the exact fan position from the first entry',()=>{
 const f=fixture('#/agents'),fan=f.node(null,'chapter-agents');
 fan.getBoundingClientRect=()=>({top:-313.5});
 f.win.scrollY=9001;
 f.click(f.node('#/agents?agent=CODEX'));f.paint();
 f.click(f.node('#/agents?agent=HERMES'));f.paint();
 assert.equal(f.nav.returnHref(),'#/agents');
 assert.equal(f.entries[0].state.noorPage.agentList.top,-313.5);
 f.nav.back();f.paint();
 assert.equal(f.win.location.hash,'#/agents');
 assert.equal(f.win.scrollY,9001);
 f.nav.dispose();
});

test('reading curtain covers the reading pages and agents and their return, leaving local tabs and inspectors alone',()=>{
 for(const [from,to] of [['#/artifacts','#/artifacts?selected=f'],['#/library','#/library?view=files&type=text'],['#/library?view=files&type=text','#/library?selected=m']]){
  assert.equal(readingTransition(readRoute(from),readRoute(to)),'enter');
  assert.equal(readingTransition(readRoute(to),readRoute(from),{direction:'back'}),'return');
 }
 assert.equal(readingTransition(readRoute('#/agents'),readRoute('#/agents?agent=HERMES')),'enter');
 for(const [from,to] of [['#/workflows','#/workflows?project=p'],['#/artifacts?selected=f&version=1','#/artifacts?selected=f&version=2'],['#/library?view=files&type=text','#/library?view=files&type=image'],['#/approvals','#/approvals?selected=a']])assert.equal(readingTransition(readRoute(from),readRoute(to)),null);
});

test('a deferred commit settles only after restoring the final scroll and focus',async()=>{
 const f=fixture(undefined,{defer:true});
 f.nav.navigate('#/artifacts?selected=p');
 const settled=f.nav.afterRender({fullPage:true});
 assert.equal(f.win.scrollY,940);assert.notEqual(f.doc.activeElement,f.heading);
 f.paint();assert.equal(await settled,true);assert.equal(f.win.scrollY,0);assert.equal(f.doc.activeElement,f.heading);
 f.nav.dispose();
});

test('rapid route replacement cancels stale restoration and never saves the source position as an unrendered detail',async()=>{
 const f=fixture(undefined,{defer:true});
 f.nav.navigate('#/artifacts?selected=a');
 const cancelled=f.nav.afterRender({fullPage:true});
 f.nav.navigate('#/artifacts?selected=b');
 assert.equal(await cancelled,false);
 assert.equal(f.entries[1].state.noorPage.scroll,undefined);
 assert.equal(f.entries[1].state.noorPage.focus,undefined);
 const settled=f.nav.afterRender({fullPage:true});f.paint();assert.equal(await settled,true);
 assert.equal(f.win.location.hash,'#/artifacts?selected=b');assert.equal(f.win.scrollY,0);assert.equal(f.doc.activeElement,f.heading);
 f.nav.dispose();
});

test('traversal reports its direction once and disposal settles an outstanding restoration',async()=>{
 const f=fixture(undefined,{defer:true});
 f.nav.navigate('#/artifacts?selected=a');const first=f.nav.afterRender({fullPage:true});f.paint();assert.equal(await first,true);
 f.history.go(-1);assert.equal(f.changes.at(-1).direction,'back');assert.equal(f.changes.length,2);
 const abandoned=f.nav.afterRender({fullPage:false});f.nav.dispose();assert.equal(await abandoned,false);
 f.paint();assert.equal(f.win.scrollY,0,'disposed callback must not restore an obsolete page');
});

test('workflow return keeps the selected project anchor when the parent saved an older scroll position',async()=>{
 const f=fixture('#/workflows',{defer:true});
 f.win.scrollY=1234;f.nav.navigate('#/workflows?project=second');
 await f.nav.afterRender({preserveViewport:true});
 f.history.go(-1);f.win.scrollY=1810;
 const restored=f.nav.afterRender({preserveViewport:true});f.paint();
 assert.equal(await restored,true);assert.equal(f.win.scrollY,1810);f.nav.dispose();
});
