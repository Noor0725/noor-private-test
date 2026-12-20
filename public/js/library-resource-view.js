import {escapeHtml as e} from './markup.js';
import {libraryResource,promptFields,resourceHref} from './library-resources.js';
import {renderNightMarkdown} from './night-markdown.js';
import {hasChecks} from './library-checks.js';
import {exampleName,libraryExample} from './library-examples.js';

const related={
  'sop-order':['sop-intake','sop-brief','sop-sample','sop-report','sop-writing','sop-teacher','sop-ppt','sop-defense','sop-revision','sop-handoff'],
  'sop-intake':['prompt-brief','prompt-plan','sop-brief'],
  'sop-brief':['prompt-brief','prompt-plan','sop-sample'],
  'sop-sample':['prompt-ppt-sample','sop-revision','prompt-check','sop-handoff'],
  'sop-revision':['prompt-read','prompt-paper','prompt-comment','prompt-length','prompt-check','sop-handoff'],
  'sop-writing':['prompt-read','prompt-analysis','prompt-empirical','prompt-literature','sop-teacher','prompt-teaching','prompt-chapter','sop-sources','prompt-length','format-styles'],
  'sop-sources':['prompt-opening','format-forms','prompt-read','prompt-review','prompt-replace','sop-integrity'],
  'sop-report':['prompt-report','prompt-short','prompt-length','prompt-speech','format-styles','sop-handoff'],
  'sop-integrity':['prompt-verify','prompt-replace','sop-revision','format-preflight'],
  'sop-teacher':['prompt-teaching','format-forms','format-figures','sop-integrity','prompt-comment','format-preflight'],
  'sop-course':['prompt-course','sop-ppt','prompt-ppt-reference','prompt-ppt-plan','prompt-ppt-build','prompt-video','sop-ppt-check'],
  'prompt-lesson':['prompt-ppt-plan','prompt-ppt-reference','sop-ppt','sop-ppt-check'],
  'prompt-course':['sop-course','sop-ppt','prompt-ppt-reference','prompt-ppt-plan','prompt-ppt-build','prompt-video','sop-ppt-check'],
  'prompt-ppt-reference':['sop-ppt','prompt-ppt-plan','prompt-ppt-sample','prompt-ppt-build','prompt-ppt-check'],
  'prompt-video':['sop-course','prompt-course','sop-handoff'],
  'sop-ppt':['sop-course','sop-defense','sop-proposal','sop-pitch','sop-sample','sop-revision','sop-handoff'],
  'sop-proposal':['sop-ppt','prompt-proposal','prompt-ppt-sample','format-charts','prompt-ppt-rehearse','sop-ppt-check'],
  'sop-pitch':['sop-ppt','prompt-pitch','prompt-ppt-sample','format-slides','prompt-ppt-rehearse','sop-ppt-check'],
  'sop-ppt-check':['sop-ppt','prompt-ppt-check','format-charts','format-show','sop-handoff'],
  'format-slides':['sop-ppt','prompt-ppt-sample','format-charts','format-show','sop-ppt-check'],
  'format-charts':['prompt-ppt-chart','sop-defense','format-slides','format-show','sop-ppt-check'],
  'format-show':['prompt-ppt-rehearse','sop-ppt','sop-ppt-check'],
  'prompt-ppt-brief':['sop-ppt','prompt-ppt-plan','prompt-proposal','prompt-pitch','prompt-defense'],
  'prompt-ppt-plan':['sop-ppt','prompt-ppt-reference','prompt-ppt-sample','format-slides','prompt-ppt-chart'],
  'prompt-pitch':['sop-pitch','sop-ppt','prompt-ppt-plan','prompt-ppt-sample','prompt-ppt-rehearse','sop-ppt-check'],
  'prompt-proposal':['sop-proposal','sop-ppt','prompt-ppt-plan','prompt-ppt-sample','prompt-ppt-rehearse','sop-ppt-check'],
  'prompt-ppt-sample':['sop-ppt','format-slides','prompt-ppt-chart','prompt-ppt-build'],
  'prompt-ppt-build':['sop-ppt','format-slides','format-charts','prompt-ppt-rehearse','sop-ppt-check'],
  'prompt-ppt-chart':['format-charts','sop-ppt','prompt-ppt-build','prompt-ppt-check'],
  'prompt-ppt-rehearse':['format-show','sop-ppt','prompt-ppt-check','sop-ppt-check'],
  'prompt-ppt-check':['sop-ppt-check','sop-ppt','sop-handoff'],
  'sop-defense':['prompt-defense','sop-ppt','format-charts','format-show','sop-ppt-check','format-figures','sop-sample','sop-handoff'],
  'sop-handoff':['sop-ppt-check','format-preflight','prompt-check'],
  'format-styles':['format-simple','format-bilingual','format-toc','format-forms','prompt-format','format-preflight'],
  'format-simple':['format-styles','format-forms','format-toc','format-figures','format-preflight'],
  'format-bilingual':['format-styles','format-toc','format-figures','format-preflight'],
  'format-forms':['sop-sources','prompt-opening','format-styles','format-preflight'],
  'format-toc':['format-figures','format-preflight'],
  'format-figures':['format-preflight','prompt-format'],
  'format-preflight':['prompt-format','prompt-check'],
  'prompt-brief':['sop-order','prompt-plan','sop-brief'],
  'prompt-plan':['sop-intake','sop-brief','sop-sample'],
  'prompt-read':['sop-writing','prompt-review','prompt-paper','prompt-comment','prompt-report'],
  'prompt-verify':['sop-integrity','sop-sources','prompt-replace'],
  'prompt-comment':['sop-revision','prompt-paper','prompt-length','prompt-check'],
  'prompt-analysis':['prompt-chapter','sop-sources'],
  'prompt-empirical':['prompt-chapter','format-figures'],
  'prompt-literature':['prompt-chapter','sop-sources'],
  'prompt-paper':['sop-revision','prompt-read','prompt-comment','sop-writing','prompt-check'],
  'prompt-teaching':['sop-teacher','sop-writing','format-figures','prompt-format'],
  'prompt-short':['prompt-speech','prompt-report','prompt-length'],
  'prompt-speech':['sop-report','prompt-short','prompt-length','prompt-check'],
  'prompt-report':['sop-report','prompt-length','prompt-speech','prompt-check'],
  'prompt-replace':['sop-sources','prompt-review','sop-integrity'],
  'prompt-length':['sop-writing','prompt-chapter','prompt-check'],
  'prompt-check':['sop-handoff','sop-revision'],
  'prompt-opening':['sop-sources','format-forms','prompt-review'],
  'prompt-review':['prompt-replace','sop-sources'],
  'prompt-format':['format-styles','format-toc','format-preflight'],
  'prompt-defense':['sop-defense','sop-ppt','prompt-ppt-sample','prompt-ppt-chart','prompt-ppt-rehearse','sop-ppt-check','format-figures','prompt-check'],
  'prompt-chapter':['prompt-review','prompt-length','prompt-format'],
};

