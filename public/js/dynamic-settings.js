import {displayModeSetting,publicDynamicOnly} from './display-mode.js';
import {chapterVideoSettingsMarkup} from './chapter-video.js';
const help=(id,text)=>`<details class="setting-help"><summary aria-label="${id}说明" title="${id}说明">?</summary><div class="setting-help-content" role="note">${text}</div></details>`;
const pills=(id,label,choices,current)=>`<fieldset class="setting-pills"><legend>${label}</legend><div>${choices.map(([value,text])=>`<label><input type="radio" name="${id}-choice" data-setting-choice="${id}" value="${value}" ${String(current)===value?'checked':''}><span>${text}</span></label>`).join('')}</div></fieldset>`;
export function dynamicAppearance(d){
 const video=chapterVideoSettingsMarkup().replace('<p>仅本浏览器保存。影像可见时静音播放，离开画面即暂停。点击画面或用回车、空格播放与暂停。</p>','');
 const mode=displayModeSetting(),only=publicDynamicOnly(),displayTitle=only?'显示密度':'显示方式';
 return `<h3>外观显示</h3><div class="dynamic-setting-cards refined-setting-cards">
 <section class="dynamic-setting-card" aria-label="${displayTitle}">${help(displayTitle,only?'调整排列疏密，不影响动效设置。':'动态画布与静态工作台共用相同内容。切换会保留当前页面；显示密度和动态效果可独立选择。')}<h4>${displayTitle}</h4><p class="setting-caption">按你的阅读节奏。</p>${mode}<select id="density" hidden aria-hidden="true" tabindex="-1"><option value="standard" ${d.preferences.density==='standard'?'selected':''}>标准</option><option value="compact" ${d.preferences.density==='compact'?'selected':''}>紧凑</option></select>${pills('density','显示密度',[['standard','标准'],['compact','紧凑']],d.preferences.density)}</section>
 <section class="dynamic-setting-card" aria-label="网页指针">${help('网页指针','仅影响本网页，偏好保存在当前浏览器。漩涡指针用于桌面鼠标；触屏或开启减少动态效果时使用系统指针。')}<h4>网页指针</h4><p class="setting-caption" id="cursor-description">两款漩涡沿用同一套动效，可随时切换。</p><p id="cursor-status" role="status">正在载入指针配色；准备完成前使用系统指针。</p><select id="cursor-style" hidden aria-hidden="true" tabindex="-1"><option value="color" selected>低饱和彩色（默认）</option><option value="champagne">冷银 × 香槟金</option><option value="system">系统指针</option></select>${pills('cursor-style','指针样式',[['color','低饱和彩色'],['champagne','冷银 × 香槟金'],['system','系统']],'color')}</section>
 <section class="dynamic-setting-card" aria-label="动态与播放">${help('动态与播放','减少动态效果关闭视差、漂浮、旋转文字环和动画转场，同时尊重系统设置。影像可见时静音播放，离开即暂停；点击画面或按回车、空格可暂停。播放偏好仅保存在此浏览器。')}<h4>动态与播放</h4><p class="setting-caption">保留画面，自选动静。</p><input id="reduced-motion" type="checkbox" hidden aria-hidden="true" tabindex="-1" ${d.preferences.reducedMotion?'checked':''}>${video}${pills('reduced-motion','减少动态效果',[['false','关闭'],['true','开启']],d.preferences.reducedMotion)}</section>
 </div>`;
}
