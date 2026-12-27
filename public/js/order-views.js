import { escapeHtml as e, formActions } from './markup.js';
import {libraryResource,resourceHref} from './library-resources.js';
import {renderNightMarkdown} from './night-markdown.js';
import { orderTemplate, orderTemplates } from './order-templates.js';
import { archiveEntries } from './source-archive.js';
import { businessCategories,projectCategory } from './business-categories.js';
import { appointment, channels, defaultPlan, modeOptions, stages, hostNames, roundScope } from './order-policy.js';
import { isDeck } from './presentation-order.js';
import { roundName } from './project-rounds.js';

export const compactProjectQuery='(max-width: 600px)';
const options=(names,selected)=>Object.entries(names).map(([value,label])=>
  `<option value="${e(value)}"${value===selected?' selected':''}>${e(label)}</option>`).join('');
const formButton=(action,id,text,css='outline-button')=>
  `<button type="button" class="${css}" data-action="${action}" data-template="${e(id)}">${e(text)}</button>`;
function productionGuide(template,category){
  const id={'standard-defense':'sop-defense','standard-pitch':'sop-pitch','standard-proposal':'sop-proposal',
    'standard-report':'sop-report','standard-paper':'sop-revision'}[template?.id]||(category==='slides'?'sop-ppt':category==='course'?'sop-course':'');
  const item=libraryResource(id);
  return item?.categories.includes(category)?resourceHref(item,category):'';
}

export function standardActions(id,canCreate){
  const t=orderTemplate(id);
  const guide=productionGuide(t,t.category);
  const prompt=libraryResource(id.replace(/^standard-/, 'prompt-'));
  const download='data:text/markdown;charset=utf-8,'+encodeURIComponent(t.content);
  return `<div class="button-row night-source-actions" data-reference-text-motion="off">
    ${canCreate?formButton('use-template',id,'用此模板新建'):''}
    ${formButton('intake-packet',id,'接单信息')}
    ${guide?`<a class="outline-button" href="${e(guide)}">制作流程</a>`:''}
    ${prompt?`<a class="outline-button" href="${e(resourceHref(prompt,t.category))}">制作提示词</a>`:''}
    ${formButton('copy-template',id,'复制模板')}
    <a class="outline-button" download="${e(t.name)}.md" href="${e(download)}">下载模板</a>
    ${canCreate?formButton('save-template',id,'另存副本'):''}
  </div>`;
}

export function standardBody(version){
  return `<div class="night-material-preview"><div class="file-preview">${renderNightMarkdown(version.content.replace(/^# .+\n+/u,''))}</div></div>`;
}

export function templateCopyForm(template){
  return `<form id="source-form" data-template="${template.id}" class="order-form">
    <label>母版名称<input name="name" value="${e(template.name)} · 模板" maxlength="160" required></label>
    <input type="hidden" name="source" value="自用模板"><input type="hidden" name="archiveCategory" value="${e(template.category)}"><input type="hidden" name="archiveShelf" value="templates">
    <label>正文<textarea name="content" maxlength="30000" rows="14" required>${e(template.content)}</textarea></label>
    ${formActions('保存副本')}</form>`;
}

export function projectOrderFields(project,template,locked,record){
  const order=project?.order;
  const category=projectCategory(project?.category||template?.label||'PPT');
  const selected=template?.id||order?.templateId;
  const number=record?.rounds.length;
  const later=number>1&&!!order;
  const review=later?record.rounds.at(-1).reviewAt:order?.firstReview;
  return `<label>接单模板<select name="templateId"${locked?' disabled':''}><option value="">自定需求</option>
      ${orderTemplates.map(t=>`<option value="${t.id}" data-category="${e(t.label)}"${t.label!==category?' hidden':''}${t.id===selected?' selected':''}>${e(t.name)}</option>`).join('')}
    </select></label>
    <label data-channel>接单渠道<select name="channel"${locked?' disabled':''}>${options(channels,order?.channel||'direct')}</select></label>
    <label data-external>平台单号<input name="externalId" value="${e(order?.externalId)}" maxlength="60" autocomplete="off"></label>
    ${later?`<input type="hidden" name="reviewRound" value="${number}">`:''}
    <label data-review-time>${later?roundName(number)+' 看稿':'首次看稿'}<input name="${later?'reviewAt':'firstReview'}" type="datetime-local" value="${e(review)}"></label>
    <label>截止日期<input type="date" name="deadline" value="${e(project?.deadline)}"></label>
    <label>截止时间<input type="time" name="dueTime" value="${e(order?.dueTime)}"></label>`;
}

