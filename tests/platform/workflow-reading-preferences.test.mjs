import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {mountWorkflowReadingPreferences,WORKFLOW_READING_STORAGE_KEY} from '../../public/js/workflow-reading-preferences.js';
import {mountReferenceWorkflowMotion} from '../../public/js/reference-workflow-motion.js';

class Target{
 listeners=new Map();
 addEventListener(type,fn){if(!this.listeners.has(type))this.listeners.set(type,new Set());this.listeners.get(type).add(fn);}
 removeEventListener(type,fn){this.listeners.get(type)?.delete(fn);}
 emit(type,event={}){for(const fn of this.listeners.get(type)||[])fn(event);}
}
const dataKey=name=>name.slice(5).replace(/-([a-z])/g,(_,c)=>c.toUpperCase());
class Node extends Target{
 constructor(tag,doc){super();this.tagName=tag;this.ownerDocument=doc;this.children=[];this.dataset={};this.attributes={};this.className='';this.textContent='';this.parentNode=null;this.disabled=false;this.hidden=false;}
 append(...nodes){for(const node of nodes){node.parentNode=this;this.children.push(node);}}
 before(node){const parent=this.parentNode;node.parentNode=parent;parent.children.splice(parent.children.indexOf(this),0,node);}
 remove(){if(this.parentNode){const parent=this.parentNode;parent.children.splice(parent.children.indexOf(this),1);this.parentNode=null;}}
 setAttribute(name,value){this.attributes[name]=String(value);if(name.startsWith('data-'))this.dataset[dataKey(name)]=String(value);}
 getAttribute(name){return name.startsWith('data-')?this.dataset[dataKey(name)]??null:this.attributes[name]??null;}
 matches(selector){return selector.split(',').some(part=>{
  const text=part.trim(),tag=text.match(/^[a-z]+/)?.[0],classes=[...text.matchAll(/\.([\w-]+)/g)].map(m=>m[1]),id=text.match(/#([\w-]+)/)?.[1];
  if(id&&this.id!==id)return false;
  if(tag&&tag!==this.tagName)return false;
  if(classes.some(c=>!this.className.split(/\s+/).includes(c)))return false;
  return [...text.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)].every(([,name,value])=>this.getAttribute(name)!==null&&(value===undefined||this.getAttribute(name)===value));
 });}
 querySelectorAll(selector){return this.children.flatMap(node=>[...(node.matches(selector)?[node]:[]),...node.querySelectorAll(selector)]);}
 querySelector(selector){return this.querySelectorAll(selector)[0]||null;}
 closest(selector){return this.matches(selector)?this:this.parentNode?.closest(selector)||null;}
 contains(node){for(let item=node;item;item=item.parentNode)if(item===this)return true;return false;}
 focus(options){this.ownerDocument.activeElement=this;this.focusOptions=options;}
}
function fixture({count=10,selected=0,desktop=true,storage=new Map(),denyRead=false,denyWrite=false,identifiedLabels=false}={}){
 const doc={activeElement:null,createElement:tag=>new Node(tag,doc)},media=Object.assign(new Target(),{matches:desktop}),observers=[],writes=[];
 const win=Object.assign(new Target(),{matchMedia:()=>media,localStorage:{getItem(key){if(denyRead)throw new DOMException('Blocked','SecurityError');return storage.get(key)??null;},setItem(key,value){if(denyWrite)throw new DOMException('Blocked','QuotaExceededError');storage.set(key,value);writes.push([key,value]);}},MutationObserver:class{constructor(fn){this.fn=fn;observers.push(this);}observe(target,options){this.target=target;this.options=options;}disconnect(){this.dead=true;}}});doc.defaultView=win;
 const chapter=doc.createElement('section'),lane=doc.createElement('div');lane.dataset.referenceWorkflow='';chapter.append(lane);
 const labels=doc.createElement('aside'),viewport=doc.createElement('div');viewport.className='reference-workflow-viewport';viewport.id='workflow-progress-all';lane.append(labels,viewport);
 const ids=Array.from({length:count},(_,i)=>'project-'+i),labelNodes=[],cells=[];
 for(const [index,id] of ids.entries()){const node=doc.createElement('div');node.className='reference-workflow-row-label';node.dataset.workflowSelected=String(index===selected);if(identifiedLabels)node.dataset.workflowProjectId=id;labels.append(node);labelNodes.push(node);}
 for(let stage=0;stage<6;stage++){
  const column=doc.createElement('div');column.dataset.referenceWorkflowStop=String(stage);viewport.append(column);
  for(const [index,id] of ids.entries()){const node=doc.createElement('a');node.className='reference-workflow-status';node.dataset.workflowProjectId=id;node.dataset.workflowStep='stage-'+stage;node.dataset.workflowSelected=String(index===selected);column.append(node);cells.push(node);}
 }
 const changes=[],mount=()=>mountWorkflowReadingPreferences(chapter,{onChange:change=>changes.push(change)});
 let dispose=mount();
 const bar=()=>chapter.querySelector('.workflow-reading-preferences');
 const choose=(key,value)=>{const button=bar().querySelectorAll('button').find(b=>b.dataset.workflowReadingPreference===key&&b.dataset.workflowReadingValue===String(value));assert.ok(button);bar().emit('click',{target:button});return button;};
 const advance=direction=>{const button=bar().querySelector(`[data-workflow-reading-page="${direction}"]`);bar().emit('click',{target:button});return button;};
 const visible=()=>cells.filter(node=>node.dataset.workflowStep==='stage-0'&&node.dataset.workflowReadingHidden!=='true').map(node=>node.dataset.workflowProjectId);
 const mutate=()=>observers.filter(o=>!o.dead).forEach(o=>o.fn());
 return{doc,win,media,chapter,lane,viewport,cells,labelNodes,ids,storage,writes,changes,observers,bar,choose,advance,visible,mutate,dispose:()=>dispose(),remount(){dispose();dispose=mount();},select(index){for(const node of cells)node.dataset.workflowSelected=String(node.dataset.workflowProjectId===ids[index]);labelNodes.forEach((node,i)=>node.dataset.workflowSelected=String(i===index));mutate();}};
}
const aligned=h=>{for(const [index,id] of h.ids.entries()){const values=h.cells.filter(node=>node.dataset.workflowProjectId===id).map(node=>node.dataset.workflowReadingHidden);assert.equal(new Set(values).size,1);assert.equal(h.labelNodes[index].dataset.workflowReadingHidden,values[0]);}};

