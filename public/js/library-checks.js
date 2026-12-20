import {escapeHtml as e} from './markup.js';

const checks={
  'sop-ppt-check':[
    ['用途、版次、数量和修改单与交付清单相符'],
    ['标题、结论、原件位置和适用范围逐页对应'],
    ['数字、单位、分母与合计已复算','optional'],
    ['逐页核对字体、读序、对齐、裁切和最小字'],
    ['源件重开，文字、图片和表格按约定试改','optional'],
    ['图表已改数，图形和标签联动，重开后复核底表、公式和来源','optional'],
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
// Only screen obvious gaps. The project owner reviews the file and decides the round.
function lacksEvidence(note,state){
  if(state==='待核')return false;
  const short=note.replace(/[\s。！!，,、.]/gu,'');
  if(!short||/^(?:已)?(?:检查|查看|核验|核对|确认|通过|正常|完成|无误|没问题|不适用|ok|无|略|同上|待填|[-—]+)(?:完毕|完成)?$/iu.test(short))return true;
  return state==='通过'&&/(?:尚未|还未|未曾|未能|未)(?:实际|完整|全程)?(?:试播|播放|放映|实测|测试|检查|核对|核验|验证|试改|重开|复查)(?!出|到)|待(?:核|测|确认|验证)|(?:仅|只)打开(?:了)?文件$/u.test(short);
}
export function inspection(id,values={}){
  if(!hasChecks(id))return null;
  const name=clean(values.version);
  const version=name==='待填'?'':name;
  let failed=0,pending=0,missing=0;
  const rows=checks[id].map(([label,optional],i)=>{
    const note=clean(values['note'+i]);
    const pick=values['state'+i];
    const state=pick==='返修'?'返修':pick==='通过'||(optional&&pick==='不适用')?pick:'待核';
    if(state==='返修')failed++;
    const incomplete=lacksEvidence(note,state);
    if(state==='待核'||incomplete)pending++;
    if(incomplete)missing++;
    const status=incomplete?state+' · 缺记录':state;
    return (i+1)+'. '+label+'　['+status+']'+(note?' '+note:'');
  });
  const status=failed?'需返修 '+failed+' 项':missing?'缺记录 '+missing+' 项':pending?'待核 '+pending+' / '+rows.length:version?'自检完成，待复核':'缺少版本';
  const text=['验收记录　'+status,'文件与版本　'+(version||'待填'),'',...rows].join('\n');
  return {status,text,pending,failed};
}

// Previous downloads are plain text. Bind the exact questions and their order,
// never the hand-editable summary or labels from a different checklist.
export function readInspection(id,text){
  const rows=checks[id];
  const invalid=()=>{throw Error('无法读取这份验收记录');};
  if(!hasChecks(id)||typeof text!=='string'||text.includes('\0'))invalid();
  const lines=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trimEnd().split('\n');
  const header='文件与版本　';
  if(lines.length!==rows.length+3||!lines[0].startsWith('验收记录　')||!lines[1].startsWith(header)||lines[2]!=='')invalid();
  const version=clean(lines[1].slice(header.length));
  const values={version:version==='待填'?'':version};
  for(const [i,[label,optional]] of rows.entries()){
    const prefix=(i+1)+'. '+label+'　[';
    const line=lines[i+3];
    // Records from the earlier PPT exercise did not include the workbook check.
    const legacy='6. 图表已改数，图形和标签联动，重开后复核　[';
    const earlier=id==='sop-ppt-check'&&i===5&&line.startsWith(legacy);
    if(!earlier&&!line.startsWith(prefix))invalid();
    const pick=line.slice(earlier?legacy.length:prefix.length).match(/^(待核|通过|返修|不适用)(?: · 缺记录)?\](?: ([\s\S]*))?$/);
    if(!pick||(!optional&&pick[1]==='不适用'))invalid();
    values['state'+i]=earlier&&pick[1]==='通过'?'待核':pick[1];
    values['note'+i]=clean(pick[2]);
  }
  return values;
}

export function checkForm(item){
  const initial=inspection(item.id);
  if(!initial)return '';
  const fields=checks[item.id].map(([label,optional],i)=>`
    <fieldset><legend>${i+1}　${e(label)}</legend>
      <div><select name="state${i}" aria-label="${e(label)}的结果">
        <option>待核</option><option>通过</option><option>返修</option>${optional?'<option>不适用</option>':''}
      </select>
      <input name="note${i}" type="text" aria-label="${e(label)}的核验记录" placeholder="${item.id==='sop-ppt-check'&&i===7?'设备、软件、放映范围与返回结果':'实测动作与结果或不适用原因'}"></div>
    </fieldset>`).join('');
  return `<form class="order-form" id="library-check" data-resource="${e(item.id)}" data-ephemeral data-reference-text-motion="off" autocomplete="off">
    <div class="project-form-fields">
      <div data-check-start>
        <button type="button" class="outline-button">打开验收记录</button>
        <input type="file" accept=".txt,text/plain" hidden aria-label="本机验收记录">
        <div role="alert"></div>
      </div>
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

export function mountCheck(form){
  const start=form.querySelector('[data-check-start]');
  const button=start.querySelector('button'),file=start.querySelector('input');
  const error=start.querySelector('[role=alert]');
  button.addEventListener('click',()=>file.click());
  file.addEventListener('change',async()=>{
    const input=file.files[0];
    file.value='';
    if(!input||start.hidden||button.disabled)return;
    button.disabled=true;
    try{
      if(input.size>2*1024*1024)throw Error();
      const values=readInspection(form.dataset.resource,await input.text());
      if(start.hidden||!form.isConnected)return;
      for(const [k,v] of Object.entries(values))form.elements.namedItem(k).value=v;
      start.hidden=true;
      refreshCheck(form);
      form.elements.version.focus();
    }catch{
      error.textContent=input.size>2*1024*1024?'验收记录超过 2 MB':'无法读取这份验收记录';
    }finally{button.disabled=false;}
  });
  form.addEventListener('input',event=>{
    if(event.target===file||event.target.readOnly)return;
    start.hidden=true;
    refreshCheck(form,event.target.name==='version');
  });
  form.addEventListener('change',event=>{
    if(event.target.name==='version')refreshCheck(form);
  });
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
  for(const field of form.querySelectorAll('input[name^="note"]')){
    const state=values[field.name.replace('note','state')];
    field.setAttribute('aria-invalid',String(lacksEvidence(clean(field.value),state)));
  }
  form.elements.result.value=result.text;
  const summary=form.querySelector('output');
  if(summary.textContent!==result.status)summary.textContent=result.status;
}
