import {isWorkflowProject} from './project-route.js';
import {captureFileOrigin,isFileDetailRoute} from './file-detail-origin.js';
// A URL describes the workspace being read. Reviews and workflow nodes use a drawer.
export function readRoute(href){
 if(typeof href!=='string'||!href.startsWith('#/'))return null;
 const at=href.indexOf('?'),parts=(at<0?href.slice(2):href.slice(2,at)).split('/');
 if(parts[0]==='projects'&&parts[1]){try{parts[1]=decodeURIComponent(parts[1]);}catch{return null;}}
 return {path:parts,q:new URLSearchParams(at<0?'':href.slice(at+1)),hash:href};
}
export function workflowInspectorRoute(route){return Boolean(route?.path[0]==='workflows'&&(route.q.get('step')||route.q.get('view')==='templates'));}
export function detailPresentation(route){
 if(!route)return 'chapter';
 const {path,q}=route,page=path[0];
 if(isWorkflowProject(route))return 'case';
 if((page==='approvals'&&q.get('selected'))||workflowInspectorRoute(route))return 'inspector';
 if((page==='projects'&&path[1])||(page==='artifacts'&&q.get('selected'))||(page==='library'&&(q.get('selected')||q.get('view')==='files'||(q.get('view')!=='categories'&&['shelf','type','project','q','page'].some(key=>q.get(key)))))||(page==='agents'&&(q.get('agent')||q.get('selected'))))return 'page';
 return 'chapter';
}
export const isInspectorRoute=route=>detailPresentation(route)==='inspector';
export function detailIdentity(route){
 if(isWorkflowProject(route))return 'workflows/'+route.q.get('project');
 if(workflowInspectorRoute(route))return 'workflows';
 if(detailPresentation(route)!=='page')return null;
 const {path,q}=route;
 return path[0]+'/'+(isFileDetailRoute(route)&&q.get('scope')==='library'?'library/':'')+(path[1]||q.get('selected')||q.get('agent')||'files');
}
// Only the long-reading destinations requested for the shared page curtain.
// Versions, tabs and filters within one reading surface remain local updates.
export function readingTransition(from,to,{direction='forward'}={}){
 const reading=route=>['projects','artifacts','library','agents'].includes(route?.path[0])&&detailPresentation(route)==='page';
 if([from,to].every(r=>r?.path[0]==='agents'&&r.q.has('agent')&&!r.q.has('selected')))return null;
 if(!reading(from)&&!reading(to))return null;
 if(reading(from)&&reading(to)&&detailIdentity(from)===detailIdentity(to))return null;
 return direction==='back'||direction==='return'||!reading(to)?'return':'enter';
}
export function parentRoute(route){
 if(isWorkflowProject(route))return '#/workflows';
 const q=new URLSearchParams(route.q),page=route.path[0];
 for(const key of ['selected','version','tab'])q.delete(key);
 if(page==='agents')q.delete('agent');
 if(page==='projects')q.delete('round');
 if(page==='workflows')for(const key of ['step','template','view'])q.delete(key);
 if(page==='library'){
  if(route.q.get('selected'))q.set('view','files');
  else for(const key of ['view','type','project','q','page','shelf'])q.delete(key);
 }
 return '#/'+page+(q.size?'?'+q:'');
}
export function plainRouteClick(event,anchor){
 return event.button===0&&!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey&&!anchor?.hasAttribute?.('download')&&(!anchor?.target||anchor.target==='_self');
}

const projectListKey=id=>'noor.project-list-origin.v1:'+id;
function projectListOrigin(win,id){
 if(!id)return null;
 try{
  const origin=JSON.parse(win.sessionStorage.getItem(projectListKey(id)));
  const route=readRoute(origin?.href);
  if(route?.path.join('/')==='projects'&&origin.projectList?.id===id&&Number.isFinite(origin.projectList.top))return origin;
 }catch{}
 return null;
}

