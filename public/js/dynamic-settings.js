import {displayModeSetting} from './display-mode.js';
import {chapterVideoSettingsMarkup} from './chapter-video.js';
import {renderThemeEditor,themeStatus} from './theme-editor.js';
export function dynamicAppearance(d){
 return `<h3>外观显示</h3><div class="dynamic-setting-cards">
 <section class="dynamic-setting-card" aria-label="显示方式">${displayModeSetting()}<label class="setting-row"><span>显示密度</span><select id="density"><option value="standard" ${d.preferences.density==='standard'?'selected':''}>标准</option><option value="compact" ${d.preferences.density==='compact'?'selected':''}>紧凑</option></select></label></section>
 <section class="dynamic-setting-card" aria-label="网页指针"><div class="setting-row cursor-setting"><div class="cursor-copy"><label for="cursor-style"><strong>网页指针</strong></label><p id="cursor-description">保留原漩涡指针，仅在本网页使用。</p><div class="cursor-preview"><img src="./assets/cursors/locked-vortex.png" width="56" height="48" alt="原漩涡指针"></div><p id="cursor-status" role="status">当前为系统指针。</p></div><div class="cursor-controls"><select id="cursor-style" aria-describedby="cursor-description cursor-status"><option value="system">系统指针</option><option value="silver">原图动态漩涡</option></select><button type="button" class="outline-button" id="cursor-reset">恢复系统指针</button></div></div></section>
 <section class="dynamic-setting-card" aria-label="动态与播放"><label class="setting-row"><span><strong>减少动态效果</strong><small>关闭动画与平滑滚动</small></span><input id="reduced-motion" type="checkbox" ${d.preferences.reducedMotion?'checked':''}></label>${chapterVideoSettingsMarkup()}</section>
 </div><details class="dynamic-advanced-settings"><summary>高级：自定义单章静态风格</summary>${renderThemeEditor()}</details><p class="subtle dynamic-theme-feedback" role="status">${themeStatus()}</p><p class="subtle">英文与数字沿用 Cosmic Solace Regular，中文保留系统字体。文件保持原色。</p>`;
}