export function resourceButton(item,action,label,css='outline-button'){
  return `<button type="button" class="${css}" data-action="${action}" data-resource="${e(item.id)}">${label}</button>`;
}
export function resourceFormButton(item,css='primary-button'){
  if(item.id==='sop-ppt')return resourceButton(item,'fill-slide-plan','填写逐页单',css);
  if(item.shelf==='prompt')return resourceButton(item,'fill-prompt','填写提示词',css);
  return hasChecks(item.id)?resourceButton(item,'fill-inspection','填写验收单',css):'';
}

const slideSteps={
  '01':[['prompt-ppt-brief','需求核对提示词']],
  '03':[['prompt-ppt-plan','编排页序提示词']],
  '05':[['prompt-ppt-reference','参考母版提示词'],['prompt-ppt-sample','样稿提示词'],['format-slides','母版与字号']],
  '06':[['prompt-ppt-build','全稿提示词'],['prompt-ppt-chart','制图提示词'],['format-charts','图表与底表']],
  '07':[['prompt-ppt-rehearse','讲稿与压时提示词'],['format-show','动画与排练']],
  '08':[['prompt-ppt-check','交付复验提示词'],['sop-ppt-check','放映与交付验收']],
};
function slideStepTools(heading,category){
  const actions=slideSteps[heading.slice(0,2)];
  if(!actions)return '';
  const tools=actions.map(([id,name])=>{
    const target=libraryResource(id);
    if(target.shelf==='prompt')return resourceButton(target,'fill-prompt',name);
    return `<a class="text-link" href="${e(resourceHref(target,category))}">${e(name)} →</a>`;
  });
  return `<div class="button-row library-step-actions" data-reference-text-motion="off">${tools.join('')}</div>`;
}
export function resourceMarkup(item,category){
  const prompt=item.shelf==='prompt';
  const {file,label}=libraryExample(item.id)||{};
  const afterSection=item.id==='sop-ppt'?heading=>slideStepTools(heading,category):undefined;
  const slideLinks=item.shelf==='prompt'&&item.categories.includes('slides')?related['prompt-ppt-reference']:[];
  const links=(related[item.id]||slideLinks).map(libraryResource).filter(next=>next&&(!category||next.categories.includes(category)));
  return `<div class="button-row night-source-actions" data-reference-text-motion="off">
   ${resourceFormButton(item)}
   ${resourceButton(item,'copy-resource',prompt?'复制提示词':'复制正文')}
   <a class="outline-button" download="${e(item.name)}.md" href="data:text/markdown;charset=utf-8,${e(encodeURIComponent(item.content))}">${file?'下载 Markdown':'下载'}</a>
   ${file?`<a class="outline-button" download="${e(exampleName(item))}.${file.split('.').pop()}" href="/assets/library/${file}">${label}</a>`:''}
   ${file?resourceButton(item,'view-example','查看样张'):''}
  </div>
  <div class="night-material-preview" data-resource-body><div class="file-preview">${renderNightMarkdown(item.body,{afterSection})}</div></div>
  ${links.length?`<nav class="button-row library-related" aria-label="关联资料">${links.map(next=>`<a class="text-link" href="${e(resourceHref(next,category))}">${e(next.name)} →</a>`).join('')}</nav>`:''}`;
}

