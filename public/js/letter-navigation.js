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
 try{
  const time=Number(sessionStorage.getItem('noor.letter-arrival'));sessionStorage.removeItem('noor.letter-arrival');
  if(time&&Math.abs(Date.now()-time)<8000)root.dataset.letterArrival='';
 }catch{}
 doc.defaultView.addEventListener('pageshow',()=>{delete root.dataset.letterLeave;});
 const back=doc.getElementById('back-link');
 back.addEventListener('click',e=>{
  if(e.defaultPrevented||e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  e.preventDefault();navigateLetter(doc,back.href);
 });
}
