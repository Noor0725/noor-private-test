const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function shortIdentifier(value){const text=String(value??'');return text.length>20?text.slice(0,8)+'...'+text.slice(-6):text;}
export function identifierMarkup(value,display=shortIdentifier(value),label='任务标识'){
 const text=String(value??'');
 return `<span class="identifier-copy"><button type="button" data-copy-identifier="${escape(text)}" aria-label="复制完整${escape(label)}：${escape(text)}" title="复制完整标识">${escape(display)}</button><span class="identifier-copy-status" role="status" aria-live="polite"></span></span>`;
}
export function mountIdentifierCopy(root,clipboard=globalThis.navigator?.clipboard){
 let disposed=false;
 const copy=async event=>{
  const button=event.target.closest?.('[data-copy-identifier]');if(!button||!root.contains(button))return;
  event.preventDefault();event.stopPropagation();if(button.disabled)return;
  const status=button.parentElement.querySelector('.identifier-copy-status');button.disabled=true;status.textContent='';
  try{if(!clipboard?.writeText)throw Error('unavailable');await clipboard.writeText(button.dataset.copyIdentifier);if(!disposed)status.textContent='已复制完整标识';}
  catch{if(!disposed)status.textContent='复制失败，请重试';}
  finally{if(!disposed)button.disabled=false;}
 };
 root.addEventListener('click',copy);
 return()=>{disposed=true;root.removeEventListener('click',copy);};
}