for(const count of [1,10,25])test(`${count} real projects paginate without deleting or duplicating six-stage records`,t=>{
 const h=fixture({count});t.after(h.dispose);assert.deepEqual(h.visible(),h.ids.slice(0,6));aligned(h);
 const visited=new Set(h.visible());while(!h.bar().querySelector('[data-workflow-reading-page="next"]').disabled){h.advance('next');h.visible().forEach(id=>visited.add(id));aligned(h);}
 assert.deepEqual([...visited],h.ids);assert.equal(h.cells.length,count*6);assert.equal(h.lane.querySelectorAll('[data-workflow-step]').length,count*6);
 assert.equal(h.bar().querySelector('[data-workflow-reading-page="next"]').disabled,true);
 h.advance('next');assert.ok(h.changes.at(-1).page<=Math.ceil(count/6)-1);
 h.choose('pageSize','all');assert.deepEqual(h.visible(),h.ids);aligned(h);
});

test('4, 6, 10 and all page sizes and range counts really change the visible rows',t=>{
 const h=fixture({count:25});t.after(h.dispose);
 for(const size of [4,6,10,'all']){h.choose('pageSize',size);assert.equal(h.visible().length,size==='all'?25:size);assert.equal(h.lane.dataset.workflowReadingCount,String(size==='all'?25:size));aligned(h);}
 h.choose('pageSize',10);h.advance('next');assert.deepEqual(h.visible(),h.ids.slice(10,20));assert.equal(h.bar().querySelector('.workflow-reading-count').textContent,'项目 11–20 / 25');
 h.advance('next');assert.deepEqual(h.visible(),h.ids.slice(20));assert.equal(h.bar().querySelector('.workflow-reading-count').textContent,'项目 21–25 / 25');h.advance('previous');assert.deepEqual(h.visible(),h.ids.slice(10,20));
});

