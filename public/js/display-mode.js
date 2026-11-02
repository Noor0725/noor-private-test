export const DISPLAY_MODE_KEY='noor.display-mode.v1';
export function readDisplayMode(){return 'dynamic';}
export function saveDisplayMode(value){if(value!=='dynamic')throw Error('展示站仅提供动态版');return value;}
export function navigateDisplayMode(value,hash){if(value!=='dynamic')throw Error('展示站仅提供动态版');if(hash)location.hash=hash;}
export function displayModeSetting(){return `<div class="setting-row"><strong>显示方式</strong><span>动态展示版</span></div>`;}
export function mountDisplayMode(){document.documentElement.dataset.displayMode='dynamic';}
