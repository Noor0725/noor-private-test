import {escapeHtml as e} from './markup.js';

const checks={
  'sop-ppt-check':[
    ['用途、版次、数量和修改单与交付清单相符'],
    ['标题、结论、原件位置和适用范围逐页对应'],
    ['数字、单位、分母与合计已复算','optional'],
    ['逐页核对字体、读序、对齐、裁切和最小字'],
    ['源件重开，文字、图片和表格按约定试改','optional'],
    ['图表已改数，图形和标签联动，重开后复核','optional'],
    ['讲稿、页码与最终版净讲实测时间相符','optional'],
    ['目标设备全程放映，换页与备查返回正常','optional'],
    ['动画逐步触发、回退和再次进入均正常','optional'],
    ['媒体首尾、声音、字幕和备用画面已试播','optional'],
    ['换机或断网复测字体、外链和素材','optional'],
    ['同版预览逐页核对，叠放对象和跳转无误','optional'],
    ['已核对备注、批注、属性、隐藏页与底表范围'],
    ['发布件无试改值，文件和接收范围均已确认'],
  ],
  'sop-handoff':[
    ['范围、数量与本轮修改单逐项相符'],
    ['人名、日期、数字、单位与原件一致'],
    ['已清除占位文字、无关批注和演示数据'],
    ['主件在目标软件中重开并试改','optional'],
    ['预览件逐页检查或全程播放','optional'],
    ['配套文件与主件逐项对齐','optional'],
    ['交付文件、接收人和渠道已核对'],
  ],
  'format-preflight':[
    ['正文与原稿比对，改动均有依据'],
    ['标题、正文与表内字体和段落符合样张'],
    ['目录跳转、印刷页码、分节页眉分别核对','optional'],
    ['跨页表头、图注、公式与引用无断缺','optional'],
    ['可编辑件重开、实改、撤销后核对','optional'],
    ['全部页面已检查，无缺字、重叠和截断'],
    ['同版 PDF 的字体、页数与分页已复核','optional'],
  ],
};
export const hasChecks=id=>Object.hasOwn(checks,id);
const clean=value=>String(value??'').trim().replace(/[\r\n\t]+/g,' ');
export function inspection(id,values={}){
  if(!hasChecks(id))return null;
  const version=clean(values.version);
  let failed=0,pending=0,missing=0;
  const rows=checks[id].map(([label,optional],i)=>{
    const note=clean(values['note'+i]);
    const pick=values['state'+i];
    const state=pick==='返修'?'返修':pick==='通过'||(optional&&pick==='不适用')?pick:'待核';
    if(state==='返修')failed++;
    if(state==='待核'||!note)pending++;
    if(state!=='待核'&&!note)missing++;
    const status=state!=='待核'&&!note?state+' · 缺记录':state;
    return (i+1)+'. '+label+'　['+status+']'+(note?' '+note:'');
  });
  const status=failed?'需返修 '+failed+' 项':missing?'缺记录 '+missing+' 项':pending?'待核 '+pending+' / '+rows.length:version?'核验通过':'缺少版本';
  const text=['验收记录　'+status,'文件与版本　'+(version||'待填'),'',...rows].join('\n');
  return {status,text,pending,failed};
}

export function checkForm(item){
  const initial=inspection(item.id);
  if(!initial)return '';
  const fields=checks[item.id].map(([label,optional],i)=>`
    <fieldset><legend>${i+1}　${e(label)}</legend>
      <div><select name="state${i}" aria-label="${e(label)}的结果">
        <option>待核</option><option>通过</option><option>返修</option>${optional?'<option>不适用</option>':''}
      </select>
      <input name="note${i}" type="text" aria-label="${e(label)}的核验记录" placeholder="核验记录或原因"></div>
    </fieldset>`).join('');
  return `<form class="order-form" id="library-check" data-resource="${e(item.id)}" data-ephemeral data-reference-text-motion="off" autocomplete="off">
    <div class="project-form-fields">
      <label>文件与版本<input type="text" name="version"></label>
      ${fields}
      <label>验收记录<textarea name="result" readonly rows="8">${e(initial.text)}</textarea></label>
    </div>
    <div class="project-form-actions"><output aria-live="polite">${e(initial.status)}</output>
      <div class="button-row">
        <button type="button" data-action="download-inspection" class="outline-button">下载记录</button>
        <button type="button" data-action="copy-inspection" class="primary-button">复制记录</button>
      </div>
    </div>
  </form>`;
}

// A different revision cannot inherit a successful inspection. Keep the
// previous notes in view so individual changes can be rechecked.
const versions=new WeakMap();
export function refreshCheck(form,typingVersion=false){
  const version=form.elements.version.value.trim();
  const previous=versions.get(form);
  if(previous&&version!==previous)for(const field of form.querySelectorAll('select'))field.selectedIndex=0;
  if(!typingVersion)versions.set(form,version);
  const values=Object.fromEntries(new FormData(form));
  const result=inspection(form.dataset.resource,values);
  if(!result)return;
  form.elements.result.value=result.text;
  const summary=form.querySelector('output');
  if(summary.textContent!==result.status)summary.textContent=result.status;
}