// Use the headings of the rendered reading copy. Section changes are local
// scrolls, so the reader's Back action always returns to the original list.
export function resourceContents(detail){
  const headings=Array.from(detail?.querySelectorAll('[data-resource-body] .night-document h4')||[]);
  if(headings.length<3)return '';
  const targets=[detail.querySelector('.night-material-heading h3'),...headings,detail.querySelector('.library-related')].filter(Boolean);
  const options=targets.map((node,index)=>{
    const label=index===0?'回到文首':node.getAttribute('aria-label')||node.textContent;
    node.tabIndex=-1;
    node.setAttribute('data-reading-target','');
    return `<option value="${index}">${e(label)}</option>`;
  });
  return `<label class="library-contents">章节<span aria-hidden="true">▾</span><select aria-label="跳转章节" data-reading-jump>
    <option value="" disabled selected>跳转章节</option>${options.join('')}
  </select></label>`;
}

export function jumpToSection(select){
  const target=select.closest('#detail-page')?.querySelectorAll('[data-reading-target]')[select.selectedIndex-1];
  select.selectedIndex=0;
  if(!target)return;
  target.focus({preventScroll:true});
  target.scrollIntoView({block:'start',behavior:'instant'});
}

export function promptForm(item){
  const fields=promptFields(item).map((label,i)=>`<label>${e(label)}<textarea name="v${i}" rows="2"></textarea></label>`);
  return `<form class="order-form" id="library-prompt" data-resource="${e(item.id)}" data-ephemeral data-reference-text-motion="off" autocomplete="off">
    ${fields.join('')}
    <label>完整提示词<textarea name="result" readonly rows="9">${e(item.body)}</textarea></label>
    <div class="button-row">${resourceButton(item,'copy-prompt','复制提示词','primary-button')}</div>
  </form>`;
}
