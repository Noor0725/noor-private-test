import {businessCategories} from './business-categories.js';
import {procedures} from './library-guides.js';
import {formats} from './library-formats.js';
import {prompts} from './library-prompts.js';

export const resourceShelves = [
  {id:'sop',name:'接单 SOP'},
  {id:'format',name:'文档排版'},
  {id:'prompt',name:'提示词'},
];
const all = businessCategories.map(([key])=>key);
const catalog = {sop:procedures,format:formats,prompt:prompts};
const aliases = 'AI代写最新迭代指令 AI代写指令 代写指令';
export const libraryResources = Object.freeze(resourceShelves.flatMap(({id:shelf,name:label})=>
  catalog[shelf].map(([key,name,applies,keywords,body])=>Object.freeze({
    id:shelf+'-'+key, shelf, label, name, body, categories:applies.length?applies:all,
    keywords:keywords.replace(/AI代写(?: 代写指令)?/,aliases),
    content:'# '+name+'\n\n'+body,
  }))
));
const lookup=new Map(libraryResources.map(item=>[item.id,item]));
export const libraryResource=id=>lookup.get(id);

export function resourceEntries(materials){
  return libraryResources.filter(item=>!materials.has(item.id)).map(resource=>{
    const {id,name,label,shelf,content,categories}=resource;
    const version={id:id+'-v1', label, content, summary:name};
    const material={id,name,type:'text',source:'NOOR',versions:[version],currentVersionId:version.id,resource};
    return {material,version,title:name,categories,projects:new Set(),shelf,format:label,meta:label};
  });
}

const variable=/【([^【】\n]+)】/gu;
export function promptFields(item){
  return item?.shelf==='prompt'?[...new Set(Array.from(item.body.matchAll(variable),m=>m[1]))]:[];
}
export function filledPrompt(item,values){
  const fields=promptFields(item);
  return item.body.replace(variable,(token,name)=>String(values[fields.indexOf(name)]??'').trim()||token);
}

export function resourceHref(item,category){
  const q=new URLSearchParams({view:'files',shelf:item.shelf});
  if(category&&item.categories.includes(category))q.set('category',category);
  q.set('selected',item.id);
  return '#/library?'+q;
}
