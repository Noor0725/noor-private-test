import {legacyApprovalLetter} from './project-handoff.js';
// In-app chapter controls are buttons; external links keep native browser semantics.
export function internalActionMarkup(html){return html.replace(/<a\b([^>]*?)>([\s\S]*?)<\/a>/gi,(whole,attrs,body)=>{
 const href=/\bhref=(['"])(#\/[^'"]*)\1/i.exec(attrs);if(!href||/\bdownload(?:\s|=|$)/i.test(attrs))return whole;
 const letter=legacyApprovalLetter(href[2].replaceAll('&amp;','&'));
 if(letter)return whole.replace(href[0],`href="${letter.replaceAll('&','&amp;')}"`);
 return `<button type="button"${attrs.replace(href[0],'').replace(/\s+data-noor-route=(['"])[^'"]*\1/i,'')} data-noor-route="${href[2]}">${body}</button>`;
});}
export function convertInternalAnchors(root){for(const a of root.querySelectorAll('a[href^="#/"]:not([download])')){const letter=legacyApprovalLetter(a.getAttribute('href'));if(letter){a.setAttribute('href',letter);continue;}const b=a.ownerDocument.createElement('button');for(const attr of a.attributes)if(attr.name!=='href')b.setAttribute(attr.name,attr.value);b.type='button';b.dataset.noorRoute=a.getAttribute('href');b.innerHTML=a.innerHTML;a.replaceWith(b);}}
