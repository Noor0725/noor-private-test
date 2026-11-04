// Route links keep native browser semantics (copy URL, modifiers, new tab).
// data-noor-route lets the dynamic chapter navigator enhance ordinary clicks.
export function internalActionMarkup(html){
 return html.replace(/<a\b([^>]*?)>([\s\S]*?)<\/a>/gi,(whole,attrs,body)=>{
  const href=/\bhref=(['"])(#\/[^'"]*)\1/i.exec(attrs);
  if(!href||/\bdownload(?:\s|=|$)|\bdata-noor-route=/i.test(attrs))return whole;
  return `<a${attrs} data-noor-route=${href[1]}${href[2]}${href[1]}>${body}</a>`;
 }).replace(/<button\b([^>]*?)>([\s\S]*?)<\/button>/gi,(whole,attrs,body)=>{
  const route=/\bdata-noor-route=(['"])(#\/[^'"]*)\1/i.exec(attrs);
  if(!route||/\bdisabled(?:\s|=|$)/i.test(attrs))return whole;
  return `<a${attrs.replace(/\s+type=(['"])[^'"]*\1/i,'')} href=${route[1]}${route[2]}${route[1]}>${body}</a>`;
 });
}
export function convertInternalAnchors(root){
 for(const a of root.querySelectorAll('a[href^="#/"]:not([download])')){
  a.dataset.noorRoute=a.getAttribute('href');
 }
}