test('current-project selection follows actual IDs and aligns labels even if label order differs',t=>{
 const h=fixture({count:25,selected:13,identifiedLabels:true});t.after(h.dispose);
 assert.deepEqual(h.visible(),h.ids.slice(12,18));
 h.labelNodes[0].parentNode.children.reverse(); // Explicit IDs survive reordered label DOM.
 h.choose('view','project');assert.deepEqual(h.visible(),['project-13']);
 assert.deepEqual(h.labelNodes.filter(node=>node.dataset.workflowReadingHidden==='false').map(node=>node.dataset.workflowProjectId),['project-13']);
 assert.equal(h.bar().querySelector('[data-workflow-reading-page="next"]').disabled,true);
 assert.ok(h.bar().querySelectorAll('[data-workflow-reading-preference="pageSize"]').every(node=>node.disabled));
 h.select(22);assert.deepEqual(h.visible(),['project-22']);
 h.choose('view','all');assert.deepEqual(h.visible(),h.ids.slice(18,24));
});

test('only view, density and page size persist; refresh restores them but not project data or page',t=>{
 const storage=new Map(),h=fixture({count:25,storage});t.after(h.dispose);
 h.choose('density','compact');h.choose('pageSize',4);h.advance('next');
 assert.deepEqual(JSON.parse(storage.get(WORKFLOW_READING_STORAGE_KEY)),{view:'all',density:'compact',pageSize:4});
 const other=fixture({count:10,storage});t.after(other.dispose);
 assert.equal(other.lane.dataset.workflowReadingDensity,'compact');assert.deepEqual(other.visible(),other.ids.slice(0,4));
 h.choose('view','project');const third=fixture({count:10,selected:8,storage});t.after(third.dispose);assert.deepEqual(third.visible(),['project-8']);
 assert.ok([...storage.values()].every(value=>!value.includes('project-')));
});

test('same-chapter drawer remount preserves the group; selecting another project reveals its group',t=>{
 const h=fixture({count:25});t.after(h.dispose);h.advance('next');h.advance('next');assert.deepEqual(h.visible(),h.ids.slice(12,18));
 h.remount();assert.deepEqual(h.visible(),h.ids.slice(12,18));assert.equal(h.chapter.querySelectorAll('.workflow-reading-preferences').length,1);
 h.select(23);h.remount();assert.deepEqual(h.visible(),h.ids.slice(18,24));
});

test('storage read/write rejection and malformed values cannot break controls or discard records',t=>{
 const h=fixture({count:10,denyRead:true,denyWrite:true});t.after(h.dispose);h.choose('density','compact');h.choose('pageSize',4);h.advance('next');
 assert.deepEqual(h.visible(),h.ids.slice(4,8));assert.equal(h.bar().querySelector('.workflow-reading-storage-note').hidden,false);
 h.remount();assert.equal(h.lane.dataset.workflowReadingDensity,'compact');assert.deepEqual(h.visible(),h.ids.slice(4,8));
 for(const value of ['not json','null','{"view":"unexpected","density":"bad","pageSize":-1,"projects":["secret"]}']){
  const other=fixture({storage:new Map([[WORKFLOW_READING_STORAGE_KEY,value]])});t.after(other.dispose);assert.equal(other.changes.at(-1).pageSize,6);assert.equal(other.changes.at(-1).view,'all');
 }
});

test('phone owns its original all/current views and restores desktop preferences on resize',t=>{
 const h=fixture({count:25});t.after(h.dispose);h.choose('pageSize',4);h.choose('view','project');h.choose('density','compact');
 h.lane.dataset.workflowMobileView='all';h.media.matches=false;h.media.emit('change');assert.deepEqual(h.visible(),h.ids);assert.equal(h.lane.dataset.workflowMobileView,'all');
 const writes=h.writes.length;h.choose('view','all');assert.equal(h.writes.length,writes,'hidden desktop controls do nothing on phone');
 h.lane.dataset.workflowMobileView='project';h.win.emit('resize');assert.deepEqual(h.visible(),h.ids);assert.equal(h.lane.dataset.workflowMobileView,'project');
 h.media.matches=true;h.win.emit('resize');assert.deepEqual(h.visible(),['project-0']);assert.equal(h.lane.dataset.workflowReadingDensity,'compact');
});

