// Approved page-to-theme mapping. Nested routes inherit their page's theme.
export const PAGE_THEMES = Object.freeze({
  overview: {id:'paradise', name:'云端乐土', label:'总览', chapter:'01'},
  projects: {id:'black', name:'废土', label:'项目', chapter:'02'},
  approvals: {id:'black', name:'废土', label:'待我审批', chapter:'03'},
  artifacts: {id:'black', name:'废土', label:'项目产物', chapter:'04'},
  workflows: {id:'black', name:'废土', label:'工作流', chapter:'05'},
  library: {id:'revelation', name:'启示路 · 黑白书页', label:'资料库', chapter:'06'},
  agents: {id:'still-light', name:'静光', label:'智能体', chapter:'07'},
  activity: {id:'still-light', name:'静光', label:'活动记录', chapter:'08'},
  settings: {id:'rose', name:'I AM GLORIA 2.0', label:'设置', chapter:'09'}
});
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
