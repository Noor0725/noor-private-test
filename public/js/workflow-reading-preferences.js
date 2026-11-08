// Presentation preferences only. Project records and the six real stage links
// stay in the DOM; neither project data nor the current page enters storage.
export const WORKFLOW_READING_STORAGE_KEY='noor.workflow-reading.v1';
const defaults=Object.freeze({view:'project',density:'comfortable',pageSize:6});
const sessions=new WeakMap(),mounts=new WeakMap();
// Keep all-project groups within the same reading camera on shorter laptops.
// Reserve space for navigation, headings, row gaps and the downward turn.
export const workflowPageCapacity=height=>Math.max(1,Math.floor((height-330)/78));
const normalize=value=>({
 view:value?.view==='project'?'project':'all',
 density:value?.density==='compact'?'compact':'comfortable',
 pageSize:[4,6,10,'all'].includes(value?.pageSize)?value.pageSize:6
});

export function mountWorkflowReadingPreferences(chapter,{onChange=()=>{}}={}){
 const lane=chapter?.querySelector('[data-reference-workflow]');
 const doc=chapter?.ownerDocument,win=doc?.defaultView;
 if(!lane||!doc||!win)return()=>{};
 if(lane.dataset.workflowLayout==='projects'){
  lane.dataset.workflowReadingCount='1';
  const toggle=event=>{
   const button=event.target.closest('[data-workflow-expand]');
   if(!button||!lane.contains(button))return;
   const card=button.closest('.workflow-project-card');
   const open=card.dataset.expanded!=='true';
   card.dataset.expanded=String(open);button.setAttribute('aria-expanded',String(open));
   button.textContent=open?'收起步骤':'展开 6 个步骤';
   card.querySelector('.workflow-project-steps').inert=!open;
  };
  lane.addEventListener('click',toggle);return()=>lane.removeEventListener('click',toggle);
 }
 mounts.get(chapter)?.();
 const viewport=lane.querySelector('.reference-workflow-viewport');
 const wide=win.matchMedia('(min-width: 768px)');
 const remembered=sessions.get(chapter);
 let preferences=normalize(remembered?.preferences||defaults),page=remembered?.page||0;
 let previousSelection=remembered?.selection,dead=false,storageDenied=false;
 try{const value=win.localStorage.getItem(WORKFLOW_READING_STORAGE_KEY);if(value!==null)preferences=normalize(JSON.parse(value));}catch(error){storageDenied=error?.name!=='SyntaxError';}
 const originals=new Map(),laneOriginals=new Map();
 const setLane=(key,value)=>{if(!laneOriginals.has(key))laneOriginals.set(key,lane.dataset[key]);lane.dataset[key]=String(value);};
 const element=(tag,className,text)=>{const node=doc.createElement(tag);if(className)node.className=className;if(text)node.textContent=text;return node;};
 const bar=element('section','workflow-reading-preferences');
 bar.setAttribute('aria-label','调整工作流布局');
 const groups=element('div','workflow-reading-options'),controls=[];
 const definitions=[
  ['view','项目范围',[['project','当前项目'],['all','全部项目']]]
 ];
 for(const [key,label,choices] of definitions){
  const group=element('div','workflow-reading-group');group.setAttribute('role','group');group.setAttribute('aria-label',label);
  
  for(const [value,text] of choices){
   const button=element('button','',text);button.type='button';button.dataset.workflowReadingPreference=key;button.dataset.workflowReadingValue=String(value);
   button.setAttribute('aria-label',`${label}：${text}`);if(viewport?.id)button.setAttribute('aria-controls',viewport.id);
   controls.push(button);group.append(button);
  }
  groups.append(group);
 }
 const navigation=element('div','workflow-reading-pagination');navigation.setAttribute('role','group');navigation.setAttribute('aria-label','浏览项目分组');
 const previous=element('button','','上一组'),next=element('button','','下一组');
 previous.type=next.type='button';previous.dataset.workflowReadingPage='previous';next.dataset.workflowReadingPage='next';
 previous.setAttribute('aria-label','上一组项目');next.setAttribute('aria-label','下一组项目');
 if(viewport?.id){previous.setAttribute('aria-controls',viewport.id);next.setAttribute('aria-controls',viewport.id);}
 const count=element('span','workflow-reading-count');count.setAttribute('role','status');count.setAttribute('aria-live','polite');count.setAttribute('aria-atomic','true');
 navigation.append(previous,count,next);navigation.hidden=true;
 const storageNote=element('p','workflow-reading-storage-note');storageNote.setAttribute('role','status');
 bar.append(groups,navigation,storageNote);
 const sticky=lane.querySelector('.reference-workflow-sticky');
 if(sticky?.prepend)sticky.prepend(bar);else lane.before(bar);

 function records(){
  const cells=[...lane.querySelectorAll('[data-workflow-step][data-workflow-project-id]')];
  const ids=[...new Set(cells.map(node=>node.dataset.workflowProjectId).filter(Boolean))];
  const labels=[...lane.querySelectorAll('.reference-workflow-row-label')];
  const rows=[...cells.map(node=>({node,id:node.dataset.workflowProjectId})),...labels.map((node,index)=>({node,id:node.dataset.workflowProjectId||ids[index]}))];
  const selected=cells.find(node=>node.dataset.workflowSelected==='true')?.dataset.workflowProjectId
   ||rows.find(({node})=>node.dataset.workflowSelected==='true')?.id
   ||chapter.querySelector('[data-workflow-project][aria-current="true"]')?.dataset.workflowProject;
  return{cells,ids,rows,selection:ids.includes(selected)?selected:ids[0]};
 }
 const sizeFor=total=>Math.min(preferences.pageSize==='all'?Math.max(1,total):preferences.pageSize,workflowPageCapacity(win.innerHeight));
 function save(){
  try{win.localStorage.setItem(WORKFLOW_READING_STORAGE_KEY,JSON.stringify(preferences));storageDenied=false;}catch{storageDenied=true;}
 }
 function paint({selectPage=false}={}){
  if(dead)return;
  const {cells,ids,rows,selection}=records(),desktop=wide.matches,size=sizeFor(ids.length);
  if(selectPage||selection!==previousSelection){page=Math.floor(Math.max(0,ids.indexOf(selection))/size);previousSelection=selection;}
  const pages=Math.max(1,Math.ceil(ids.length/size));page=Math.max(0,Math.min(page,pages-1));
  const visibleIds=!desktop?ids:preferences.view==='project'?(selection?[selection]:[]):ids.slice(page*size,(page+1)*size);
  const visible=new Set(visibleIds),focused=doc.activeElement;
  for(const {node,id} of rows){
   if(!originals.has(node))originals.set(node,node.dataset.workflowReadingHidden);
   node.dataset.workflowReadingHidden=String(desktop&&!visible.has(id));
  }
  setLane('workflowReadingDensity',preferences.density);setLane('workflowReadingView',preferences.view);
  setLane('workflowReadingCount',visibleIds.length);setLane('workflowReadingTotal',ids.length);setLane('workflowReadingDesktop',desktop);
  for(const button of controls){
   const key=button.dataset.workflowReadingPreference;
   button.setAttribute('aria-pressed',String(String(preferences[key])===button.dataset.workflowReadingValue));
   button.disabled=key==='pageSize'&&preferences.view==='project';
  }
  navigation.hidden=preferences.view==='project'||pages<=1;
  previous.disabled=preferences.view==='project'||page===0||!ids.length;
  next.disabled=preferences.view==='project'||page>=pages-1||!ids.length;
  const text=!ids.length?'暂无项目':preferences.view==='project'?`当前项目 · 第 ${ids.indexOf(selection)+1} / ${ids.length} 项`:`项目 ${page*size+1}–${Math.min((page+1)*size,ids.length)} / ${ids.length}`;
  if(count.textContent!==text)count.textContent=text;
  storageNote.hidden=!storageDenied;
  if(storageDenied)storageNote.textContent='浏览器未允许保存，调整在本次打开中有效。';
  // A breakpoint or externally changed selection must not strand keyboard
  // focus inside a hidden control or project row.
  if(!desktop&&bar.contains(focused))viewport?.focus({preventScroll:true});
  else if(desktop&&cells.includes(focused)&&!visible.has(focused.dataset.workflowProjectId)){
   (cells.find(node=>visible.has(node.dataset.workflowProjectId)&&node.dataset.workflowStep===focused.dataset.workflowStep)||viewport)?.focus({preventScroll:true});
  }
  sessions.set(chapter,{preferences:{...preferences},page,selection});
  onChange({...preferences,page,total:ids.length,visibleCount:visibleIds.length,visibleIds:[...visibleIds],desktop});
 }
 function click(event){
  if(!wide.matches)return;
  const button=event.target.closest('[data-workflow-reading-preference], [data-workflow-reading-page]');
  if(!button||!bar.contains(button)||button.disabled)return;
  const key=button.dataset.workflowReadingPreference;
  if(key){
   const raw=button.dataset.workflowReadingValue,value=key==='pageSize'&&raw!=='all'?Number(raw):raw;
   if(preferences[key]===value)return;
   const oldStart=page*sizeFor(records().ids.length);
   preferences=normalize({...preferences,[key]:value});
   if(key==='pageSize')page=Math.floor(oldStart/sizeFor(records().ids.length));
   save();paint({selectPage:key==='view'});
  }else{page+=button.dataset.workflowReadingPage==='next'?1:-1;paint();}
 }
 const resize=()=>paint();
 const observer=win.MutationObserver?new win.MutationObserver(records=>{
  if(records?.length&&records.every(record=>bar.contains(record.target)))return;
  paint();
 }):null;
 observer?.observe(lane,{subtree:true,childList:true,attributes:true,attributeFilter:['data-workflow-selected','data-workflow-project-id']});
 bar.addEventListener('click',click);wide.addEventListener('change',resize);win.addEventListener('resize',resize,{passive:true});
 function dispose(){
  if(dead)return;dead=true;observer?.disconnect();bar.removeEventListener('click',click);wide.removeEventListener('change',resize);win.removeEventListener('resize',resize);
  for(const [node,value] of originals){if(value===undefined)delete node.dataset.workflowReadingHidden;else node.dataset.workflowReadingHidden=value;}
  for(const [key,value] of laneOriginals){if(value===undefined)delete lane.dataset[key];else lane.dataset[key]=value;}
  bar.remove();if(mounts.get(chapter)===dispose)mounts.delete(chapter);
 }
 mounts.set(chapter,dispose);paint();return dispose;
}