test('buttons expose state and focus is not stranded in rows or controls hidden by a change',t=>{
 const h=fixture({count:10});t.after(h.dispose);
 const compact=h.choose('density','compact');assert.equal(compact.getAttribute('aria-pressed'),'true');assert.equal(compact.getAttribute('aria-controls'),h.viewport.id);
 assert.equal(h.bar().querySelector('[data-workflow-reading-page="previous"]').disabled,true);
 h.cells[0].focus();h.choose('view','project');h.select(8);assert.equal(h.doc.activeElement.dataset.workflowProjectId,'project-8');assert.deepEqual(h.doc.activeElement.focusOptions,{preventScroll:true});
 compact.focus();h.media.matches=false;h.media.emit('change');assert.equal(h.doc.activeElement,h.viewport);
});

test('dispose restores owned attributes, removes controls and disconnects listeners',()=>{
 const h=fixture({count:10});h.choose('density','compact');h.dispose();h.dispose();
 assert.equal(h.bar(),null);assert.equal(h.lane.dataset.workflowReadingDensity,undefined);assert.ok(h.cells.every(node=>node.dataset.workflowReadingHidden===undefined));assert.ok(h.labelNodes.every(node=>node.dataset.workflowReadingHidden===undefined));
 assert.equal(h.win.listeners.get('resize').size,0);assert.equal(h.media.listeners.get('change').size,0);const updates=h.changes.length;h.mutate();h.win.emit('resize');assert.equal(h.changes.length,updates);
});

test('zero records and missing workspace are safe',t=>{
 const h=fixture({count:0});t.after(h.dispose);assert.equal(h.bar().querySelector('.workflow-reading-count').textContent,'暂无项目');assert.equal(h.bar().querySelector('[data-workflow-reading-page="next"]').disabled,true);
 assert.doesNotThrow(()=>mountWorkflowReadingPreferences(null)());
});

test('live project additions and removals recalculate 0, 1, 10 and 25 rows without remounting',t=>{
 const h=fixture({count:0,identifiedLabels:true});t.after(h.dispose);
 const labelContainer=h.lane.children[0],columns=h.lane.querySelectorAll('[data-reference-workflow-stop]');
 for(const count of [1,10,25]){
  for(let i=h.ids.length;i<count;i++){
   const id='project-'+i;h.ids.push(id);
   const label=h.doc.createElement('div');label.className='reference-workflow-row-label';label.dataset.workflowProjectId=id;label.dataset.workflowSelected=String(i===0);labelContainer.append(label);h.labelNodes.push(label);
   columns.forEach((column,stage)=>{const cell=h.doc.createElement('a');Object.assign(cell.dataset,{workflowProjectId:id,workflowStep:'stage-'+stage,workflowSelected:String(i===0)});column.append(cell);h.cells.push(cell);});
  }
  h.mutate();assert.equal(h.changes.at(-1).total,count);assert.equal(h.changes.at(-1).visibleCount,Math.min(count,6));aligned(h);
 }
 h.advance('next');h.advance('next');h.advance('next');h.advance('next');assert.equal(h.changes.at(-1).page,4);
 for(const node of [...h.cells,...h.labelNodes])if(node.dataset.workflowProjectId!=='project-0')node.remove();
 h.mutate();assert.equal(h.changes.at(-1).total,1);assert.equal(h.changes.at(-1).page,0);assert.equal(h.changes.at(-1).visibleCount,1);
 for(const node of [...h.cells,...h.labelNodes])node.remove();h.mutate();assert.equal(h.changes.at(-1).total,0);assert.equal(h.changes.at(-1).visibleCount,0);
});

test('desktop CSS applies matching 64/48px rows without overriding the phone layout',()=>{
 const css=fs.readFileSync(new URL('../../public/css/workflow-reading-preferences.css',import.meta.url),'utf8');
 assert.match(css,/@media\(min-width:768px\)/);assert.match(css,/--workflow-reading-row-height:64px/);assert.match(css,/--workflow-reading-row-height:48px/);
 assert.match(css,/:is\(\.reference-workflow-status,\.reference-workflow-row-label\)\{height:var\(--workflow-reading-row-height\)/);
 assert.match(css,/data-workflow-reading-hidden=true\]\{display:none!important\}/);assert.doesNotMatch(css,/data-workflow-mobile-view/);
});