export function syncOrderPicker(form,changed){
  const {category,templateId,description,acceptance}=form.elements;
  const label=projectCategory(category.value);
  const direct=form.elements.channel.value==='direct';
  form.querySelector('[data-external]').hidden=direct;
  form.elements.externalId.disabled=direct;
  for(const option of templateId.options)option.hidden=!!option.value&&option.dataset.category!==label;
  if(orderTemplate(templateId.value)?.label!==label)templateId.value='';
  const template=orderTemplate(templateId.value);
  description.placeholder=template?.intake||'';
  if(changed&&(!acceptance.value.trim()||orderTemplates.some(t=>t.acceptance===acceptance.value))){
    acceptance.value=template?.acceptance||'';
  }
}

export function projectValues(form,values,project){
  const {channel,externalId,templateId,firstReview,dueTime,...fields}=values;
  fields.category??=project?.category;
  if(!form.elements.channel||form.elements.channel.disabled&&!project?.order)return fields;
  fields.order={
    channel:channel??project?.order?.channel,externalId:(externalId||'').trim(),
    templateId:templateId??project?.order?.templateId,firstReview:firstReview??project?.order?.firstReview??'',dueTime,
  };
  return fields;
}

export function orderSourceForm(data,projectId){
  const selected=new Map(data.workspace.references.filter(r=>r.projectId===projectId).map(r=>[r.materialId,r.versionId]));
  const items=archiveEntries(data).filter(row=>(selected.has(row.material.id)||['templates','incoming'].includes(row.shelf))&&row.version&&
    selected.get(row.material.id)!==row.version.id);
  return `<form class="order-form" id="order-source-form" data-ephemeral data-project="${e(projectId)}">
    ${items.length?`<label>来件与母版<select name="source" required>
      <option value="">选择资料</option>
      ${items.map(({material,version,title,shelf})=>`<option value="${e(material.id+'|'+version.id)}">${selected.has(material.id)?'更新引用':shelf==='templates'?'母版':'来件'} · ${e(title)} · ${e(version.label)}</option>`).join('')}
    </select></label>${formActions('关联项目')}`:'<p>暂无可关联的来件或母版</p>'}
    <button type="button" class="outline-button" data-action="file-source" data-shelf="incoming" data-project="${e(projectId)}">上传新来件</button>
  </form>`;
}

export function roundStartForm(project){
  const plan=defaultPlan(project);
  const qwj=project.order?.channel==='qwj',deck=isDeck(project);
  const brief=project.description==='待补充项目目标'?'':project.description;
  return `<form id="round-start-form" class="order-form" data-ephemeral data-project="${e(project.id)}">
    <label>阶段<select name="stage">${options(qwj||deck?{sample:stages.sample}:stages,plan.stage)}</select></label>
    <label>执行分工<select name="mode">${options(modeOptions(project),plan.mode)}</select></label>
    <label>本轮需求<textarea name="brief" rows="5" maxlength="2000" required>${e(brief)}</textarea></label>
    <label class="restore-check"><input type="checkbox" name="preview"${plan.preview?' checked':''}${qwj||deck?' disabled':''}>另交${deck?'同版':qwj?'水印':''}预览件</label>
    <output class="subtle">${e(roundScope(project,plan))}</output>
    ${formActions('登记 Round 01')}</form>`;
}
export const formPlan=form=>({stage:form.elements.stage.value,mode:form.elements.mode.value,preview:form.elements.preview.checked,host:'grok'});

export function transferForm(projectId,number){
  return `<form class="order-form" id="round-transfer-form" data-project="${e(projectId)}" data-round="${number}" data-ephemeral>
    <label>Bot 电脑未能执行的原因<textarea name="reason" rows="3" required maxlength="300"></textarea></label>
    ${formActions('本机接手 '+roundName(number))}</form>`;
}

