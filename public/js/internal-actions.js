// Only application routes become actions. Downloads and external URLs keep
// native link behavior; route values remain escaped by the existing renderers.
export function internalActionMarkup(html){
 return html.replace(/<a\b([^>]*?)>([\s\S]*?)<\/a>/gi,(whole,attrs,body)=>{
  const href=/\bhref=(['"])(#\/[^'"]*)\1/i.exec(attrs);
  if(!href||/\bdownload(?:\s|=|$)/i.test(attrs))return whole;
  attrs=attrs.replace(href[0],`data-noor-route=${href[1]}${href[2]}${href[1]}`).replace(/\s+role=['"]listitem['"]/i,'');
  return `<button type="button"${attrs}>${body}</button>`;
 });
}
export function convertInternalAnchors(root){
 for(const a of root.querySelectorAll('a[href^="#/"]:not([download])')){
  const b=root.ownerDocument?.createElement('button')||root.createElement('button');
  for(const attr of a.attributes)if(attr.name!=='href')b.setAttribute(attr.name,attr.value);
  b.type='button';b.dataset.noorRoute=a.getAttribute('href');
  if(b.getAttribute('role')==='listitem')b.removeAttribute('role');
  b.append(...a.childNodes);a.replaceWith(b);
 }
}