test('preference mutations cannot observe their own output or the separate controls',t=>{
 const h=fixture({count:10});t.after(h.dispose);const observer=h.observers.find(item=>!item.dead);
 assert.equal(observer.target,h.lane);assert.equal(h.lane.contains(h.bar()),false);
 assert.deepEqual(observer.options.attributeFilter,['data-workflow-selected','data-workflow-project-id']);
 for(const name of ['data-workflow-reading-hidden','data-workflow-reading-density','data-workflow-scroll','style'])assert.ok(!observer.options.attributeFilter.includes(name));
 const previous=h.changes.length;h.choose('density','compact');assert.equal(h.changes.length,previous+1);
});

// Mount both real modules over a small layout model. Unlike the original
// motion harness this chapter has ownerDocument, so preference mounting is
// exercised, including its real DOM insertion and real row filtering.
function integratedFixture({count=6,libraryLink=false}={}){
 const h=fixture({count,identifiedLabels:true});h.dispose();
 const {doc,win,lane,chapter,viewport}=h,root=doc.createElement('main'),following=doc.createElement('section'),sticky=doc.createElement('div'),track=doc.createElement('div');
 chapter.id='chapter-workflows';root.append(chapter,following);chapter.nextElementSibling=following;
 sticky.className='reference-workflow-sticky';track.className='reference-workflow-track';
 const labels=lane.children[0],stops=[...viewport.children];track.children=stops;stops.forEach(stop=>{stop.parentNode=track;});viewport.children=[track];track.parentNode=viewport;
 lane.children=[sticky];sticky.parentNode=lane;sticky.children=[labels,viewport];labels.parentNode=viewport.parentNode=sticky;
 const style=()=>({height:'',values:new Map(),setProperty(key,value){this.values.set(key,value);},removeProperty(key){this.values.delete(key);}});
 for(const node of [root,chapter,lane,sticky,viewport,track,following])node.style=style();
 doc.documentElement=doc.createElement('html');
 const desktop=Object.assign(new Target(),{matches:true}),reduced=Object.assign(new Target(),{matches:false}),phone=Object.assign(new Target(),{matches:false}),resizers=[],scrolls=[],subscribers=new Set();
 win.matchMedia=query=>query.includes('prefers-reduced')?reduced:query.includes('1000px')?desktop:query.includes('max-width')?phone:h.media;
 Object.assign(win,{innerWidth:1440,innerHeight:900,scrollY:0,getComputedStyle:()=>({top:'80px',paddingTop:'12px',paddingBottom:'20px'}),cancelAnimationFrame(){},scrollTo(options){scrolls.push(options);this.scrollY=options.top;},scrollBy(options){scrolls.push(options);this.scrollY+=options.top;},ResizeObserver:class{constructor(fn){this.fn=fn;this.nodes=new Map();resizers.push(this);}observe(node){this.nodes.set(node,null);}disconnect(){this.dead=true;}}});
 const visibleRows=()=>h.cells.filter(node=>node.dataset.workflowStep==='stage-0'&&node.dataset.workflowReadingHidden!=='true').length;
 const rowHeight=()=>lane.dataset.workflowReadingDensity==='compact'?48:64;
 Object.defineProperty(track,'offsetHeight',{get:()=>(lane.dataset.workflowScroll==='pinned'?80:48)+visibleRows()*rowHeight()});
 const stopWidth=()=>parseFloat(lane.style.values.get('--workflow-stop-width'))||280;
 Object.defineProperty(track,'scrollWidth',{get:()=>stopWidth()*6});
 Object.defineProperty(viewport,'clientWidth',{get:()=>1000});
 Object.defineProperty(sticky,'offsetHeight',{get:()=>lane.dataset.workflowScroll==='pinned'?parseFloat(lane.style.values.get('--workflow-stage-height'))||658:track.offsetHeight+32});
 Object.defineProperty(viewport,'clientHeight',{get:()=>lane.dataset.workflowScroll==='pinned'?sticky.offsetHeight-32:track.offsetHeight});
 Object.defineProperty(lane,'offsetHeight',{get:()=>parseFloat(lane.style.height)||sticky.offsetHeight});
 Object.defineProperty(lane,'offsetTop',{get:()=>1000+(h.bar()?100:0)});lane.offsetParent=null;
 Object.defineProperty(following,'offsetTop',{get:()=>lane.offsetTop+lane.offsetHeight+280});following.offsetParent=null;
 following.getBoundingClientRect=()=>({top:following.offsetTop-win.scrollY});
 chapter.getBoundingClientRect=()=>({top:800-win.scrollY,bottom:following.offsetTop-win.scrollY});
 for(const [index,stop] of stops.entries()){Object.defineProperty(stop,'offsetLeft',{get:()=>index*stopWidth()});Object.defineProperty(stop,'offsetWidth',{get:stopWidth});}
 viewport.scrollLeft=0;viewport.scrollTo=options=>{viewport.scrollLeft=options.left;};
 if(libraryLink)win.scrollY=following.offsetTop;
 const originalTop=following.getBoundingClientRect().top;
 let requests=0;
 const clock={request(){requests++;},subscribe(fn){subscribers.add(fn);return()=>subscribers.delete(fn);},cancelMomentum(){}};
 const dispose=mountReferenceWorkflowMotion(root,clock);
 const tick=()=>{for(const fn of subscribers)fn();};
 const settle=()=>{let rounds=0;for(;rounds<20;rounds++){
  let changed=false;
  for(const observer of resizers.filter(item=>!item.dead))for(const [node,old] of observer.nodes){const size=`${node.offsetHeight||0}/${node.clientHeight||0}/${node.clientWidth||0}`;if(size!==old){observer.nodes.set(node,size);changed=true;}}
  if(!changed)break;for(const observer of resizers.filter(item=>!item.dead))observer.fn();tick();
 }assert.ok(rounds<20,'layout observers must settle rather than oscillate');return rounds;};
 return{...h,root,following,track,sticky,desktop,reduced,scrolls,originalTop,dispose,tick,settle,requests:()=>requests};
}