const reselectBox='<label class="restore-check"><input name="resample" value="sample" type="checkbox">更换设计，重新看样稿</label>';
const nextReview='<label>下次看稿<input name="reviewAt" type="datetime-local"></label>';
export function restartForm(projectId,round,number,project){
  return `<form class="order-form" id="round-restart-form" data-project="${e(projectId)}" data-round="${number}" data-ephemeral>
    <label>执行分工<select name="mode">${options(modeOptions(project),round.plan.mode)}</select></label>
    <label>新一轮要求<textarea name="comment" maxlength="2000" rows="6" required>${e(round.brief)}</textarea></label>
    ${isDeck(project)&&round.plan.stage==='full'?reselectBox:''}
    ${nextReview}
    ${formActions('停止本轮收件，开 '+roundName(number+1))}</form>`;
}
export function decisionForm(project,number,decision,choices=[],stage){
  const qwj=project.order?.channel==='qwj',advance=decision==='advanced',revise=decision==='returned';
  const next=roundName(number+1);
  const label=revise?'退改至 '+next:advance?'全稿 · '+next:'确认终版';
  const selection=choices.length?`<label>论文终版<select name="fileId" required>
    ${choices.length>1?'<option value="">请选择一份论文稿件</option>':''}
    ${choices.map(item=>`<option value="${e(item.fileId)}">${e(item.name)}</option>`).join('')}</select></label>
    <p>首次选中这份文件后自动进入降重流程。</p>`:'';
  return `<form class="order-form" id="round-decision-form" data-project="${e(project.id)}" data-round="${number}" data-choice="${decision}" data-ephemeral>
    ${selection}
    ${!revise&&qwj?['已提交本轮看稿记录','客户已明确认可','已收到'+(advance?'样稿':'终稿')+'确认通知'].map(text=>
    `<label class="restore-check"><input type="checkbox" required>${e(text)}</label>`).join(''):''}
    ${advance||revise?`<label>${advance?'全稿补充要求':'修改意见'}<textarea name="comment" maxlength="2000" rows="5"${revise?' required':''}></textarea></label>`:''}
    ${revise&&stage==='full'&&isDeck(project)?reselectBox:''}
    ${advance||revise?nextReview:''}
    ${formActions(label)}</form>`;
}

export function orderStrip(project,round,number,{active,current,canTransfer,complete}){
  const t=orderTemplate(project.order?.templateId),channel=channels[project.order?.channel];
  const scheduled=appointment(project,round,number);
  const tags=[channel,project.order?.externalId,stages[round?.plan?.stage],hostNames[round?.plan?.host]];
  const button=(action,title)=>`<button type="button" data-project="${e(project.id)}" data-action="${action}" data-round="${number}">${e(title)}</button>`;
  const meta=tags.filter(Boolean).map(text=>e(text));
  if(t)meta.push(`<a href="#/library?view=files&amp;shelf=templates&amp;selected=${t.id}">${e(t.name)}</a>`);
  const time=scheduled?(number>1?'本轮看稿 ':'首次看稿 ')+scheduled.replace('T',' '):'';
  const category=businessCategories.find(([,label])=>label===projectCategory(project.category))?.[0];
  const guide=productionGuide(t,category);
  const prompt=t&&libraryResource(t.id.replace(/^standard-/,'prompt-'));
  const promptLink=prompt?resourceHref(prompt,category):category?'#/library?view=files&shelf=prompt&category='+category:'';
  const actions=[
    active&&!round?.decision?button('edit-project',round?'调整时间':'编辑需求'):'',
    button('reply-sheet','企微草稿'),
    guide?`<button type="button" data-noor-route="${e(guide)}">制作流程</button>`:'',
    promptLink?`<button type="button" data-noor-route="${e(promptLink)}">制作提示词</button>`:'',
  ];
  const controls=items=>`<div class="round-toolbar-actions">${items.join('')}</div>`;
  const dispatchable=current&&round?.plan&&!complete;
  const handoff=dispatchable?button('round-packet',round.plan.host==='mac'?'本机接手单':'交给 business'):'';
  const transfer=dispatchable&&canTransfer?button('round-transfer','转到本机'):'';
  const dispatch=handoff?controls([handoff,transfer]):'';
  const info=meta.length?`<p><small>${meta.join(' · ')}${time?'<br>'+e(time):''}</small></p>`:'';
  return {overview:info+controls(actions),dispatch,handoff,transfer,tools:controls(actions),
    scheduled,platform:[tags[0],tags[1]].filter(Boolean).map(e).join(' · '),
    template:t?meta.at(-1):'',stage:tags[2],host:tags[3]};
}
