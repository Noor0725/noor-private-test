// Page-memory drafts only: no account content or credentials in browser storage.
export function createDraftStore(){
 const entries=new Map();
 const key=(formId,identity={})=>formId+JSON.stringify(Object.entries(identity).filter(([k])=>k!=='submitting').sort());
 return {save(formId,identity,fields){entries.set(key(formId,identity),structuredClone(fields));},read(formId,identity){const value=entries.get(key(formId,identity));return value?structuredClone(value):null;},remove(formId,identity){entries.delete(key(formId,identity));},clear(){entries.clear();},get size(){return entries.size;}};
}
