// Keep the original bitmap and writing order. The reveal path is only a mask;
// the small ink expansion fills its dry grain without drawing a new signature.
export function personalSignatureMarkup(){
 return `<div class="opening-gesture"><svg class="personal-signature" viewBox="892 460 224 198" preserveAspectRatio="none" role="img" aria-label="个人手写签名" focusable="false">
 <defs>
  <filter id="personal-signature-ink" filterUnits="userSpaceOnUse" x="892" y="460" width="224" height="198" color-interpolation-filters="sRGB">
   <feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 .34 1.144 .116 0 -.05" result="ink"/>
   <feMorphology in="ink" operator="dilate" radius=".25 .20" result="filled-ink"/>
   <feGaussianBlur in="filled-ink" stdDeviation=".18" result="soft-ink"/>
   <feComponentTransfer in="soft-ink" result="marker-ink"><feFuncA type="linear" slope="1.45" intercept="-.035"/></feComponentTransfer>
   <feFlood flood-color="currentColor" result="colour"/>
   <feComposite in="colour" in2="marker-ink" operator="in"/>
  </filter>
  <mask id="personal-signature-reveal" maskUnits="userSpaceOnUse" x="892" y="460" width="224" height="198">
   <path class="personal-signature-trace" pathLength="1" d="M1101 555 C1072 540 1029 526 985 513 C947 502 921 509 908 522 C895 537 922 532 950 519 C975 507 1003 492 1014 490 C1021 488 1003 513 993 524 C981 538 1004 526 1030 511 C1056 496 1083 476 1100 472 C1112 466 1098 486 1079 505 C1047 540 1008 583 950 645" fill="none" stroke="white" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
  </mask>
 </defs>
 <g mask="url(#personal-signature-reveal)"><image href="./assets/personal-signature-source-v1.jpeg" x="0" y="0" width="2048" height="1535" filter="url(#personal-signature-ink)"/></g>
 </svg></div>`;
}
