import {escapeHtml as e} from './markup.js';
import {libraryResource,promptFields,resourceHref} from './library-resources.js';
import {renderNightMarkdown} from './night-markdown.js';

const related={
  'sop-order':['sop-intake','sop-brief','sop-sample','sop-writing','sop-revision','sop-handoff'],
  'sop-intake':['prompt-brief','sop-brief'],
  'sop-brief':['prompt-brief','sop-sample'],
  'sop-sample':['sop-revision','prompt-check'],
  'sop-revision':['prompt-paper','prompt-check'],
  'sop-writing':['prompt-analysis','prompt-empirical','prompt-literature','prompt-teaching','prompt-chapter','sop-sources','prompt-length','format-styles'],
  'sop-sources':['prompt-opening','prompt-review','prompt-replace'],
  'sop-handoff':['format-preflight','prompt-check'],
  'format-styles':['format-simple','format-bilingual','format-toc','prompt-format'],
  'format-simple':['format-toc','format-figures','format-preflight'],
  'format-bilingual':['format-toc','format-figures','format-preflight'],
  'format-toc':['format-figures','format-preflight'],
  'format-figures':['format-preflight','prompt-format'],
  'format-preflight':['prompt-format','prompt-check'],
  'prompt-brief':['sop-order'],
  'prompt-analysis':['prompt-chapter','sop-sources'],
  'prompt-empirical':['prompt-chapter','format-figures'],
  'prompt-literature':['prompt-chapter','sop-sources'],
  'prompt-paper':['sop-revision','sop-writing','prompt-check'],
  'prompt-teaching':['sop-writing','format-figures','prompt-format'],
  'prompt-short':['prompt-speech','prompt-report','prompt-length'],
  'prompt-opening':['sop-sources','prompt-review'],
  'prompt-review':['prompt-replace','sop-sources'],
  'prompt-format':['format-styles','format-toc','format-preflight'],
  'prompt-defense':['format-figures','prompt-check'],
  'prompt-chapter':['prompt-review','prompt-length','prompt-format'],
};

export function resourceButton(item,action,label,css='outline-button'){
  return `<button type="button" class="${css}" data-action="${action}" data-resource="${e(item.id)}">${label}</button>`;
}
export function resourceMarkup(item,category){
  const prompt=item.shelf==='prompt';
  const links=(related[item.id]||[]).map(libraryResource).filter(next=>next&&(!category||next.categories.includes(category)));
  return `<div class="button-row night-source-actions" data-reference-text-motion="off">
   ${prompt?resourceButton(item,'fill-prompt','填写提示词','primary-button'):''}
   ${resourceButton(item,'copy-resource',prompt?'复制提示词':'复制正文')}
   <a class="outline-button" download="${e(item.name)}.md" href="data:text/markdown;charset=utf-8,${e(encodeURIComponent(item.content))}">下载</a>
  </div>
  <div class="night-material-preview"><div class="file-preview">${renderNightMarkdown(item.body)}</div></div>
  ${links.length?`<nav class="button-row library-related" aria-label="关联资料">${links.map(next=>`<a class="text-link" href="${e(resourceHref(next,category))}">${e(next.name)} →</a>`).join('')}</nav>`:''}`;
}

export function promptForm(item){
  const fields=promptFields(item).map((label,i)=>`<label>${e(label)}<textarea name="v${i}" rows="2"></textarea></label>`);
  return `<form class="order-form" id="library-prompt" data-resource="${e(item.id)}" data-ephemeral data-reference-text-motion="off" autocomplete="off">
    ${fields.join('')}
    <label>完整提示词<textarea name="result" readonly rows="9">${e(item.body)}</textarea></label>
    <div class="button-row">${resourceButton(item,'copy-prompt','复制提示词','primary-button')}</div>
  </form>`;
}
