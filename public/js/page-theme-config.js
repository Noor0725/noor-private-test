// Approved page-to-theme mapping. Nested routes inherit their page's theme.
const pages = {
  overview: {id:'paradise', name:'云端乐土', label:'总览'},
  projects: {id:'black', name:'废土', label:'项目'},
  workflows: {id:'black', name:'废土', label:'工作流'},
  activity: {id:'still-light', name:'静光', label:'活动记录'},
  artifacts: {id:'black', name:'废土', label:'项目产物'},
  library: {id:'revelation', name:'启示路 · 黑白书页', label:'资料库'},
  agents: {id:'still-light', name:'静光', label:'智能体'},
  settings: {id:'rose', name:'I AM GLORIA 2.0', label:'设置'}
};
export const CHAPTER_COUNT=String(Object.keys(pages).filter(id=>id!=='settings').length).padStart(2,'0');
export const PAGE_THEMES = Object.freeze(Object.fromEntries(
  Object.entries(pages).map(([route, page], index) => [route, {
    ...page, chapter: route==='settings' ? null : String(index + 1).padStart(2, '0')
  }])
));
export function themeForRoute(route='overview') {
  const section=String(route).replace(/^#?\/?/,'').split(/[/?]/)[0];
  return PAGE_THEMES[section] || PAGE_THEMES.overview;
}

// Available original artwork; route defaults remain separate from personal choices.
export const THEME_STYLES = Object.freeze({
 black: {name:'废土 · 黑色'},
 paradise: {name:'云端乐土'},
 rose: {name:'I AM GLORIA 2.0 · 玫红'},
 freedom: {name:'橙蓝荒原',spare:true},
 'next-era': {name:'下个时代',spare:true},
 'still-light': {name:'静光'},
 revelation: {name:'启示路 · 黑白书页'}
});
