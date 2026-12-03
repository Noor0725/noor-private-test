const originKey='noor.letter-origin.v1';

export function rememberLetterOrigin(doc,destination,source){
 const win=doc.defaultView;
 if(new URL(source,win.location.href).href!==win.location.href)return;
 try{win.sessionStorage.setItem(originKey,JSON.stringify({destination:destination.href,source,at:Date.now()}));}catch{}
}

// Two documents use CSS navigation transitions. Same-document-only engines
// can capture the outgoing page with the imperative API.
export function navigateLetter(doc,href){
 const win=doc.defaultView;
 const follow=()=>win.location.assign(href);
 if(win.matchMedia('(prefers-reduced-motion: reduce)').matches)return follow();
 if(doc.startViewTransition&&'onpageswap' in win)return follow();
 try{win.sessionStorage.setItem('noor.letter-arrival',String(Date.now()));}catch{}
 const fade=()=>{doc.documentElement.dataset.letterLeave='';follow();};
 if(doc.startViewTransition){
  try{const transition=doc.startViewTransition(fade);transition.ready.catch(()=>{});return;}catch{}
 }
 fade();
}

export function installLetterBack(doc){
 const root=doc.documentElement;
 if(root.hasAttribute('data-letter-navigation'))return;
 root.dataset.letterNavigation='';
 const win=doc.defaultView,back=doc.getElementById('back-link');
 try{
  const time=Number(win.sessionStorage.getItem('noor.letter-arrival'));win.sessionStorage.removeItem('noor.letter-arrival');
  if(time&&Math.abs(Date.now()-time)<8000)root.dataset.letterArrival='';
  const saved=JSON.parse(win.sessionStorage.getItem(originKey));
  win.sessionStorage.removeItem(originKey);
  const age=Date.now()-saved?.at;
  const referrer=doc.referrer&&new URL(doc.referrer);
  if(saved?.destination===win.location.href&&age>=0&&age<60000&&referrer?.origin===win.location.origin&&referrer.pathname==='/'){
   win.history.replaceState({...win.history.state,noorLetterSource:saved.source},'');
  }
 }catch{}
 win.addEventListener('pageshow',()=>{delete root.dataset.letterLeave;delete root.dataset.projectReturn;});
 let warmed=false;
 function warm(){
  if(warmed||!new URL(back.href).hash.startsWith('#/projects/'))return;
  warmed=true;
  const resources=doc.querySelector('meta[name="noor-workspace-entry"]')?.content.split(' ')||[];
  for(const href of [back.href,...resources]){
   const hint=doc.createElement('link');hint.rel='prefetch';hint.href=href;doc.head.append(hint);
  }
 }
 back.addEventListener('pointerenter',warm,{passive:true});
 back.addEventListener('focus',warm);
 back.addEventListener('pointerdown',warm,{passive:true});
 back.addEventListener('click',e=>{
  if(e.defaultPrevented||e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  e.preventDefault();
  const to=new URL(back.href);
  const project=to.hash.startsWith('#/projects/');
  if(project)root.dataset.projectReturn='';
  if(win.history.state?.noorLetterSource===to.pathname+to.search+to.hash&&win.history.length>1){
   win.history.back();return;
  }
  if(project)win.location.assign(back.href);
  else navigateLetter(doc,back.href);
 });
}