// History owns scroll and parent context, including across reloads. It stores no
// workspace data. Stream DOM and its field drafts stay with the existing view.
export function mountDetailNavigation({doc=document,onNavigate}){
 const win=doc.defaultView,history=win.history;
 let frame=0,scrollFrame=0,lastHash=win.location.hash,pending={href:lastHash,restore:!!history.state?.noorPage};
 let generation=0,settlement=null,settledHref=win.location.hash||'#/overview',lastIndex=history.state?.noorPage?.index??0;
 const originalRestoration=history.scrollRestoration;
 const positions=new Map();
 history.scrollRestoration='manual';
 const href=()=>win.location.hash||'#/overview';
 const current=()=>history.state?.noorPage?.href===href()?history.state.noorPage:null;
 const address=hash=>win.location.pathname+win.location.search+hash;
 const positionKey=entry=>entry.index+'|'+entry.href;
 function focusToken(node){
  if(!node||node===doc.body)return null;
  if(node.id)return {id:node.id};
  const route=node.dataset?.noorRoute||node.getAttribute?.('href');
  if(route)return {route,index:[...doc.querySelectorAll('[data-noor-route],a[href]')].filter(n=>(n.dataset.noorRoute||n.getAttribute('href'))===route).indexOf(node)};
  return null;
 }
 function remember(projectId,fileOrigin,trigger){
  // During a deferred route commit the visible DOM still belongs to the source.
  // Never record that source's scroll/focus against the newly pushed destination.
  if(!fileOrigin&&settledHref!==href()&&(pending||settlement))return current()||{href:href(),index:lastIndex};
  const prior=current(),entry={...prior,href:fileOrigin?.href||href(),index:prior?.index??(fileOrigin?lastIndex:0),scroll:{top:win.scrollY,left:win.scrollX},viewportWidth:win.innerWidth,focus:focusToken(trigger||doc.activeElement)};
  if(fileOrigin)entry.fileReturn=fileOrigin;
  if(typeof projectId==='string'&&readRoute(href())?.path.join('/')==='projects'){
   const section=doc.getElementById('chapter-projects'),home=section?.querySelector('.bt-home');
   if(home){
    const rect=section.getBoundingClientRect();
    entry.projectList={id:projectId,top:rect.top,touch:home.dataset.touchProject===projectId};
    try{win.sessionStorage.setItem(projectListKey(projectId),JSON.stringify({
     href:entry.href,projectList:entry.projectList,viewportWidth:entry.viewportWidth
    }));}catch{}
   }
  }
  const route=readRoute(href()),chapter=route?.path[0];
  if(['agents','library'].includes(chapter)&&detailPresentation(route)==='chapter'){
   const section=doc.getElementById('chapter-'+chapter);
   if(section?.getBoundingClientRect)entry[chapter==='agents'?'agentList':'libraryList']={top:section.getBoundingClientRect().top};
  }
  const seat=trigger?.closest?.('#chapter-agents [data-agent-entry]');
  if(seat?.dataset.agentEntry){
   entry.href='#/agents';
   entry.agentList={seat:seat.dataset.agentEntry,top:seat.getBoundingClientRect().top};
  }
  if(isWorkflowProject(route)&&doc.querySelector('#workflow-case-dialog[open]')){
   entry.workflowCase={top:win.scrollY,width:win.innerWidth,height:win.innerHeight};
  }
  positions.set(positionKey(entry),entry);
  history.replaceState({...history.state,noorPage:entry},'',address(entry.href));return entry;
 }
 function cancelRestoration(){win.cancelAnimationFrame(frame);frame=0;if(settlement){settlement.resolve(false);settlement=null;}}
 function scheduleRestore(next,restore){generation++;cancelRestoration();pending={href:next,restore,generation};}
 function navigate(next,{replace=false,keepPosition=false,direction='forward',chapterReturn,trigger}={}){
  if(next==='#workflows')next='#/workflows';
  if(!readRoute(next))return false;
  if(next===href()){onNavigate({from:href(),to:next,direction:'refresh'});return true;}
  const route=readRoute(next),source=readRoute(href())||readRoute('#/overview');
  const fileOrigin=isFileDetailRoute(route)&&!isFileDetailRoute(source)?captureFileOrigin(doc,source,trigger||doc.activeElement):null;
  const previous=remember(route.path[0]==='projects'&&route.path[1],fileOrigin,trigger),origin=readRoute(previous.href);
  const agentTabs=[origin,route].every(r=>r?.path[0]==='agents'&&r.q.has('agent')&&!r.q.has('selected'));
  const same=agentTabs||detailIdentity(route)&&detailIdentity(route)===detailIdentity(origin);
  const parent=detailIdentity(route)?(same?previous.parent:{href:previous.href,index:previous.index}):null;
  const projectOrigin=direction==='return'&&origin?.path[0]==='projects'?projectListOrigin(win,origin.path[1]):null;
  const entry={href:next,index:previous.index+(replace?0:1),parent,...(keepPosition?{scroll:previous.scroll,viewportWidth:previous.viewportWidth,focus:previous.focus}:{})};
  if(projectOrigin?.href===next)Object.assign(entry,projectOrigin);
  positions.delete(positionKey(entry));
  const state={...history.state,noorPage:entry};delete state.noorInspector;
  history[replace?'replaceState':'pushState'](state,'',address(next));lastHash=win.location.hash;
  lastIndex=entry.index;scheduleRestore(next,keepPosition);onNavigate({from:previous.href,to:next,direction,...(chapterReturn?{chapterReturn}:{})});return true;
 }
 function returnHref(fileFallback){
  const route=readRoute(href()),parent=current()?.parent?.href;
  if(isFileDetailRoute(route))return parent||(fileFallback===undefined?parentRoute(route):fileFallback);
  if(route?.path[0]==='projects'&&route.path[1]){
   if(readRoute(parent)?.path.join('/')==='projects')return parent;
   return projectListOrigin(win,route.path[1])?.href||parentRoute(route);
  }
  return parent||parentRoute(route);
 }
 function back(fileFallback){
  const entry=current(),parent=entry?.parent;
  const to=returnHref(fileFallback);
  if(parent?.href===to&&entry.index>parent.index){history.go(parent.index-entry.index);return;}
  navigate(to,{direction:'return'});
 }
 const click=event=>{
  const anchor=event.target.closest?.('[data-noor-route],a[href]');
  if(!anchor||event.defaultPrevented||!plainRouteClick(event,anchor))return;
  const link=anchor.dataset.noorRoute||anchor.getAttribute('href');
  const next=link?.startsWith('/#/projects/')?link.slice(1):link,route=readRoute(next);
  if(!route)return;
  if(anchor.hasAttribute('data-detail-return')){event.preventDefault();event.stopImmediatePropagation();back(next);return;}
  if(detailPresentation(route)==='page'||(detailPresentation(readRoute(href()))==='page'&&detailPresentation(route)!=='inspector')){
   event.preventDefault();event.stopImmediatePropagation();navigate(next,{trigger:anchor});
  }
 };
 const traversal=()=>{
  if(win.location.hash==='#workflows')history.replaceState(history.state,'',address('#/workflows'));
  // Inspector pushes at the same URL; its own popstate listener owns those.
  if(win.location.hash===lastHash)return;
  const from=lastHash,index=current()?.index??lastIndex,direction=index<lastIndex?'back':'forward';
  const fileReturn=isFileDetailRoute(readRoute(from))&&current()?.fileReturn;
  lastHash=win.location.hash;lastIndex=index;scheduleRestore(href(),true);onNavigate({from,to:href(),direction,...(fileReturn?{fileReturn}:{})});
 };
 const syncContext=()=>{lastHash=win.location.hash;};
 const savePosition=()=>{
  if(scrollFrame||history.state?.noorInspector||pending||settlement)return;
  const at=href();scrollFrame=win.requestAnimationFrame(()=>{
   scrollFrame=0;const entry=current();
   // In-memory snapshots avoid calling history.replaceState on every scroll
   // frame (WebKit rate-limits it). Navigation/pagehide persist the last view.
   if(entry&&href()===at&&!pending&&!settlement&&!history.state?.noorInspector)positions.set(positionKey(entry),{...entry,scroll:{top:win.scrollY,left:win.scrollX},viewportWidth:win.innerWidth,focus:focusToken(doc.activeElement)});
  });
 };
 function afterRender({ready=true,fullPage=false,preserveViewport=false,chapterAnchored=false,immediate=false}={}){
  if(!ready)return Promise.resolve(false);
  if(!pending)return settlement?.promise||Promise.resolve(true);
  const change=pending;pending=null;cancelRestoration();
  if(preserveViewport){settledHref=href();return Promise.resolve(true);}
  const revision=generation;let resolve;
  const promise=new Promise(done=>{resolve=done;});settlement={promise,resolve};
  const apply=()=>{
   frame=0;
   if(revision!==generation||href()!==change.href&&!(change.href===''&&href()==='#/overview')){if(settlement?.promise===promise)settlement=null;resolve(false);return;}
   const entry=change.restore?current():null,saved=entry?(positions.get(positionKey(entry))||entry):null;
   const resized=saved?.viewportWidth!==undefined&&saved.viewportWidth!==win.innerWidth;
   const token=saved?.focus;
   let target=token?.id?doc.getElementById(token.id):token?.route?[...doc.querySelectorAll('[data-noor-route],a[href]')].filter(n=>(n.dataset.noorRoute||n.getAttribute('href'))===token.route)[token.index||0]:null;
   if(!target&&fullPage)target=doc.querySelector('#detail-page-title');
   if(!target&&change.restore)target=doc.getElementById('stream-title-'+readRoute(href()).path[0]);
   if(!chapterAnchored){
    if(resized&&!fullPage){
     const section=readRoute(href()).path[0];
     doc.getElementById('chapter-'+section)?.scrollIntoView({behavior:'instant',block:'start'});
     target=doc.getElementById('stream-title-'+section)||target;
    }else if(resized&&target)target.scrollIntoView({behavior:'instant',block:'center'});
    else if(saved?.scroll)win.scrollTo({...saved.scroll,behavior:'instant'});
    else if(fullPage)win.scrollTo({top:0,left:0,behavior:'instant'});
   }
   // A fast user can already be typing on the frame after switching shelves.
   if(!doc.querySelector('dialog[open]')&&doc.activeElement?.id!=='archive-search')target?.focus({preventScroll:true});
   settledHref=href();if(settlement?.promise===promise)settlement=null;resolve(true);
  };
  if(immediate)apply();else frame=win.requestAnimationFrame(apply);
  return promise;
 }
 if(!current())remember();lastHash=win.location.hash;pending.href=href();
 doc.addEventListener('click',click,true);win.addEventListener('popstate',traversal);win.addEventListener('hashchange',traversal);win.addEventListener('noor:route-context',syncContext);win.addEventListener('scroll',savePosition,{passive:true});win.addEventListener('pagehide',remember);
 return {navigate,back,returnHref,afterRender,remember,dispose(){generation++;cancelRestoration();win.cancelAnimationFrame(scrollFrame);history.scrollRestoration=originalRestoration;doc.removeEventListener('click',click,true);win.removeEventListener('popstate',traversal);win.removeEventListener('hashchange',traversal);win.removeEventListener('noor:route-context',syncContext);win.removeEventListener('scroll',savePosition);win.removeEventListener('pagehide',remember);}};
}