test('real preference insertion preserves an initial library deep link before expanding the rail',t=>{
 const h=integratedFixture({libraryLink:true});t.after(h.dispose);
 assert.equal(h.chapter.querySelectorAll('.workflow-reading-preferences').length,1);
 assert.equal(h.originalTop,0);assert.ok(Math.abs(h.following.getBoundingClientRect().top)<.01,'the inserted 100px controls must be included in downstream anchor compensation');
 h.settle();assert.ok(Math.abs(h.following.getBoundingClientRect().top)<.01);
});

test('integrated resizing and 6/10/all/1-row changes settle and never remove real cells',t=>{
 const h=integratedFixture({count:25});t.after(h.dispose);assert.equal(h.lane.dataset.workflowReadingCount,'6');h.settle();
 for(const size of [10,'all',4,6]){h.choose('pageSize',size);h.tick();h.settle();assert.equal(h.lane.dataset.workflowReadingCount,String(size==='all'?25:size));assert.equal(h.lane.querySelectorAll('[data-workflow-step]').length,150);}
 h.choose('view','project');h.tick();h.settle();assert.equal(h.lane.dataset.workflowReadingCount,'1');
 h.choose('view','all');h.tick();h.settle();h.advance('next');h.tick();h.settle();assert.deepEqual(h.visible(),h.ids.slice(6,12));
 h.win.emit('resize');h.tick();h.settle();assert.deepEqual(h.visible(),h.ids.slice(6,12));assert.deepEqual(h.scrolls,[],'adjusting before entering the rail must not scroll the document');
});

test('integrated Home/End/arrow navigation selects visible project cells after pagination',t=>{
 const h=integratedFixture({count:25});t.after(h.dispose);h.settle();h.advance('next');h.tick();h.settle();
 const press=(key,target=h.viewport)=>h.viewport.emit('keydown',{key,target,preventDefault(){}});
 press('End');assert.equal(h.doc.activeElement.dataset.workflowProjectId,'project-6');assert.equal(h.doc.activeElement.dataset.workflowStep,'stage-5');
 press('ArrowLeft',h.doc.activeElement);assert.equal(h.doc.activeElement.dataset.workflowProjectId,'project-6');assert.equal(h.doc.activeElement.dataset.workflowStep,'stage-4');
 press('Home',h.doc.activeElement);assert.equal(h.doc.activeElement.dataset.workflowProjectId,'project-6');assert.equal(h.doc.activeElement.dataset.workflowStep,'stage-0');
 h.choose('view','project');h.tick();h.settle();press('End');assert.equal(h.doc.activeElement.dataset.workflowProjectId,'project-0');assert.equal(h.doc.activeElement.dataset.workflowReadingHidden,'false');
});
