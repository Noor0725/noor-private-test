import {PAGE_THEMES,THEME_STYLES,themeForRoute} from './page-theme-config.js';
export const THEME_STORAGE_KEY='noor.page-themes.v1';
export const LEGACY_THEME_KEY='noor.page-themes.v0';
export const defaultThemeMap=()=>Object.fromEntries(Object.entries(PAGE_THEMES).map(([page,theme])=>[page,theme.id]));
const valid=id=>typeof id==='string'&&Object.hasOwn(THEME_STYLES,id);
export function normalizeThemeMap(value){
 const source=value&&typeof value==='object'&&!Array.isArray(value)?value.pages??value.mapping??value:{};
 return Object.fromEntries(Object.entries(PAGE_THEMES).map(([page,theme])=>{
  const raw=Object.hasOwn(source,page)?source[page]:null,id=typeof raw==='object'&&raw?raw.id:raw;
  return [page,valid(id)?id:theme.id];
 }));
}
export class ThemePreferences {
 constructor(storage){this.storage=storage;this.load()}
 load(){
  this.error='';this.preview=false;this.snapshot=null;this.legacySnapshot=null;
  let parsed=null;
  try{if(this.storage){this.snapshot=this.storage.getItem(THEME_STORAGE_KEY);if(this.snapshot===null)this.legacySnapshot=this.storage.getItem(LEGACY_THEME_KEY);const raw=this.snapshot??this.legacySnapshot;if(raw!==null)parsed=JSON.parse(raw);}}
  catch{this.error='无法读取已保存的页面风格，当前使用安全默认值。';}
  this.saved=normalizeThemeMap(parsed);this.draft={...this.saved};
 }
 get dirty(){return JSON.stringify(this.saved)!==JSON.stringify(this.draft)}
 get effective(){return this.preview?this.draft:this.saved}
 set(page,id){if(!Object.hasOwn(PAGE_THEMES,page)||!valid(id))return false;this.draft[page]=id;return true}
 cancel(){this.draft={...this.saved};this.preview=false;this.error=''}
 defaults(){this.draft=defaultThemeMap();this.error=''}
 save(){
  if(!this.storage)throw new Error('本浏览器存储不可用，页面风格尚未保存。');
  try{
   if(this.storage.getItem(THEME_STORAGE_KEY)!==this.snapshot||(this.snapshot===null&&this.storage.getItem(LEGACY_THEME_KEY)!==this.legacySnapshot))throw new Error('conflict');
   const serialized=JSON.stringify({schema:1,pages:normalizeThemeMap(this.draft)});
   this.storage.setItem(THEME_STORAGE_KEY,serialized);this.snapshot=serialized;this.saved={...this.draft};this.preview=false;this.error='';
  }catch(error){throw new Error(error.message==='conflict'?'其他标签页已更新页面风格。请取消编辑后刷新，再重新选择；本次未覆盖。':'本浏览器存储不可用或空间不足，页面风格尚未保存。');}
 }
 theme(route){const base=themeForRoute(route),page=Object.keys(PAGE_THEMES).find(k=>PAGE_THEMES[k]===base),id=this.effective[page];return {...base,id,name:THEME_STYLES[id].name}}
}
let storage=null;try{if(typeof localStorage!=='undefined')storage=localStorage}catch{}
export const themePreferences=new ThemePreferences(storage);
