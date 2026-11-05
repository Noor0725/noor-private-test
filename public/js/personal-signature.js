// Display the original bitmap ink. This path is only a moving reveal mask;
// it never replaces or redraws the user's handwriting.
export function personalSignatureMarkup(){
 return `<svg class="personal-signature" viewBox="892 460 224 198" role="img" aria-label="个人手写签名" focusable="false">
 <defs>
  <filter id="personal-signature-ink" filterUnits="userSpaceOnUse" x="892" y="460" width="224" height="198" color-interpolation-filters="sRGB">
   <feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 .34 1.144 .116 0 -.05" result="ink"/>
   <feFlood flood-color="currentColor" result="colour"/>
   <feComposite in="colour" in2="ink" operator="in"/>
  </filter>
  <mask id="personal-signature-reveal" maskUnits="userSpaceOnUse" x="892" y="460" width="224" height="198">
   <path class="personal-signature-trace" pathLength="1" d="M1101 555 C1072 540 1029 526 985 513 C947 502 921 509 908 522 C895 537 922 532 950 519 C975 507 1003 492 1014 490 C1021 488 1003 513 993 524 C981 538 1004 526 1030 511 C1056 496 1083 476 1100 472 C1112 466 1098 486 1079 505 C1047 540 1008 583 950 645" fill="none" stroke="white" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
  </mask>
 </defs>
 <g mask="url(#personal-signature-reveal)"><image href="./assets/personal-signature-source-v1.jpeg" x="0" y="0" width="2048" height="1535" filter="url(#personal-signature-ink)"/></g>
 </svg>`;
}

export function mountPersonalSignature(root=document){
 const svg=root.querySelector('.personal-signature');
 if(!svg)return()=>{};
 const doc=svg.ownerDocument||document,win=doc.defaultView;
 if(!win)return()=>{};
 const media=win.matchMedia?.('(prefers-reduced-motion: reduce)');
 let observer=null,preferences=null,disposed=false;
 const reveal=()=>{
  if(disposed)return;
  svg.classList.add('is-written');svg.dataset.signaturePlayed='true';observer?.disconnect();
 };
 const reduced=()=>media?.matches||doc.documentElement.dataset.reducedMotion==='true';
 const sync=()=>{if(reduced())reveal();};
 if(svg.dataset.signaturePlayed==='true'||reduced())reveal();
 else if(win.IntersectionObserver){
  observer=new win.IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting&&e.intersectionRatio>=.6))reveal();},{threshold:[.6]});
  observer.observe(svg);
 }else reveal();
 media?.addEventListener?.('change',sync);
 if(win.MutationObserver){preferences=new win.MutationObserver(sync);preferences.observe(doc.documentElement,{attributes:true,attributeFilter:['data-reduced-motion']});}
 return()=>{disposed=true;observer?.disconnect();preferences?.disconnect();media?.removeEventListener?.('change',sync);};
}
